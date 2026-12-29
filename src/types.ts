export type ShiftType = 'Morning' | 'Afternoon' | 'Night';

export type UserRole = 'admin' | 'employee';

export type CheckStatus = '' | 'ok' | 'not_ok';

export type LogStatus = 'draft' | 'submitted';

export type EscalationResult = '' | 'resolved' | 'unresolved' | 'unsafe_to_attempt';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  createdAt?: string;
}

export interface EmployeeSummary {
  id: string;
  username: string;
  fullName: string;
  disabled?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
}

export interface ChecklistItemDef {
  id: string;
  label: string;
  hint?: string;
}

export interface ChecklistSectionDef {
  id: string;
  number: string;
  title: string;
  groupTitle?: string;
  note?: string;
  warningNote?: string;
  items: ChecklistItemDef[];
}

export interface ChecklistEntry {
  reading: string;
  status: CheckStatus;
  remarks: string;
}

export interface GeneratorRotation {
  selectedDg: '' | 'DG-A' | 'DG-B';
  lastRotationDate: string;
  nextDueDate: string;
  reasonAuthorization: string;
}

export interface GeneratorServiceRow {
  unit: 'DG-A' | 'DG-B';
  lastServiceDateHours: string;
  nextDueDateHours: string;
  completionJobRef: string;
}

export interface CorrectiveActions {
  incidentsAlarms: string;
  actionTakenInformed: string;
  pendingMaintenance: string;
  acFilterWaterActions: string;
  inspectedBy: string;
  signature: string;
  signatureData?: string;
  verifiedBy: string;
}

export interface EscalationRecord {
  id: string;
  dateTimeStaff: string;
  equipmentFaultCode: string;
  initialReadingsAffected: string;
  firstLevelAction: string;
  switchingAuthorization: string;
  readingsAfterAction: string;
  result: EscalationResult;
  notifiedDetails: string;
  ticketPendingOwnerTarget: string;
  staffSignatureSupervisor: string;
}

export interface InspectionLog {
  id: string;
  date: string; // YYYY-MM-DD
  shift: ShiftType;
  site: string;
  staffName: string;
  staffUsername: string;
  inspectionTime: string;
  handoverTo: string;
  status: LogStatus;
  items: Record<string, ChecklistEntry>;
  rotation: GeneratorRotation;
  serviceRecords: GeneratorServiceRow[];
  dailyReadings: Record<string, string>;
  correctiveActions: CorrectiveActions;
  escalations: EscalationRecord[];
  verifiedBy: string;
  verifiedAt: string;
  verifierSignatureData?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoAttachment {
  id: string;
  logId: string;
  targetType: 'item' | 'escalation';
  targetId: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  createdBy: string;
  createdAt: string;
}

export interface PreviousShiftBaseline {
  sourceDate: string;
  sourceShift: ShiftType;
  dailyReadings: Record<string, string>;
  rotation: GeneratorRotation;
  serviceRecords: GeneratorServiceRow[];
}

export interface LogSummary {
  id: string;
  date: string;
  shift: ShiftType;
  site: string;
  staffName: string;
  staffUsername: string;
  inspectionTime: string;
  handoverTo: string;
  status: LogStatus;
  okCount: number;
  notOkCount: number;
  checkedCount: number;
  totalItems: number;
  escalationCount: number;
  verifiedBy: string;
  verifiedAt: string;
  updatedAt: string;
}

export interface AuthBootstrapStatus {
  adminConfiguredByEnv: boolean;
  adminClaimed: boolean;
  needsSetup: boolean;
  defaultAdminUsername: string;
}
