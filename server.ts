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
  canAttachMoreToLog,
  deleteAttachmentById,
  deleteEmployeeById,
  findEmployeeById,
  findEmployeeByUsername,
  getAdminClaim,
  getAttachmentById,
  getDb,
  getLogByKey,
  getPreviousShiftBaseline,
  hashPassword,
  insertAttachment,
  insertEmployee,
  listAttachmentsForLog,
  listEmployees,
  listLogs,
  sanitizeIncomingLog,
  sanitizeSignatureDataUrl,
  saveAdminClaim,
  toAuthUserFromEmployee,
  toEmployeeSummary,
  updateEmployeeDisabled,
  updateEmployeePassword,
  upsertLog,
  validateAndDecodeImageDataUrl,
  verifyLogRecord,
  verifyPasswordScrypt,
  verifyStringConstantTime,
} from './server/store';

interface SessionRecord {
  user: AuthUser;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_SESSIONS = 5000;
const sessions = new Map<string, SessionRecord>();

// Bounded in-memory rate limiter for auth endpoints
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 20;
const MAX_LOGIN_PER_ACCOUNT = 10;
const MAX_SETUP_ATTEMPTS = 10;
const MAX_RATE_LIMIT_ENTRIES = 10000;

// Startup dummy scrypt material to keep unknown-username login latency uniform
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = hashPassword(crypto.randomBytes(24).toString('hex'), DUMMY_SALT).hash;

function pruneExpiredSessions(now: number = Date.now()): void {
  for (const [token, record] of sessions.entries()) {
    if (now > record.expiresAt) {
      sessions.delete(token);
    }
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
}

function pruneExpiredRateLimits(now: number = Date.now()): void {
  for (const [key, entry] of loginAttempts.entries()) {
    if (now > entry.resetAt) {
      loginAttempts.delete(key);
    }
  }
  while (loginAttempts.size >= MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = loginAttempts.keys().next().value;
    if (!oldestKey) break;
    loginAttempts.delete(oldestKey);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function checkRateLimit(key: string, maxAttempts: number = MAX_LOGIN_ATTEMPTS): boolean {
  const now = Date.now();
  if (loginAttempts.size >= MAX_RATE_LIMIT_ENTRIES) {
    pruneExpiredRateLimits(now);
  }
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= maxAttempts) {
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
  const now = Date.now();
  if (sessions.size >= MAX_SESSIONS) {
    pruneExpiredSessions(now);
  }
  const token = crypto.randomBytes(32).toString('hex');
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
  // Ensure removed or disabled employees lose access immediately
  if (session.user.role === 'employee') {
    const emp = findEmployeeById(session.user.id);
    if (!emp) {
      sessions.delete(token);
      res.status(401).json({ error: 'Your account has been removed by the administrator.' });
      return;
    }
    if (emp.disabled) {
      sessions.delete(token);
      res.status(403).json({ error: 'Your account has been disabled by the administrator.' });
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
  // Initialize SQLite database & run any one-time migration from legacy store.json
  getDb();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  const allowedOrigins = new Set<string>([
    'http://localhost',
    'https://localhost',
    'capacitor://localhost',
    ...(process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  ]);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      const origin = req.headers.origin;
      if (origin && allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
    }
    next();
  });

  // ---- Auth Routes ----
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const envAdmin = getEnvAdminConfig();
    const adminClaim = getAdminClaim();
    const status: AuthBootstrapStatus = {
      adminConfiguredByEnv: envAdmin.configured,
      adminClaimed: Boolean(adminClaim),
      needsSetup: !envAdmin.configured && !adminClaim,
      defaultAdminUsername: envAdmin.username,
    };
    res.json(status);
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`setup:${clientIp}`, MAX_SETUP_ATTEMPTS)) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait and try again.' });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    if (envAdmin.configured) {
      res.status(403).json({ error: 'Administrator credentials are already configured via environment variables.' });
      return;
    }
    if (getAdminClaim()) {
      res.status(403).json({ error: 'Administrator account has already been initialized.' });
      return;
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const rawUsername = typeof body.username === 'string' ? body.username.trim() : envAdmin.username;
    const rawPassword = typeof body.password === 'string' ? body.password : '';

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
    const claimedAt = new Date().toISOString();
    saveAdminClaim({
      username: rawUsername,
      passwordHash: hash,
      salt,
      claimedAt,
    });

    const adminUser: AuthUser = {
      id: 'admin',
      username: rawUsername,
      fullName: 'Administrator',
      role: 'admin',
      createdAt: claimedAt,
    };
    const token = issueSession(adminUser);
    res.status(201).json({ token, user: adminUser });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    const body = isPlainObject(req.body) ? req.body : {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (
      !checkRateLimit(`login:${clientIp}`, MAX_LOGIN_ATTEMPTS) ||
      (username && !checkRateLimit(`login:${clientIp}:${username.toLowerCase()}`, MAX_LOGIN_PER_ACCOUNT))
    ) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    const adminClaim = getAdminClaim();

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
    } else if (adminClaim) {
      // 2. Fallback to one-time claimed admin hash when ADMIN_PASSWORD is not set in .env
      const userMatches = verifyStringConstantTime(username.toLowerCase(), adminClaim.username.toLowerCase());
      const passMatches = verifyPasswordScrypt(password, adminClaim.passwordHash, adminClaim.salt);
      if (userMatches && passMatches) {
        const adminUser: AuthUser = {
          id: 'admin',
          username: adminClaim.username,
          fullName: 'Administrator',
          role: 'admin',
          createdAt: adminClaim.claimedAt,
        };
        const token = issueSession(adminUser);
        res.json({ token, user: adminUser });
        return;
      }
    }

    // 3. Check employees created by admin (uniform scrypt cost when username is unknown)
    const employee = findEmployeeByUsername(username);
    if (employee) {
      if (verifyPasswordScrypt(password, employee.passwordHash, employee.salt)) {
        if (employee.disabled) {
          res.status(403).json({ error: 'Your account has been disabled by the administrator.' });
          return;
        }
        const user = toAuthUserFromEmployee(employee);
        const token = issueSession(user);
        res.json({ token, user });
        return;
      }
    } else {
      verifyPasswordScrypt(password, DUMMY_HASH, DUMMY_SALT);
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
    res.json({ employees: listEmployees().map(toEmployeeSummary) });
  });

  app.post('/api/employees', requireAdmin, (req: AuthedRequest, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
    const rawFullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';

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
    const adminClaim = getAdminClaim();
    if (
      rawUsername.toLowerCase() === envAdmin.username.toLowerCase() ||
      (adminClaim && rawUsername.toLowerCase() === adminClaim.username.toLowerCase())
    ) {
      res.status(409).json({ error: 'That username is reserved for the administrator.' });
      return;
    }

    if (findEmployeeByUsername(rawUsername)) {
      res.status(409).json({ error: 'An employee with that username already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(rawPassword);
    const nowIso = new Date().toISOString();
    const newEmp = {
      id: `emp_${crypto.randomBytes(8).toString('hex')}`,
      username: rawUsername,
      fullName: rawFullName,
      passwordHash: hash,
      salt,
      disabled: false,
      createdAt: nowIso,
      createdBy: req.authUser?.username ?? 'admin',
      updatedAt: nowIso,
    };

    insertEmployee(newEmp);
    res.status(201).json({ employee: toEmployeeSummary(newEmp) });
  });

  app.patch('/api/employees/:id/password', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const body = isPlainObject(req.body) ? req.body : {};
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const passwordError = validatePassword(rawPassword);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }
    const existing = findEmployeeById(id);
    if (!existing) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    const { hash, salt } = hashPassword(rawPassword);
    updateEmployeePassword(id, hash, salt);
    // Revoke existing sessions so the employee signs in with their new password
    purgeSessionsForUserId(id);
    res.json({ ok: true, employee: toEmployeeSummary(findEmployeeById(id)!) });
  });

  app.patch('/api/employees/:id/status', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const body = isPlainObject(req.body) ? req.body : {};
    if (typeof body.disabled !== 'boolean') {
      res.status(400).json({ error: 'Specify disabled as true or false.' });
      return;
    }
    const updated = updateEmployeeDisabled(id, body.disabled);
    if (!updated) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    if (body.disabled) {
      purgeSessionsForUserId(id);
    }
    res.json({ ok: true, employee: toEmployeeSummary(updated) });
  });

  app.delete('/api/employees/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const removed = deleteEmployeeById(id);
    if (!removed) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    purgeSessionsForUserId(id);
    res.json({ ok: true, removedId: id });
  });

  // ---- Daily Inspection Logs (Employees Only) ----
  app.get('/api/logs', requireEmployee, (req, res) => {
    const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const shiftFilter = typeof req.query.shift === 'string' ? req.query.shift.trim() : '';
    const list = listLogs({ date: dateFilter, shift: shiftFilter });
    res.json({ logs: list.map(summarizeLog) });
  });

  app.get('/api/logs/previous', requireEmployee, (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const shift = typeof req.query.shift === 'string' ? req.query.shift.trim() : '';
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift query parameter.' });
      return;
    }
    const baseline = getPreviousShiftBaseline(date, shift);
    res.json({ baseline });
  });

