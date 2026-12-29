import type { InspectionLog, PhotoAttachment, ShiftType } from '../types';
import { getActiveServerBaseUrl } from './serverConfig';

export interface QueuedLogEntry {
  key: string; // `${date}_${shift.toLowerCase()}`
  date: string;
  shift: ShiftType;
  log: InspectionLog;
  pendingSync: boolean;
  savedAt: string;
}

export interface QueuedAttachmentEntry {
  tempId: string;
  date: string;
  shift: ShiftType;
  logId: string;
  targetType: 'item' | 'escalation';
  targetId: string;
  dataUrl: string;
  createdBy: string;
  queuedAt: string;
}

interface OfflineStoreState {
  drafts: Record<string, QueuedLogEntry>;
  attachments: QueuedAttachmentEntry[];
}

function storageKey(serverScope: string): string {
  const scope = serverScope || 'same-origin';
  return `tg_dc_log_offline_v1:${scope}`;
}

function emptyState(): OfflineStoreState {
  return { drafts: {}, attachments: [] };
}

function readState(serverScope: string = getActiveServerBaseUrl()): OfflineStoreState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(storageKey(serverScope));
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<OfflineStoreState>;
    return {
      drafts:
        parsed.drafts && typeof parsed.drafts === 'object' && !Array.isArray(parsed.drafts)
          ? parsed.drafts
          : {},
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(state: OfflineStoreState, serverScope: string = getActiveServerBaseUrl()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(serverScope), JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota errors
  }
}

export function makeLogKey(date: string, shift: ShiftType): string {
  return `${date}_${shift.toLowerCase()}`;
}

export function saveOfflineDraft(
  log: InspectionLog,
  pendingSync: boolean,
  serverScope?: string
): QueuedLogEntry {
  const state = readState(serverScope);
  const key = makeLogKey(log.date, log.shift);
  const entry: QueuedLogEntry = {
    key,
    date: log.date,
    shift: log.shift,
    log,
    pendingSync,
    savedAt: new Date().toISOString(),
  };
  state.drafts[key] = entry;
  writeState(state, serverScope);
  return entry;
}

export function getOfflineDraft(
  date: string,
  shift: ShiftType,
  serverScope?: string
): QueuedLogEntry | null {
  const state = readState(serverScope);
  const key = makeLogKey(date, shift);
  return Object.prototype.hasOwnProperty.call(state.drafts, key) ? state.drafts[key] : null;
}

export function clearOfflineDraft(date: string, shift: ShiftType, serverScope?: string): void {
  const state = readState(serverScope);
  const key = makeLogKey(date, shift);
  if (Object.prototype.hasOwnProperty.call(state.drafts, key)) {
    delete state.drafts[key];
    writeState(state, serverScope);
  }
}

export function listPendingDrafts(serverScope?: string): QueuedLogEntry[] {
  const state = readState(serverScope);
  return Object.values(state.drafts)
    .filter((entry) => entry.pendingSync)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function queueOfflineAttachment(
  input: Omit<QueuedAttachmentEntry, 'tempId' | 'queuedAt'>,
  serverScope?: string
): QueuedAttachmentEntry {
  const state = readState(serverScope);
  const entry: QueuedAttachmentEntry = {
    ...input,
    tempId: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: new Date().toISOString(),
  };
  state.attachments.push(entry);
  writeState(state, serverScope);
  return entry;
}

export function listQueuedAttachments(
  date?: string,
  shift?: ShiftType,
  serverScope?: string
): QueuedAttachmentEntry[] {
  const state = readState(serverScope);
  if (!date || !shift) return state.attachments;
  const logId = makeLogKey(date, shift);
  return state.attachments.filter((a) => a.logId === logId);
}

export function removeQueuedAttachment(tempId: string, serverScope?: string): void {
  const state = readState(serverScope);
  state.attachments = state.attachments.filter((a) => a.tempId !== tempId);
  writeState(state, serverScope);
}

export function queuedAttachmentToDisplay(entry: QueuedAttachmentEntry): PhotoAttachment {
  return {
    id: entry.tempId,
    logId: entry.logId,
    targetType: entry.targetType,
    targetId: entry.targetId,
    mimeType: 'image/jpeg',
    dataUrl: entry.dataUrl,
    createdBy: entry.createdBy,
    createdAt: entry.queuedAt,
  };
}

export function countTotalPendingSync(serverScope?: string): number {
  const state = readState(serverScope);
  const drafts = Object.values(state.drafts).filter((d) => d.pendingSync).length;
  return drafts + state.attachments.length;
}
