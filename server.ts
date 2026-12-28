import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { AuthBootstrapStatus, AuthUser } from './src/types';
import {
  isValidDateString,
  isValidShift,
  summarizeLog,
  validatePassword,
  validateUsername,
} from './src/utils/logHelpers';
import {
  hashPassword,
  loadDatabase,
  sanitizeIncomingLog,
  saveDatabase,
  toAuthUserFromEmployee,
  toEmployeeSummary,
  verifyPasswordScrypt,
  verifyStringConstantTime,
} from './server/store';

interface SessionRecord {
  user: AuthUser;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const sessions = new Map<string, SessionRecord>();

// Simple in-memory rate limiter for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 20;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getEnvAdminConfig(): { username: string; password: string; configured: boolean } {
  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  const password = process.env.ADMIN_PASSWORD ?? '';
  return {
    username: username || 'admin',
    password,
    configured: password.length > 0,
  };
}

function issueSession(user: AuthUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(token, {
    user,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function resolveSession(req: Request): SessionRecord | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const record = sessions.get(token);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return record;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = resolveSession(req);
  if (!token || !session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  // Ensure removed employees lose access immediately
  if (session.user.role === 'employee') {
    const db = loadDatabase();
    const stillExists = db.employees.some((emp) => emp.id === session.user.id);
    if (!stillExists) {
      sessions.delete(token);
      res.status(401).json({ error: 'Your account has been removed by the administrator.' });
      return;
    }
  }
  req.authUser = session.user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function requireEmployee(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'employee') {
      res.status(403).json({ error: 'Employee access required. Administrators only manage user accounts.' });
      return;
    }
    next();
  });
}

function purgeSessionsForUserId(userId: string): void {
  for (const [token, record] of sessions.entries()) {
    if (record.user.id === userId) {
      sessions.delete(token);
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Minimal security headers without breaking AI Studio iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // ---- Auth Routes ----
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const envAdmin = getEnvAdminConfig();
    const db = loadDatabase();
    const status: AuthBootstrapStatus = {
      adminConfiguredByEnv: envAdmin.configured,
      adminClaimed: Boolean(db.adminClaim),
      needsSetup: !envAdmin.configured && !db.adminClaim,
      defaultAdminUsername: envAdmin.username,
    };
    res.json(status);
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const envAdmin = getEnvAdminConfig();
    if (envAdmin.configured) {
      res.status(403).json({ error: 'Administrator credentials are already configured via environment variables.' });
      return;
    }
    const db = loadDatabase();
    if (db.adminClaim) {
      res.status(403).json({ error: 'Administrator account has already been initialized.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : envAdmin.username;
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    const usernameError = validateUsername(rawUsername);
    if (usernameError) {
      res.status(400).json({ error: usernameError });
      return;
    }
    const passwordError = validatePassword(rawPassword);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }

    const { hash, salt } = hashPassword(rawPassword);
    db.adminClaim = {
      username: rawUsername,
      passwordHash: hash,
      salt,
      claimedAt: new Date().toISOString(),
    };
    saveDatabase(db);

    const adminUser: AuthUser = {
      id: 'admin',
      username: rawUsername,
      fullName: 'Administrator',
      role: 'admin',
      createdAt: db.adminClaim.claimedAt,
    };
    const token = issueSession(adminUser);
    res.status(201).json({ token, user: adminUser });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`login:${clientIp}`)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    const db = loadDatabase();

    // 1. Check .env admin credentials first (always overrides claimed fallback)
    if (envAdmin.configured) {
      const userMatches = verifyStringConstantTime(username.toLowerCase(), envAdmin.username.toLowerCase());
      const passMatches = verifyStringConstantTime(password, envAdmin.password);
      if (userMatches && passMatches) {
        const adminUser: AuthUser = {
          id: 'admin',
          username: envAdmin.username,
          fullName: 'Administrator',
          role: 'admin',
        };
        const token = issueSession(adminUser);
        res.json({ token, user: adminUser });
        return;
      }
    } else if (db.adminClaim) {
      // 2. Fallback to one-time claimed admin hash when ADMIN_PASSWORD is not set in .env
      const userMatches = verifyStringConstantTime(username.toLowerCase(), db.adminClaim.username.toLowerCase());
      const passMatches = verifyPasswordScrypt(password, db.adminClaim.passwordHash, db.adminClaim.salt);
      if (userMatches && passMatches) {
        const adminUser: AuthUser = {
          id: 'admin',
          username: db.adminClaim.username,
          fullName: 'Administrator',
          role: 'admin',
          createdAt: db.adminClaim.claimedAt,
        };
        const token = issueSession(adminUser);
        res.json({ token, user: adminUser });
        return;
      }
    }

    // 3. Check employees created by admin
    const employee = db.employees.find((emp) => emp.username.toLowerCase() === username.toLowerCase());
    if (employee && verifyPasswordScrypt(password, employee.passwordHash, employee.salt)) {
      const user = toAuthUserFromEmployee(employee);
      const token = issueSession(user);
      res.json({ token, user });
      return;
    }

    res.status(401).json({ error: 'Invalid username or password.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authToken) {
      sessions.delete(req.authToken);
    }
    res.json({ ok: true });
  });

  // ---- Admin-Only Employee Management ----
  app.get('/api/employees', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    const list = db.employees
      .slice()
      .sort((a, b) => a.username.localeCompare(b.username))
      .map(toEmployeeSummary);
    res.json({ employees: list });
  });

  app.post('/api/employees', requireAdmin, (req: AuthedRequest, res) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawFullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    const usernameError = validateUsername(rawUsername);
    if (usernameError) {
      res.status(400).json({ error: usernameError });
      return;
    }
    if (!rawFullName || rawFullName.length < 2 || rawFullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    const passwordError = validatePassword(rawPassword);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    const db = loadDatabase();

    if (
      rawUsername.toLowerCase() === envAdmin.username.toLowerCase() ||
      (db.adminClaim && rawUsername.toLowerCase() === db.adminClaim.username.toLowerCase())
    ) {
      res.status(409).json({ error: 'That username is reserved for the administrator.' });
      return;
    }

    if (db.employees.some((emp) => emp.username.toLowerCase() === rawUsername.toLowerCase())) {
      res.status(409).json({ error: 'An employee with that username already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(rawPassword);
    const newEmp = {
      id: `emp_${crypto.randomBytes(8).toString('hex')}`,
      username: rawUsername,
      fullName: rawFullName,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
      createdBy: req.authUser?.username ?? 'admin',
    };

    db.employees.push(newEmp);
    saveDatabase(db);
    res.status(201).json({ employee: toEmployeeSummary(newEmp) });
  });

  app.delete('/api/employees/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const db = loadDatabase();
    const index = db.employees.findIndex((emp) => emp.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    const [removed] = db.employees.splice(index, 1);
    saveDatabase(db);
    purgeSessionsForUserId(removed.id);
    res.json({ ok: true, removedId: removed.id });
  });

  // ---- Daily Inspection Logs (Employees Only) ----
  app.get('/api/logs', requireEmployee, (req, res) => {
    const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const shiftFilter = typeof req.query.shift === 'string' ? req.query.shift.trim() : '';
    const db = loadDatabase();

    let list = Object.values(db.logs);
    if (dateFilter && isValidDateString(dateFilter)) {
      list = list.filter((log) => log.date === dateFilter);
    }
    if (shiftFilter && isValidShift(shiftFilter)) {
      list = list.filter((log) => log.shift === shiftFilter);
    }

    const shiftOrder: Record<string, number> = { Night: 3, Afternoon: 2, Morning: 1 };
    list.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (shiftOrder[b.shift] ?? 0) - (shiftOrder[a.shift] ?? 0);
    });

    res.json({ logs: list.map(summarizeLog) });
  });

  app.get('/api/logs/:date/:shift', requireEmployee, (req, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift parameter.' });
      return;
    }
    const key = `${date}_${shift.toLowerCase()}`;
    const db = loadDatabase();
    const log = db.logs[key] ?? null;
    res.json({ log });
  });

  app.put('/api/logs/:date/:shift', requireEmployee, (req: AuthedRequest, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    const key = `${date}_${shift.toLowerCase()}`;
    const db = loadDatabase();
    const existing = db.logs[key];

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const { log, error } = sanitizeIncomingLog(date, shift, body, req.authUser!, existing);
    if (error || !log) {
      res.status(400).json({ error: error || 'Invalid log payload.' });
      return;
    }

    db.logs[key] = log;
    saveDatabase(db);
    res.json({ log, summary: summarizeLog(log) });
  });

  // Unknown API route 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite middleware in dev, static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    const envAdmin = getEnvAdminConfig();
    console.log(`Main DC Daily Inspection Log server listening on http://localhost:${port}`);
    if (!envAdmin.configured) {
      console.log('ADMIN_PASSWORD is not set in environment; first-run admin setup form will be active until claimed or configured.');
    }
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
