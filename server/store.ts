import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AuthUser,
  ChecklistEntry,
  CheckStatus,
  CorrectiveActions,
  EmployeeSummary,
  EscalationRecord,
  EscalationResult,
  GeneratorRotation,
  GeneratorServiceRow,
  InspectionLog,
  PhotoAttachment,
  PreviousShiftBaseline,
  ShiftType,
} from '../src/types';
import { ALL_CHECKLIST_ITEMS, DAILY_READINGS_FIELDS } from '../src/data/checklistTemplate';
import { isValidDateString, isValidShift } from '../src/utils/logHelpers';

export interface StoredAdminClaim {
  username: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
}

export interface StoredEmployee {
  id: string;
  username: string;
  fullName: string;
  passwordHash: string;
  salt: string;
  disabled: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
}

interface LegacyDatabaseSchema {
  adminClaim?: StoredAdminClaim | null;
  employees?: Array<{
    id: string;
    username: string;
    fullName: string;
    passwordHash: string;
    salt: string;
    createdAt: string;
    createdBy: string;
  }>;
  logs?: Record<string, InspectionLog>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SQLITE_PATH = path.resolve(DATA_DIR, 'dclog.sqlite');
const LEGACY_JSON_PATH = path.resolve(DATA_DIR, 'store.json');

const MAX_SIGNATURE_DATA_URL_LEN = 180_000;
const MAX_IMAGE_BASE64_LEN = 900_000; // ~650KB binary image
const MAX_ATTACHMENTS_PER_LOG = 24;

function ensureConfinement(targetPath: string, baseDir: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

let dbInstance: DatabaseSync | null = null;

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      disabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      shift TEXT NOT NULL,
      status TEXT NOT NULL,
      staff_username TEXT NOT NULL,
      verified_by TEXT NOT NULL DEFAULT '',
      verified_at TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_logs_date_shift ON logs (date DESC, shift);

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      log_id TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_log_id ON attachments (log_id);
  `);
}

function migrateLegacyJsonIfNeeded(db: DatabaseSync): void {
  const legacyPath = ensureConfinement(LEGACY_JSON_PATH, DATA_DIR);
  if (!fs.existsSync(legacyPath)) return;

  const empCountRow = db.prepare('SELECT COUNT(*) AS count FROM employees').get() as { count: number };
  const logCountRow = db.prepare('SELECT COUNT(*) AS count FROM logs').get() as { count: number };
  const claimRow = db.prepare('SELECT value FROM meta WHERE key = ?').get('admin_claim') as { value: string } | undefined;
  if (empCountRow.count > 0 || logCountRow.count > 0 || claimRow) return;

  const raw = fs.readFileSync(legacyPath, 'utf8');
  const parsed = JSON.parse(raw) as LegacyDatabaseSchema;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (parsed.adminClaim) {
      db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
        'admin_claim',
        JSON.stringify(parsed.adminClaim)
      );
    }

    if (Array.isArray(parsed.employees)) {
      const insertEmp = db.prepare(`
        INSERT OR IGNORE INTO employees
          (id, username, full_name, password_hash, salt, disabled, created_at, created_by, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
      `);
      for (const emp of parsed.employees) {
        if (!emp || typeof emp.id !== 'string' || typeof emp.username !== 'string') continue;
        insertEmp.run(
          emp.id,
          emp.username,
          emp.fullName || emp.username,
          emp.passwordHash || '',
          emp.salt || '',
          emp.createdAt || new Date().toISOString(),
          emp.createdBy || 'admin',
          emp.createdAt || new Date().toISOString()
        );
      }
    }

    if (parsed.logs && typeof parsed.logs === 'object' && !Array.isArray(parsed.logs)) {
      const insertLog = db.prepare(`
        INSERT OR IGNORE INTO logs
          (id, date, shift, status, staff_username, verified_by, verified_at, payload_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const [key, log] of Object.entries(parsed.logs)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (!log || typeof log !== 'object' || Array.isArray(log)) continue;
        insertLog.run(
          log.id || key,
          log.date || '',
          log.shift || 'Morning',
          log.status === 'submitted' ? 'submitted' : 'draft',
          log.staffUsername || '',
          log.verifiedBy || '',
          log.verifiedAt || '',
          JSON.stringify(log),
          log.createdAt || new Date().toISOString(),
          log.updatedAt || new Date().toISOString()
        );
      }
    }

    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('schema_version', '2');
    db.exec('COMMIT');
    fs.renameSync(legacyPath, ensureConfinement(`${legacyPath}.migrated`, DATA_DIR));
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const safePath = ensureConfinement(SQLITE_PATH, DATA_DIR);
  const db = new DatabaseSync(safePath);
  initSchema(db);
  migrateLegacyJsonIfNeeded(db);
  try {
    fs.chmodSync(safePath, 0o600);
  } catch {
    // Non-fatal on filesystems without POSIX chmod
  }
  dbInstance = db;
  return db;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPasswordScrypt(password: string, expectedHash: string, salt: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function verifyStringConstantTime(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getAdminClaim(): StoredAdminClaim | null {
  const row = getDb().prepare('SELECT value FROM meta WHERE key = ?').get('admin_claim') as
    | { value: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value) as StoredAdminClaim;
  } catch {
    return null;
  }
}

export function saveAdminClaim(claim: StoredAdminClaim): void {
  getDb()
    .prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
    .run('admin_claim', JSON.stringify(claim));
}

function rowToEmployee(row: Record<string, unknown>): StoredEmployee {
  return {
    id: String(row.id),
    username: String(row.username),
    fullName: String(row.full_name),
    passwordHash: String(row.password_hash),
    salt: String(row.salt),
    disabled: Number(row.disabled) === 1,
    createdAt: String(row.created_at),
    createdBy: String(row.created_by),
    updatedAt: String(row.updated_at),
  };
}

export function listEmployees(): StoredEmployee[] {
  const rows = getDb()
    .prepare('SELECT * FROM employees ORDER BY LOWER(username) ASC')
    .all() as Record<string, unknown>[];
  return rows.map(rowToEmployee);
}

export function findEmployeeByUsername(username: string): StoredEmployee | null {
  const row = getDb()
    .prepare('SELECT * FROM employees WHERE LOWER(username) = LOWER(?) LIMIT 1')
    .get(username) as Record<string, unknown> | undefined;
  return row ? rowToEmployee(row) : null;
}

export function findEmployeeById(id: string): StoredEmployee | null {
  const row = getDb()
    .prepare('SELECT * FROM employees WHERE id = ? LIMIT 1')
    .get(id) as Record<string, unknown> | undefined;
  return row ? rowToEmployee(row) : null;
}

export function insertEmployee(emp: StoredEmployee): void {
  getDb()
    .prepare(
      `INSERT INTO employees
        (id, username, full_name, password_hash, salt, disabled, created_at, created_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      emp.id,
      emp.username,
      emp.fullName,
      emp.passwordHash,
      emp.salt,
      emp.disabled ? 1 : 0,
      emp.createdAt,
      emp.createdBy,
      emp.updatedAt
    );
}

export function updateEmployeePassword(id: string, passwordHash: string, salt: string): boolean {
  const result = getDb()
    .prepare('UPDATE employees SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?')
    .run(passwordHash, salt, new Date().toISOString(), id);
  return Number(result.changes) > 0;
}

export function updateEmployeeDisabled(id: string, disabled: boolean): StoredEmployee | null {
  const updatedAt = new Date().toISOString();
  const result = getDb()
    .prepare('UPDATE employees SET disabled = ?, updated_at = ? WHERE id = ?')
    .run(disabled ? 1 : 0, updatedAt, id);
  if (Number(result.changes) === 0) return null;
  return findEmployeeById(id);
}

export function deleteEmployeeById(id: string): boolean {
  const result = getDb().prepare('DELETE FROM employees WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function toEmployeeSummary(emp: StoredEmployee): EmployeeSummary {
  return {
    id: emp.id,
    username: emp.username,
    fullName: emp.fullName,
    disabled: emp.disabled,
    createdAt: emp.createdAt,
    createdBy: emp.createdBy,
    updatedAt: emp.updatedAt,
  };
}

export function toAuthUserFromEmployee(emp: StoredEmployee): AuthUser {
  return {
    id: emp.id,
    username: emp.username,
    fullName: emp.fullName,
    role: 'employee',
    createdAt: emp.createdAt,
  };
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, maxLen);
}

function cleanCheckStatus(value: unknown): CheckStatus {
  if (value === 'ok' || value === 'not_ok') return value;
  return '';
}

function cleanEscalationResult(value: unknown): EscalationResult {
  if (value === 'resolved' || value === 'unresolved' || value === 'unsafe_to_attempt') return value;
  return '';
}

export function sanitizeSignatureDataUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_SIGNATURE_DATA_URL_LEN) return '';
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return '';
  return trimmed;
}

export function validateAndDecodeImageDataUrl(
  value: unknown
): { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; base64: string } | { error: string } {
  if (typeof value !== 'string') {
    return { error: 'Photo data is required.' };
  }
  const match = value.trim().match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { error: 'Only JPEG, PNG, or WebP photos are supported.' };
  }
  const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
  const base64 = match[2];
  if (base64.length === 0 || base64.length > MAX_IMAGE_BASE64_LEN) {
    return { error: 'Photo is too large. Please keep each photo under 650 KB.' };
  }

  const header = Buffer.from(base64.slice(0, 24), 'base64');
  const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isPng =
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isWebp =
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP';

  if ((mimeType === 'image/jpeg' && !isJpeg) || (mimeType === 'image/png' && !isPng) || (mimeType === 'image/webp' && !isWebp)) {
    return { error: 'Photo file signature does not match its image type.' };
  }

  return { mimeType, base64 };
}

export function sanitizeIncomingLog(
  date: string,
  shift: string,
  body: Record<string, unknown>,
  actor: AuthUser,
  existing?: InspectionLog
): { log?: InspectionLog; error?: string } {
  if (!isValidDateString(date)) {
    return { error: 'Invalid date format. Use YYYY-MM-DD.' };
  }
  if (!isValidShift(shift)) {
    return { error: 'Invalid shift. Must be Morning, Afternoon, or Night.' };
  }

  const rawItems = (body.items && typeof body.items === 'object' && !Array.isArray(body.items)
    ? body.items
    : {}) as Record<string, unknown>;
  const items: Record<string, ChecklistEntry> = {};
  for (const item of ALL_CHECKLIST_ITEMS) {
    const raw = Object.prototype.hasOwnProperty.call(rawItems, item.id)
      ? (rawItems[item.id] as Record<string, unknown> | undefined)
      : undefined;
    items[item.id] = {
      reading: cleanString(raw?.reading, 200),
      status: cleanCheckStatus(raw?.status),
      remarks: cleanString(raw?.remarks, 1000),
    };
  }

  const rawReadings = (
    body.dailyReadings && typeof body.dailyReadings === 'object' && !Array.isArray(body.dailyReadings)
      ? body.dailyReadings
      : {}
  ) as Record<string, unknown>;
  const dailyReadings: Record<string, string> = {};
  for (const field of DAILY_READINGS_FIELDS) {
    const val = Object.prototype.hasOwnProperty.call(rawReadings, field.id)
      ? rawReadings[field.id]
      : undefined;
    dailyReadings[field.id] = cleanString(val, 200);
  }

  const rawRot = (body.rotation && typeof body.rotation === 'object' && !Array.isArray(body.rotation)
    ? body.rotation
    : {}) as Record<string, unknown>;
  const rotation: GeneratorRotation = {
    selectedDg: rawRot.selectedDg === 'DG-A' || rawRot.selectedDg === 'DG-B' ? rawRot.selectedDg : '',
    lastRotationDate: cleanString(rawRot.lastRotationDate, 20),
    nextDueDate: cleanString(rawRot.nextDueDate, 20),
    reasonAuthorization: cleanString(rawRot.reasonAuthorization, 500),
  };

  const rawService = Array.isArray(body.serviceRecords) ? body.serviceRecords : [];
  const serviceRecords: GeneratorServiceRow[] = (['DG-A', 'DG-B'] as const).map((unit) => {
    const match = rawService.find(
      (row) => row && typeof row === 'object' && (row as Record<string, unknown>).unit === unit
    ) as Record<string, unknown> | undefined;
    return {
      unit,
      lastServiceDateHours: cleanString(match?.lastServiceDateHours, 160),
      nextDueDateHours: cleanString(match?.nextDueDateHours, 160),
      completionJobRef: cleanString(match?.completionJobRef, 200),
    };
  });

  const rawCa = (
    body.correctiveActions && typeof body.correctiveActions === 'object' && !Array.isArray(body.correctiveActions)
      ? body.correctiveActions
      : {}
  ) as Record<string, unknown>;
  const correctiveActions: CorrectiveActions = {
    incidentsAlarms: cleanString(rawCa.incidentsAlarms, 2500),
    actionTakenInformed: cleanString(rawCa.actionTakenInformed, 2500),
    pendingMaintenance: cleanString(rawCa.pendingMaintenance, 2500),
    acFilterWaterActions: cleanString(rawCa.acFilterWaterActions, 2500),
    inspectedBy: cleanString(rawCa.inspectedBy, 120) || actor.fullName,
    signature: cleanString(rawCa.signature, 120),
    signatureData: sanitizeSignatureDataUrl(rawCa.signatureData) || existing?.correctiveActions?.signatureData || '',
    verifiedBy: existing?.verifiedBy ?? '',
  };

  const rawEscalations = Array.isArray(body.escalations) ? body.escalations.slice(0, 50) : [];
  const escalations: EscalationRecord[] = rawEscalations
    .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object' && !Array.isArray(row)))
    .map((row, idx) => ({
      id: cleanString(row.id, 64) || `esc_${Date.now()}_${idx}`,
      dateTimeStaff: cleanString(row.dateTimeStaff, 160),
      equipmentFaultCode: cleanString(row.equipmentFaultCode, 300),
      initialReadingsAffected: cleanString(row.initialReadingsAffected, 1000),
      firstLevelAction: cleanString(row.firstLevelAction, 1500),
      switchingAuthorization: cleanString(row.switchingAuthorization, 500),
      readingsAfterAction: cleanString(row.readingsAfterAction, 1000),
      result: cleanEscalationResult(row.result),
      notifiedDetails: cleanString(row.notifiedDetails, 500),
      ticketPendingOwnerTarget: cleanString(row.ticketPendingOwnerTarget, 500),
      staffSignatureSupervisor: cleanString(row.staffSignatureSupervisor, 200),
    }));

  // Once a shift log is submitted, prevent reverting it back to draft
  const status = existing?.status === 'submitted' || body.status === 'submitted' ? 'submitted' : 'draft';
  const nowIso = new Date().toISOString();
  const id = `${date}_${shift.toLowerCase()}`;

  const log: InspectionLog = {
    id,
    date,
    shift: shift as ShiftType,
    site: cleanString(body.site, 120).trim() || 'Main Data Center',
    staffName: cleanString(body.staffName, 120).trim() || actor.fullName,
    staffUsername: existing?.staffUsername || actor.username,
    inspectionTime: cleanString(body.inspectionTime, 20).trim(),
    handoverTo: cleanString(body.handoverTo, 120).trim(),
    status,
    items,
    rotation,
    serviceRecords,
    dailyReadings,
    correctiveActions,
    escalations,
    verifiedBy: existing?.verifiedBy ?? '',
    verifiedAt: existing?.verifiedAt ?? '',
    verifierSignatureData: existing?.verifierSignatureData ?? '',
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  return { log };
}

export function listLogs(filters?: { date?: string; shift?: string }): InspectionLog[] {
  const clauses: string[] = [];
  const params: string[] = [];
  if (filters?.date && isValidDateString(filters.date)) {
    clauses.push('date = ?');
    params.push(filters.date);
  }
  if (filters?.shift && isValidShift(filters.shift)) {
    clauses.push('shift = ?');
    params.push(filters.shift);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `
    SELECT payload_json FROM logs ${where}
    ORDER BY date DESC,
      CASE shift WHEN 'Night' THEN 3 WHEN 'Afternoon' THEN 2 ELSE 1 END DESC
  `;
  const rows = getDb().prepare(sql).all(...params) as Array<{ payload_json: string }>;
  return rows.map((row) => JSON.parse(row.payload_json) as InspectionLog);
}

export function getLogByKey(date: string, shift: string): InspectionLog | null {
  const id = `${date}_${shift.toLowerCase()}`;
  const row = getDb()
    .prepare('SELECT payload_json FROM logs WHERE id = ? LIMIT 1')
    .get(id) as { payload_json: string } | undefined;
  return row ? (JSON.parse(row.payload_json) as InspectionLog) : null;
}

export function upsertLog(log: InspectionLog): void {
  getDb()
    .prepare(
      `INSERT INTO logs
        (id, date, shift, status, staff_username, verified_by, verified_at, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         status = excluded.status,
         verified_by = excluded.verified_by,
         verified_at = excluded.verified_at,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`
    )
    .run(
      log.id,
      log.date,
      log.shift,
      log.status,
      log.staffUsername,
      log.verifiedBy,
      log.verifiedAt,
      JSON.stringify(log),
      log.createdAt,
      log.updatedAt
    );
}

function shiftRank(shift: string): number {
  if (shift === 'Night') return 3;
  if (shift === 'Afternoon') return 2;
  return 1;
}

export function getPreviousShiftBaseline(date: string, shift: ShiftType): PreviousShiftBaseline | null {
  const rank = shiftRank(shift);
  const rows = getDb()
    .prepare(
      `SELECT payload_json FROM logs
       WHERE date < ? OR (date = ? AND (CASE shift WHEN 'Night' THEN 3 WHEN 'Afternoon' THEN 2 ELSE 1 END) < ?)
       ORDER BY date DESC,
         CASE shift WHEN 'Night' THEN 3 WHEN 'Afternoon' THEN 2 ELSE 1 END DESC
       LIMIT 1`
    )
    .all(date, date, rank) as Array<{ payload_json: string }>;

  if (rows.length === 0) return null;
  const prev = JSON.parse(rows[0].payload_json) as InspectionLog;
  return {
    sourceDate: prev.date,
    sourceShift: prev.shift,
    dailyReadings: prev.dailyReadings ?? {},
    rotation: prev.rotation,
    serviceRecords: prev.serviceRecords ?? [],
  };
}

export function verifyLogRecord(
  log: InspectionLog,
  verifiedBy: string,
  verifierSignatureData: string
): InspectionLog {
  const nowIso = new Date().toISOString();
  const updated: InspectionLog = {
    ...log,
    verifiedBy,
    verifiedAt: nowIso,
    verifierSignatureData,
    correctiveActions: {
      ...log.correctiveActions,
      verifiedBy,
    },
    updatedAt: nowIso,
  };
  upsertLog(updated);
  return updated;
}

export function listAttachmentsForLog(logId: string): PhotoAttachment[] {
  const rows = getDb()
    .prepare('SELECT * FROM attachments WHERE log_id = ? ORDER BY created_at ASC')
    .all(logId) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    logId: String(row.log_id),
    targetType: row.target_type === 'escalation' ? 'escalation' : 'item',
    targetId: String(row.target_id),
    mimeType: String(row.mime_type) as PhotoAttachment['mimeType'],
    dataUrl: `data:${String(row.mime_type)};base64,${String(row.data_base64)}`,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
  }));
}

export function countAttachmentsForLog(logId: string): number {
  const row = getDb()
    .prepare('SELECT COUNT(*) AS count FROM attachments WHERE log_id = ?')
    .get(logId) as { count: number };
  return Number(row.count);
}

export function canAttachMoreToLog(logId: string): boolean {
  return countAttachmentsForLog(logId) < MAX_ATTACHMENTS_PER_LOG;
}

export function insertAttachment(input: {
  id: string;
  logId: string;
  targetType: 'item' | 'escalation';
  targetId: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
  createdBy: string;
}): PhotoAttachment {
  const createdAt = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO attachments
        (id, log_id, target_type, target_id, mime_type, data_base64, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.logId,
      input.targetType,
      input.targetId,
      input.mimeType,
      input.base64,
      input.createdBy,
      createdAt
    );
  return {
    id: input.id,
    logId: input.logId,
    targetType: input.targetType,
    targetId: input.targetId,
    mimeType: input.mimeType,
    dataUrl: `data:${input.mimeType};base64,${input.base64}`,
    createdBy: input.createdBy,
    createdAt,
  };
}

export function getAttachmentById(id: string): { id: string; logId: string; createdBy: string } | null {
  const row = getDb()
    .prepare('SELECT id, log_id, created_by FROM attachments WHERE id = ? LIMIT 1')
    .get(id) as { id: string; log_id: string; created_by: string } | undefined;
  return row ? { id: row.id, logId: row.log_id, createdBy: row.created_by } : null;
}

export function deleteAttachmentById(id: string): boolean {
  const result = getDb().prepare('DELETE FROM attachments WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}
