import { ALL_CHECKLIST_ITEMS, DAILY_READINGS_FIELDS } from '../data/checklistTemplate';
import type {
  ChecklistEntry,
  EscalationRecord,
  InspectionLog,
  LogSummary,
  ShiftType,
} from '../types';

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentTimeString(now: Date = new Date()): string {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function detectShiftFromHour(hour: number): ShiftType {
  if (hour >= 6 && hour < 14) return 'Morning';
  if (hour >= 14 && hour < 22) return 'Afternoon';
  return 'Night';
}

export function createEmptyLog(params: {
  date: string;
  shift: ShiftType;
  staffName: string;
  staffUsername: string;
  site?: string;
  inspectionTime?: string;
}): InspectionLog {
  const items: Record<string, ChecklistEntry> = {};
  for (const item of ALL_CHECKLIST_ITEMS) {
    items[item.id] = { reading: '', status: '', remarks: '' };
  }

  const dailyReadings: Record<string, string> = {};
  for (const field of DAILY_READINGS_FIELDS) {
    dailyReadings[field.id] = '';
  }

  const nowIso = new Date().toISOString();
  return {
    id: `${params.date}_${params.shift.toLowerCase()}`,
    date: params.date,
    shift: params.shift,
    site: params.site ?? 'Main Data Center',
    staffName: params.staffName,
    staffUsername: params.staffUsername,
    inspectionTime: params.inspectionTime ?? getCurrentTimeString(),
    handoverTo: '',
    status: 'draft',
    items,
    rotation: {
      selectedDg: '',
      lastRotationDate: '',
      nextDueDate: '',
      reasonAuthorization: '',
    },
    serviceRecords: [
      { unit: 'DG-A', lastServiceDateHours: '', nextDueDateHours: '', completionJobRef: '' },
      { unit: 'DG-B', lastServiceDateHours: '', nextDueDateHours: '', completionJobRef: '' },
    ],
    dailyReadings,
    correctiveActions: {
      incidentsAlarms: '',
      actionTakenInformed: '',
      pendingMaintenance: '',
      acFilterWaterActions: '',
      inspectedBy: params.staffName,
      signature: '',
      verifiedBy: '',
    },
    escalations: [],
    verifiedBy: '',
    verifiedAt: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createEmptyEscalation(staffName: string): EscalationRecord {
  const stamp = `${getTodayDateString()} ${getCurrentTimeString()} / ${staffName}`;
  return {
    id: `esc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dateTimeStaff: stamp,
    equipmentFaultCode: '',
    initialReadingsAffected: '',
    firstLevelAction: '',
    switchingAuthorization: '',
    readingsAfterAction: '',
    result: '',
    notifiedDetails: '',
    ticketPendingOwnerTarget: '',
    staffSignatureSupervisor: '',
  };
}

export interface LogStats {
  totalItems: number;
  checkedCount: number;
  okCount: number;
  notOkCount: number;
  pendingCount: number;
  completionPct: number;
  escalationCount: number;
  filledReadingsCount: number;
  totalReadingsCount: number;
}

export function computeLogStats(log: InspectionLog): LogStats {
  const totalItems = ALL_CHECKLIST_ITEMS.length;
  let okCount = 0;
  let notOkCount = 0;

  for (const item of ALL_CHECKLIST_ITEMS) {
    const entry = log.items[item.id];
    if (entry?.status === 'ok') okCount += 1;
    else if (entry?.status === 'not_ok') notOkCount += 1;
  }

  const checkedCount = okCount + notOkCount;
  const pendingCount = totalItems - checkedCount;
  const completionPct = totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;

  let filledReadingsCount = 0;
  for (const field of DAILY_READINGS_FIELDS) {
    if ((log.dailyReadings[field.id] ?? '').trim().length > 0) {
      filledReadingsCount += 1;
    }
  }

  return {
    totalItems,
    checkedCount,
    okCount,
    notOkCount,
    pendingCount,
    completionPct,
    escalationCount: log.escalations.length,
    filledReadingsCount,
    totalReadingsCount: DAILY_READINGS_FIELDS.length,
  };
}

export function summarizeLog(log: InspectionLog): LogSummary {
  const stats = computeLogStats(log);
  return {
    id: log.id,
    date: log.date,
    shift: log.shift,
    site: log.site,
    staffName: log.staffName,
    staffUsername: log.staffUsername,
    inspectionTime: log.inspectionTime,
    handoverTo: log.handoverTo,
    status: log.status,
    okCount: stats.okCount,
    notOkCount: stats.notOkCount,
    checkedCount: stats.checkedCount,
    totalItems: stats.totalItems,
    escalationCount: stats.escalationCount,
    verifiedBy: log.verifiedBy,
    verifiedAt: log.verifiedAt,
    updatedAt: log.updatedAt,
  };
}

export function computeRotationDaysRemaining(nextDueDate: string, todayDate: string = getTodayDateString()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate) || !/^\d{4}-\d{2}-\d{2}$/.test(todayDate)) {
    return null;
  }
  const due = new Date(`${nextDueDate}T00:00:00Z`).getTime();
  const today = new Date(`${todayDate}T00:00:00Z`).getTime();
  if (Number.isNaN(due) || Number.isNaN(today)) return null;
  return Math.round((due - today) / (1000 * 60 * 60 * 24));
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3) return 'Username must be at least 3 characters.';
  if (trimmed.length > 32) return 'Username must be 32 characters or fewer.';
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return 'Username may only contain letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.trim().length === 0) return 'Password cannot be blank or spaces only.';
  if (password.length < 6) return 'Password must be at least 6 characters.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  return null;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidShift(value: string): value is ShiftType {
  return value === 'Morning' || value === 'Afternoon' || value === 'Night';
}

export function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection (including whitespace-padded formulas)
  const neutralized = /^[=+\-@\t\r]/.test(str) || /^\s+[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildLogCsv(log: InspectionLog): string {
  const rows: string[][] = [
    ['Section', 'Item ID', 'Inspection Point / Parameter', 'Reading / Status', 'OK / Not OK', 'Remarks / Action'],
    ['Header', 'DATE', 'Date', log.date, '', ''],
    ['Header', 'SHIFT', 'Shift', log.shift, '', ''],
    ['Header', 'SITE', 'DC / Site', log.site, '', ''],
    ['Header', 'STAFF', 'Staff Name', log.staffName, '', log.staffUsername],
    ['Header', 'TIME', 'Inspection Time', log.inspectionTime, '', ''],
    ['Header', 'HANDOVER', 'Handover To', log.handoverTo, '', ''],
  ];

  for (const item of ALL_CHECKLIST_ITEMS) {
    const entry = log.items[item.id] ?? { reading: '', status: '', remarks: '' };
    const statusLabel = entry.status === 'ok' ? 'OK' : entry.status === 'not_ok' ? 'Not OK' : 'Pending';
    rows.push([`Sec ${item.sectionNumber}`, item.id, item.label, entry.reading, statusLabel, entry.remarks]);
  }

  for (const field of DAILY_READINGS_FIELDS) {
    rows.push(['Daily Readings', field.id, field.label, log.dailyReadings[field.id] ?? '', '', '']);
  }

  rows.push(['Rotation', '2B', 'Selected DG', log.rotation.selectedDg, '', log.rotation.reasonAuthorization]);
  rows.push(['Rotation', '2B', 'Last / Next Rotation Date', `${log.rotation.lastRotationDate} / ${log.rotation.nextDueDate}`, '', '']);

  for (const svc of log.serviceRecords) {
    rows.push(['Servicing', svc.unit, 'Service Record', svc.lastServiceDateHours, svc.nextDueDateHours, svc.completionJobRef]);
  }

  rows.push(['Corrective', 'INC', 'Incidents / alarms / abnormal observations', log.correctiveActions.incidentsAlarms, '', '']);
  rows.push(['Corrective', 'ACT', 'Action taken / Electrical Head or Operation Head informed', log.correctiveActions.actionTakenInformed, '', '']);
  rows.push(['Corrective', 'PND', 'Pending maintenance / responsible person / target date', log.correctiveActions.pendingMaintenance, '', '']);
  rows.push(['Corrective', 'AC', 'AC unit IDs, filter replacements and water system actions', log.correctiveActions.acFilterWaterActions, '', '']);
  rows.push(['Sign-off', 'SIG', 'Inspected by / Signature / Verified by', log.correctiveActions.inspectedBy, log.correctiveActions.signature, log.verifiedBy || log.correctiveActions.verifiedBy]);

  for (const esc of log.escalations) {
    rows.push([
      'Escalation 11',
      esc.id,
      esc.equipmentFaultCode,
      esc.initialReadingsAffected,
      esc.result || 'Pending',
      `${esc.firstLevelAction} | Auth: ${esc.switchingAuthorization} | After: ${esc.readingsAfterAction} | Notified: ${esc.notifiedDetails} | Ticket: ${esc.ticketPendingOwnerTarget}`,
    ]);
  }

  return rows.map((row) => row.map(csvEscape).join(',')).join('\n');
}