  app.get('/api/logs/:date/:shift', requireEmployee, (req, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift parameter.' });
      return;
    }
    const log = getLogByKey(date, shift);
    res.json({ log });
  });

  app.put('/api/logs/:date/:shift', requireEmployee, (req: AuthedRequest, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift parameter.' });
      return;
    }
    const existing = getLogByKey(date, shift) ?? undefined;

    if (
      existing?.status === 'submitted' &&
      existing.staffUsername &&
      existing.staffUsername !== req.authUser!.username
    ) {
      res.status(409).json({
        error: 'This shift log has already been submitted by another staff member and cannot be modified.',
      });
      return;
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const { log, error } = sanitizeIncomingLog(date, shift, body, req.authUser!, existing);
    if (error || !log) {
      res.status(400).json({ error: error || 'Invalid log payload.' });
      return;
    }

    upsertLog(log);
    res.json({ log, summary: summarizeLog(log) });
  });

  app.post('/api/logs/:date/:shift/verify', requireEmployee, (req, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift parameter.' });
      return;
    }
    const existing = getLogByKey(date, shift);
    if (!existing) {
      res.status(404).json({ error: 'Save or submit this shift log before recording verification.' });
      return;
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const verifiedBy = typeof body.verifiedBy === 'string' ? body.verifiedBy.trim().slice(0, 120) : '';
    if (verifiedBy.length < 2) {
      res.status(400).json({ error: 'Enter the verifier name (e.g., Electrical Head).' });
      return;
    }
    const verifierSignatureData = sanitizeSignatureDataUrl(body.verifierSignatureData);
    const updated = verifyLogRecord(existing, verifiedBy, verifierSignatureData);
    res.json({ log: updated, summary: summarizeLog(updated) });
  });

  // ---- Photo Evidence Attachments (Employees Only) ----
  app.get('/api/logs/:date/:shift/attachments', requireEmployee, (req, res) => {
    const date = String(req.params.date || '');
    const shift = String(req.params.shift || '');
    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift parameter.' });
      return;
    }
    const logId = `${date}_${shift.toLowerCase()}`;
    res.json({ attachments: listAttachmentsForLog(logId) });
  });

  app.post('/api/attachments', requireEmployee, (req: AuthedRequest, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const shift = typeof body.shift === 'string' ? body.shift.trim() : '';
    const targetType = body.targetType === 'escalation' ? 'escalation' : body.targetType === 'item' ? 'item' : '';
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim().slice(0, 80) : '';

    if (!isValidDateString(date) || !isValidShift(shift)) {
      res.status(400).json({ error: 'Invalid date or shift.' });
      return;
    }
    if (!targetType || !targetId) {
      res.status(400).json({ error: 'Valid target item or escalation is required.' });
      return;
    }

    const logId = `${date}_${shift.toLowerCase()}`;
    const existingLog = getLogByKey(date, shift);
    if (
      existingLog?.status === 'submitted' &&
      existingLog.staffUsername &&
      existingLog.staffUsername !== req.authUser!.username
    ) {
      res.status(409).json({ error: 'Cannot add photos to another staff member’s submitted log.' });
      return;
    }

    if (!canAttachMoreToLog(logId)) {
      res.status(400).json({ error: 'Maximum number of photos reached for this shift log.' });
      return;
    }

    const decoded = validateAndDecodeImageDataUrl(body.dataUrl);
    if ('error' in decoded) {
      res.status(400).json({ error: decoded.error });
      return;
    }

    const attachment = insertAttachment({
      id: `att_${crypto.randomBytes(8).toString('hex')}`,
      logId,
      targetType,
      targetId,
      mimeType: decoded.mimeType,
      base64: decoded.base64,
      createdBy: req.authUser!.username,
    });
    res.status(201).json({ attachment });
  });

  app.delete('/api/attachments/:id', requireEmployee, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const existing = getAttachmentById(id);
    if (!existing) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    const [date, shiftLower] = existing.logId.split('_');
    const shiftCap = shiftLower ? shiftLower.charAt(0).toUpperCase() + shiftLower.slice(1) : '';
    const log = date && shiftCap ? getLogByKey(date, shiftCap) : null;
    if (log?.status === 'submitted' && log.staffUsername && log.staffUsername !== req.authUser!.username) {
      res.status(409).json({ error: 'Cannot delete photos from another staff member’s submitted log.' });
      return;
    }
    deleteAttachmentById(id);
    res.json({ ok: true, removedId: id });
  });

  // Unknown API route 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Safe API error handler
  app.use('/api', (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const maybeErr = err as { type?: string; status?: number };
    if (maybeErr?.type === 'entity.parse.failed' || maybeErr?.status === 400) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (maybeErr?.type === 'entity.too.large' || maybeErr?.status === 413) {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    console.error('API request failed:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Internal server error.' });
  });

  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'ignore' }));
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
