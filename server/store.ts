import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
  createdAt: string;
  createdBy: string;
}

export interface DatabaseSchema {
  version: number;
  adminClaim: StoredAdminClaim | null;
  employees: StoredEmployee[];
  logs: Record<string, InspectionLog>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

function ensureConfinement(targetPath: string, baseDir: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    throw new Error('Invalid storage path');
  }
  return resolved;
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

function emptyDb(): DatabaseSchema {
  return {
    version: 1,
    adminClaim: null,
    employees: [],
    logs: {},
  };
}

export function loadDatabase(): DatabaseSchema {
  const safePath = ensureConfinement(STORE_PATH, DATA_DIR);
  if (!fs.existsSync(safePath)) {
    return emptyDb();
  }
  const raw = fs.readFileSync(safePath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
  const safeLogs: Record<string, InspectionLog> = {};
  if (parsed.logs && typeof parsed.logs === 'object' && !Array.isArray(parsed.logs)) {
    for (const [key, value] of Object.entries(parsed.logs)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        safeLogs[key] = value as InspectionLog;
      }
    }
  }
  return {
    version: 1,
    adminClaim: parsed.adminClaim ?? null,
    employees: Array.isArray(parsed.employees) ? parsed.employees : [],
    logs: safeLogs,
  };
}

export function saveDatabase(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const safePath = ensureConfinement(STORE_PATH, DATA_DIR);
  const tmpPath = ensureConfinement(
    path.join(DATA_DIR, `store.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`),
    DATA_DIR
  );
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, safePath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}

export function toEmployeeSummary(emp: StoredEmployee): EmployeeSummary {
  return {
    id: emp.id,
    username: emp.username,
    fullName: emp.fullName,
    createdAt: emp.createdAt,
    createdBy: emp.createdBy,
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

  const rawRot = (body.rotation && typeof body.rotation === 'object' ? body.rotation : {}) as Record<string, unknown>;
  const rotation: GeneratorRotation = {
    selectedDg: rawRot.selectedDg === 'DG-A' || rawRot.selectedDg === 'DG-B' ? rawRot.selectedDg : '',
    lastRotationDate: cleanString(rawRot.lastRotationDate, 20),
    nextDueDate: cleanString(rawRot.nextDueDate, 20),
    reasonAuthorization: cleanString(rawRot.reasonAuthorization, 500),
  };

  const rawService = Array.isArray(body.serviceRecords) ? body.serviceRecords : [];
  const serviceRecords: GeneratorServiceRow[] = (['DG-A', 'DG-B'] as const).map((unit) => {
    const match = rawService.find((row) => row && typeof row === 'object' && (row as Record<string, unknown>).unit === unit) as
      | Record<string, unknown>
      | undefined;
    return {
      unit,
      lastServiceDateHours: cleanString(match?.lastServiceDateHours, 160),
      nextDueDateHours: cleanString(match?.nextDueDateHours, 160),
      completionJobRef: cleanString(match?.completionJobRef, 200),
    };
  });

  const rawCa = (
    body.correctiveActions && typeof body.correctiveActions === 'object' ? body.correctiveActions : {}
  ) as Record<string, unknown>;
  const correctiveActions: CorrectiveActions = {
    incidentsAlarms: cleanString(rawCa.incidentsAlarms, 2500),
    actionTakenInformed: cleanString(rawCa.actionTakenInformed, 2500),
    pendingMaintenance: cleanString(rawCa.pendingMaintenance, 2500),
    acFilterWaterActions: cleanString(rawCa.acFilterWaterActions, 2500),
    inspectedBy: cleanString(rawCa.inspectedBy, 120) || actor.fullName,
    signature: cleanString(rawCa.signature, 120),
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
  const status =
    existing?.status === 'submitted' || body.status === 'submitted' ? 'submitted' : 'draft';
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
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  return { log };
}
