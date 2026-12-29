import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  Save,
  Send,
  Printer,
  Download,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  WifiOff,
  RefreshCw,
  Copy,
  ShieldCheck,
} from 'lucide-react';
import type {
  AuthUser,
  ChecklistEntry,
  EscalationRecord,
  InspectionLog,
  LogSummary,
  PhotoAttachment,
  ShiftType,
} from '../types';
import {
  CHECKLIST_SECTIONS,
  DAILY_READINGS_FIELDS,
  DOCUMENT_META,
  SHIFT_OPTIONS,
} from '../data/checklistTemplate';
import {
  buildLogCsv,
  computeLogStats,
  computeRotationDaysRemaining,
  createEmptyEscalation,
  createEmptyLog,
} from '../utils/logHelpers';
import { DAILY_LOG_STEPS } from '../utils/pagination';
import {
  fetchLogDetail,
  fetchLogs,
  saveLog,
  fetchPreviousShiftBaseline,
  verifyLog,
  fetchAttachments,
  uploadAttachment,
  deleteAttachment,
  ApiError,
} from '../utils/api';
import {
  clearOfflineDraft,
  countTotalPendingSync,
  getOfflineDraft,
  listPendingDrafts,
  listQueuedAttachments,
  makeLogKey,
  queueOfflineAttachment,
  queuedAttachmentToDisplay,
  removeQueuedAttachment,
  saveOfflineDraft,
} from '../utils/offlineQueue';
import { ChecklistSectionCard } from './ChecklistSectionCard';
import { PhotoAttachmentStrip } from './PhotoAttachmentStrip';
import { SignaturePad } from './SignaturePad';
import { GlidingTabs } from './motion/GlidingTabs';
import { HoldToDeleteButton } from './motion/HoldToDeleteButton';
import { ProgressButton, type ProgressButtonStatus } from './motion/ProgressButton';
import { LiquidCheckmark } from './motion/LiquidCheckmark';
import { ElasticPullRefresh } from './motion/ElasticPullRefresh';

interface DailyLogViewProps {
  user: AuthUser;
  selectedDate: string;
  selectedShift: ShiftType;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: ShiftType) => void;
  onOpenPrintReport: (log: InspectionLog) => void;
}

export function DailyLogView({
  user,
  selectedDate,
  selectedShift,
  onChangeDate,
  onChangeShift,
  onOpenPrintReport,
}: DailyLogViewProps) {
  const [log, setLog] = useState<InspectionLog>(() =>
    createEmptyLog({
      date: selectedDate,
      shift: selectedShift,
      staffName: user.fullName,
      staffUsername: user.username,
    })
  );
  const [shiftSummaries, setShiftSummaries] = useState<LogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draftBtnStatus, setDraftBtnStatus] = useState<ProgressButtonStatus>('idle');
  const [submitBtnStatus, setSubmitBtnStatus] = useState<ProgressButtonStatus>('idle');
  const [dirty, setDirty] = useState(false);
  const [existsOnServer, setExistsOnServer] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncing, setSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => countTotalPendingSync());
  const [attachments, setAttachments] = useState<PhotoAttachment[]>([]);
  const [copyingBaseline, setCopyingBaseline] = useState(false);
  const [verifierName, setVerifierName] = useState('');
  const [verifierSignature, setVerifierSignature] = useState('');
  const [verifyBtnStatus, setVerifyBtnStatus] = useState<ProgressButtonStatus>('idle');

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [filterMode, setFilterMode] = useState<'step' | 'pending' | 'not_ok'>('step');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);

  const autoSaveTimerRef = useRef<number | null>(null);
  const activeShiftKeyRef = useRef<string>(makeLogKey(selectedDate, selectedShift));
  activeShiftKeyRef.current = makeLogKey(selectedDate, selectedShift);

  const refreshPendingCount = useCallback(() => {
    setPendingSyncCount(countTotalPendingSync());
  }, []);

  const loadCurrentShift = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    const localDraft = getOfflineDraft(selectedDate, selectedShift);
    const localQueuedAtts = listQueuedAttachments(selectedDate, selectedShift).map(
      queuedAttachmentToDisplay
    );
    const emptyFallback = createEmptyLog({
      date: selectedDate,
      shift: selectedShift,
      staffName: user.fullName,
      staffUsername: user.username,
    });

    try {
      const [detail, summaries, serverAtts] = await Promise.all([
        fetchLogDetail(selectedDate, selectedShift),
        fetchLogs({ date: selectedDate }),
        fetchAttachments(selectedDate, selectedShift).catch(() => [] as PhotoAttachment[]),
      ]);
      setIsOnline(true);
      setShiftSummaries(summaries);
      setAttachments([...serverAtts, ...localQueuedAtts]);

      const useLocal =
        Boolean(localDraft?.pendingSync) &&
        (!detail || localDraft!.savedAt > (detail.updatedAt || ''));

      if (useLocal && localDraft) {
        setLog(localDraft.log);
        setExistsOnServer(Boolean(detail));
        setVerifierName(localDraft.log.verifiedBy || localDraft.log.correctiveActions.verifiedBy || '');
        setVerifierSignature(localDraft.log.verifierSignatureData || '');
        setDirty(true);
        setFeedback({
          type: 'warning',
          message: 'Loaded unsynced offline draft from this device. Tap Sync Now or Save to upload.',
        });
      } else if (detail) {
        setLog(detail);
        setExistsOnServer(true);
        setVerifierName(detail.verifiedBy || detail.correctiveActions.verifiedBy || '');
        setVerifierSignature(detail.verifierSignatureData || '');
        setDirty(false);
      } else {
        setLog(emptyFallback);
        setExistsOnServer(false);
        setVerifierName('');
        setVerifierSignature('');
        setDirty(false);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({
          type: 'error',
          message: err.message,
        });
      } else {
        setIsOnline(false);
        setAttachments(localQueuedAtts);
        if (localDraft) {
          setLog(localDraft.log);
          setVerifierName(localDraft.log.verifiedBy || localDraft.log.correctiveActions.verifiedBy || '');
          setVerifierSignature(localDraft.log.verifierSignatureData || '');
          setDirty(localDraft.pendingSync);
          setFeedback({
            type: 'warning',
            message: 'Offline mode: showing saved draft from this device. Changes will sync when reconnected.',
          });
        } else {
          setLog(emptyFallback);
          setVerifierName('');
          setVerifierSignature('');
          setDirty(false);
          setFeedback({
            type: 'warning',
            message: 'Offline mode: new entries will be stored safely on this device and synced later.',
          });
        }
        setExistsOnServer(false);
      }
    } finally {
      refreshPendingCount();
      setLoading(false);
    }
  }, [selectedDate, selectedShift, user.fullName, user.username, refreshPendingCount]);

  useEffect(() => {
    void loadCurrentShift();
  }, [loadCurrentShift]);

  // Auto-save dirty changes locally so no work is lost if Wi-Fi drops
  useEffect(() => {
    if (!dirty || loading) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      saveOfflineDraft(
        {
          ...log,
          date: selectedDate,
          shift: selectedShift,
        },
        true
      );
      refreshPendingCount();
    }, 700);
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [log, dirty, loading, selectedDate, selectedShift, refreshPendingCount]);

  const flushAttachmentsForShift = useCallback(
    async (date: string, shift: ShiftType) => {
      const queued = listQueuedAttachments(date, shift);
      let uploadedCount = 0;
      let failedCount = 0;
      for (const att of queued) {
        try {
          await uploadAttachment({
            date: att.date,
            shift: att.shift,
            targetType: att.targetType,
            targetId: att.targetId,
            dataUrl: att.dataUrl,
          });
          removeQueuedAttachment(att.tempId);
          uploadedCount += 1;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
            removeQueuedAttachment(att.tempId);
          }
          failedCount += 1;
        }
      }
      return { uploadedCount, failedCount };
    },
    []
  );

  const syncPendingQueue = useCallback(async () => {
    if (syncing) return;
    const pendingDrafts = listPendingDrafts();
    const pendingAtts = listQueuedAttachments();
    if (pendingDrafts.length === 0 && pendingAtts.length === 0) {
      refreshPendingCount();
      return;
    }

    setSyncing(true);
    let syncedLogs = 0;
    let syncedPhotos = 0;
    let failed = 0;

    try {
      // 1. Sync pending logs first so attachment foreign keys exist on the server
      for (const draft of pendingDrafts) {
        try {
          const res = await saveLog(draft.log);
          clearOfflineDraft(draft.date, draft.shift);
          syncedLogs += 1;
          if (makeLogKey(draft.date, draft.shift) === activeShiftKeyRef.current) {
            setLog(res.log);
            setExistsOnServer(true);
            setDirty(false);
            setShiftSummaries((prev) => [
              ...prev.filter((s) => s.id !== res.summary.id),
              res.summary,
            ]);
          }
        } catch {
          failed += 1;
        }
      }

      // 2. Sync pending photos
      const remainingAtts = listQueuedAttachments();
      for (const att of remainingAtts) {
        try {
          await uploadAttachment({
            date: att.date,
            shift: att.shift,
            targetType: att.targetType,
            targetId: att.targetId,
            dataUrl: att.dataUrl,
          });
          removeQueuedAttachment(att.tempId);
          syncedPhotos += 1;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
            removeQueuedAttachment(att.tempId);
          }
          failed += 1;
        }
      }

      if (syncedLogs > 0 || syncedPhotos > 0) {
        setIsOnline(true);
        try {
          const serverAtts = await fetchAttachments(selectedDate, selectedShift);
          const stillQueued = listQueuedAttachments(selectedDate, selectedShift).map(
            queuedAttachmentToDisplay
          );
          setAttachments([...serverAtts, ...stillQueued]);
        } catch {
          // ignore refresh error
        }
      }

      refreshPendingCount();

      if (failed === 0 && (syncedLogs > 0 || syncedPhotos > 0)) {
        setFeedback({
          type: 'success',
          message: `Synced ${syncedLogs} ${syncedLogs === 1 ? 'log' : 'logs'} and ${syncedPhotos} ${syncedPhotos === 1 ? 'photo' : 'photos'} to the server.`,
        });
      } else if (failed > 0) {
        setFeedback({
          type: 'warning',
          message: `Synced ${syncedLogs} log(s) and ${syncedPhotos} photo(s); ${failed} item(s) still waiting to sync.`,
        });
      }
    } finally {
      setSyncing(false);
    }
  }, [syncing, refreshPendingCount, selectedDate, selectedShift]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncPendingQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncPendingQueue]);

  const stats = computeLogStats(log);
  const rotationDays = computeRotationDaysRemaining(log.rotation.nextDueDate);
  const currentStep = DAILY_LOG_STEPS[currentStepIndex];

  const stepProgress = useMemo(() => {
    return DAILY_LOG_STEPS.map((step) => {
      if (step.kind === 'checklist') {
        const items = CHECKLIST_SECTIONS.filter((s) => step.sectionIds.includes(s.id)).flatMap(
          (s) => s.items
        );
        const checked = items.filter((i) => {
          const st = log.items[i.id]?.status;
          return st === 'ok' || st === 'not_ok';
        }).length;
        const notOk = items.filter((i) => log.items[i.id]?.status === 'not_ok').length;
        return {
          total: items.length,
          checked,
          notOk,
          done: items.length > 0 && checked === items.length,
        };
      }
      if (step.kind === 'readings') {
        return {
          total: stats.totalReadingsCount,
          checked: stats.filledReadingsCount,
          notOk: 0,
          done: stats.totalReadingsCount > 0 && stats.filledReadingsCount === stats.totalReadingsCount,
        };
      }
      return {
        total: 1,
        checked: log.status === 'submitted' || log.correctiveActions.signature.trim() ? 1 : 0,
        notOk: stats.escalationCount,
        done: log.status === 'submitted',
      };
    });
  }, [log, stats.totalReadingsCount, stats.filledReadingsCount, stats.escalationCount]);

  function goToStep(index: number) {
    const clamped = Math.min(Math.max(0, index), DAILY_LOG_STEPS.length - 1);
    setFilterMode('step');
    setCurrentStepIndex(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateEntry(itemId: string, patch: Partial<ChecklistEntry>) {
    setLog((prev) => ({
      ...prev,
      items: {
        ...prev.items,
        [itemId]: {
          ...(prev.items[itemId] ?? { reading: '', status: '', remarks: '' }),
          ...patch,
        },
      },
    }));
    setDirty(true);
  }

  function markSectionRemainingOk(sectionId: string) {
    const section = CHECKLIST_SECTIONS.find((s) => s.id === sectionId);
    if (!section) return;
    setLog((prev) => {
      const nextItems = { ...prev.items };
      for (const item of section.items) {
        const current = nextItems[item.id] ?? { reading: '', status: '', remarks: '' };
        if (!current.status) {
          nextItems[item.id] = { ...current, status: 'ok' };
        }
      }
      return { ...prev, items: nextItems };
    });
    setDirty(true);
  }

  function updateEscalation(id: string, patch: Partial<EscalationRecord>) {
    setLog((prev) => ({
      ...prev,
      escalations: prev.escalations.map((esc) => (esc.id === id ? { ...esc, ...patch } : esc)),
    }));
    setDirty(true);
  }

  function addEscalation() {
    setLog((prev) => ({
      ...prev,
      escalations: [...prev.escalations, createEmptyEscalation(log.staffName || user.fullName)],
    }));
    setDirty(true);
  }

  function removeEscalation(id: string) {
    setLog((prev) => ({
      ...prev,
      escalations: prev.escalations.filter((esc) => esc.id !== id),
    }));
    setDirty(true);
  }

  const attachmentsByItem = useMemo(() => {
    const map: Record<string, PhotoAttachment[]> = {};
    for (const att of attachments) {
      if (att.targetType === 'item') {
        if (!map[att.targetId]) map[att.targetId] = [];
        map[att.targetId].push(att);
      }
    }
    return map;
  }, [attachments]);

  const attachmentsByEscalation = useMemo(() => {
    const map: Record<string, PhotoAttachment[]> = {};
    for (const att of attachments) {
      if (att.targetType === 'escalation') {
        if (!map[att.targetId]) map[att.targetId] = [];
        map[att.targetId].push(att);
      }
    }
    return map;
  }, [attachments]);

  async function handleAddPhoto(
    targetType: 'item' | 'escalation',
    targetId: string,
    dataUrl: string
  ) {
    const logId = makeLogKey(selectedDate, selectedShift);
    if (isOnline && existsOnServer) {
      try {
        const uploaded = await uploadAttachment({
          date: selectedDate,
          shift: selectedShift,
          targetType,
          targetId,
          dataUrl,
        });
        setAttachments((prev) => [...prev, uploaded]);
        return;
      } catch (err) {
        if (err instanceof ApiError) {
          setFeedback({ type: 'error', message: err.message });
          throw err;
        }
        setIsOnline(false);
      }
    }

    const queued = queueOfflineAttachment({
      date: selectedDate,
      shift: selectedShift,
      logId,
      targetType,
      targetId,
      dataUrl,
      createdBy: user.username,
    });
    setAttachments((prev) => [...prev, queuedAttachmentToDisplay(queued)]);
    refreshPendingCount();
    setFeedback({
      type: 'warning',
      message: existsOnServer
        ? 'Photo saved offline on this device — will upload when reconnected.'
        : 'Photo attached locally — tap Save Draft or Submit Log to upload it with this shift.',
    });
  }

  async function handleRemovePhoto(attachment: PhotoAttachment) {
    if (attachment.id.startsWith('local_')) {
      removeQueuedAttachment(attachment.id);
      setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
      refreshPendingCount();
      return;
    }
    try {
      await deleteAttachment(attachment.id);
      setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Could not remove photo.',
      });
    }
  }

  async function handleCopyPreviousShift() {
    setCopyingBaseline(true);
    setFeedback(null);
    try {
      const baseline = await fetchPreviousShiftBaseline(selectedDate, selectedShift);
      if (!baseline) {
        setFeedback({
          type: 'warning',
          message: 'No earlier shift record was found to copy baseline readings from.',
        });
        return;
      }

      const nextReadings = { ...log.dailyReadings };
      let filledCount = 0;
      for (const field of DAILY_READINGS_FIELDS) {
        const prevVal = baseline.dailyReadings[field.id];
        if (!nextReadings[field.id]?.trim() && prevVal?.trim()) {
          nextReadings[field.id] = prevVal;
          filledCount += 1;
        }
      }

      const nextRotation = {
        selectedDg: (log.rotation.selectedDg || baseline.rotation.selectedDg || '') as
          | ''
          | 'DG-A'
          | 'DG-B',
        lastRotationDate: log.rotation.lastRotationDate || baseline.rotation.lastRotationDate || '',
        nextDueDate: log.rotation.nextDueDate || baseline.rotation.nextDueDate || '',
        reasonAuthorization:
          log.rotation.reasonAuthorization || baseline.rotation.reasonAuthorization || '',
      };

      const nextServices = log.serviceRecords.map((row) => {
        const src = baseline.serviceRecords.find((r) => r.unit === row.unit);
        if (!src) return row;
        return {
          unit: row.unit,
          lastServiceDateHours: row.lastServiceDateHours || src.lastServiceDateHours || '',
          nextDueDateHours: row.nextDueDateHours || src.nextDueDateHours || '',
          completionJobRef: row.completionJobRef || src.completionJobRef || '',
        };
      });

      setLog((prev) => ({
        ...prev,
        dailyReadings: nextReadings,
        rotation: nextRotation,
        serviceRecords: nextServices,
      }));

      setDirty(true);
      setFeedback({
        type: 'success',
        message:
          filledCount > 0
            ? `Copied ${filledCount} blank reading${filledCount === 1 ? '' : 's'} from ${baseline.sourceShift} shift (${baseline.sourceDate}). Review and update live values.`
            : `Baseline matched from ${baseline.sourceShift} shift (${baseline.sourceDate}); existing fields were kept untouched.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Could not reach server to load previous shift baseline.',
      });
    } finally {
      setCopyingBaseline(false);
    }
  }

  async function handleRecordVerification() {
    const cleanName = verifierName.trim();
    if (!cleanName) {
      setFeedback({
        type: 'error',
        message: 'Enter the Electrical Head / supervisor name before recording verification.',
      });
      return;
    }

    setVerifyBtnStatus('loading');
    setFeedback(null);
    try {
      // Ensure log exists on server before verifying
      if (!existsOnServer || dirty) {
        const saved = await saveLog({
          ...log,
          date: selectedDate,
          shift: selectedShift,
          status: log.status,
        });
        setLog(saved.log);
        setExistsOnServer(true);
        setDirty(false);
        clearOfflineDraft(selectedDate, selectedShift);
      }

      const res = await verifyLog(selectedDate, selectedShift, cleanName, verifierSignature);
      setLog(res.log);
      setShiftSummaries((prev) => [
        ...prev.filter((s) => s.id !== res.summary.id),
        res.summary,
      ]);
      refreshPendingCount();
      setVerifyBtnStatus('success');
      setTimeout(() => setVerifyBtnStatus('idle'), 1600);
      setFeedback({
        type: 'success',
        message: `Verification recorded by ${res.log.verifiedBy}.`,
      });
    } catch (err) {
      setVerifyBtnStatus('idle');
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Could not record verification while offline.',
      });
    }
  }

  async function handleSave(targetStatus: 'draft' | 'submitted') {
    setSaving(true);
    if (targetStatus === 'submitted') setSubmitBtnStatus('loading');
    else setDraftBtnStatus('loading');
    setFeedback(null);
    const payload: InspectionLog = {
      ...log,
      date: selectedDate,
      shift: selectedShift,
      status: targetStatus,
    };
    try {
      const res = await saveLog(payload);
      setIsOnline(true);
      setLog(res.log);
      setExistsOnServer(true);
      setDirty(false);
      clearOfflineDraft(selectedDate, selectedShift);
      setShiftSummaries((prev) => {
        const others = prev.filter((s) => s.id !== res.summary.id);
        return [...others, res.summary];
      });

      // Automatically upload any locally queued photos for this shift now that the log exists
      const attResult = await flushAttachmentsForShift(selectedDate, selectedShift);
      if (attResult.uploadedCount > 0) {
        const serverAtts = await fetchAttachments(selectedDate, selectedShift).catch(
          () => [] as PhotoAttachment[]
        );
        const stillQueued = listQueuedAttachments(selectedDate, selectedShift).map(
          queuedAttachmentToDisplay
        );
        setAttachments([...serverAtts, ...stillQueued]);
      }
      refreshPendingCount();

      if (targetStatus === 'submitted') {
        setSubmitBtnStatus('success');
        setTimeout(() => setSubmitBtnStatus('idle'), 1600);
      } else {
        setDraftBtnStatus('success');
        setTimeout(() => setDraftBtnStatus('idle'), 1400);
      }
      const photoSuffix =
        attResult.uploadedCount > 0
          ? ` Uploaded ${attResult.uploadedCount} photo${attResult.uploadedCount === 1 ? '' : 's'}.`
          : '';
      setFeedback({
        type: 'success',
        message:
          (targetStatus === 'submitted'
            ? `${selectedShift} shift log submitted for ${selectedDate}.`
            : `Draft saved for ${selectedShift} shift (${selectedDate}).`) + photoSuffix,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setDraftBtnStatus('idle');
        setSubmitBtnStatus('idle');
        setFeedback({
          type: 'error',
          message: err.message,
        });
      } else {
        // Network failure: save offline queue copy on this device
        setIsOnline(false);
        saveOfflineDraft(payload, true);
        setLog(payload);
        setDirty(false);
        refreshPendingCount();
        if (targetStatus === 'submitted') {
          setSubmitBtnStatus('success');
          setTimeout(() => setSubmitBtnStatus('idle'), 1600);
        } else {
          setDraftBtnStatus('success');
          setTimeout(() => setDraftBtnStatus('idle'), 1400);
        }
        setFeedback({
          type: 'warning',
          message: 'Saved offline on this device — will sync automatically when connected.',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const csv = buildLogCsv(log);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `main-dc-log-${log.date}-${log.shift.toLowerCase()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function getShiftSummary(shift: ShiftType): LogSummary | undefined {
    return shiftSummaries.find((s) => s.shift === shift);
  }

  const visibleSections =
    filterMode === 'step'
      ? CHECKLIST_SECTIONS.filter((sec) => currentStep.sectionIds.includes(sec.id))
      : CHECKLIST_SECTIONS.map((section) => {
          const filteredItems = section.items.filter((item) => {
            const st = log.items[item.id]?.status ?? '';
            return filterMode === 'not_ok' ? st === 'not_ok' : st === '';
          });
          return { ...section, items: filteredItems };
        }).filter((section) => section.items.length > 0);

  const isLastStep = currentStepIndex === DAILY_LOG_STEPS.length - 1;

  return (
    <>
    <ElasticPullRefresh onRefresh={loadCurrentShift}>
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-mono text-neutral-500">
            {DOCUMENT_META.eyebrow} · {DOCUMENT_META.revision}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-900 tracking-tight">
            Daily Inspection Log
          </h1>
          <div className="text-xs text-neutral-500">
            {existsOnServer
              ? `${log.status === 'submitted' ? 'Submitted' : 'Draft'} · Updated ${new Date(log.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : 'New shift record'}
            {dirty && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="text-amber-700 font-semibold">Unsaved</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPrintReport(log)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave('draft')}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-50 text-xs font-semibold text-neutral-800 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>
        </div>
      </div>

      {(!isOnline || pendingSyncCount > 0) && (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
        >
          <div className="inline-flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span className="font-medium">
              {!isOnline
                ? pendingSyncCount > 0
                  ? `Offline · ${pendingSyncCount} pending ${pendingSyncCount === 1 ? 'item' : 'items'} saved on this device`
                  : 'Offline · edits are auto-saved on this device'
                : `${pendingSyncCount} local ${pendingSyncCount === 1 ? 'draft' : 'drafts'} waiting to sync`}
            </span>
          </div>
          {pendingSyncCount > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void syncPendingQueue()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Date, Shift Switcher & Progress Bar */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3.5 sm:p-4 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <label htmlFor="log-date-picker" className="text-xs font-semibold text-neutral-700 whitespace-nowrap">
              Date
            </label>
            <input
              id="log-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onChangeDate(e.target.value);
              }}
              className="h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-xs font-mono text-neutral-900 tabular-nums"
            />
          </div>

          <GlidingTabs
            ariaLabel="Select shift"
            value={selectedShift}
            onChange={onChangeShift}
            options={SHIFT_OPTIONS.map((shift) => {
              const sum = getShiftSummary(shift.value);
              return {
                value: shift.value,
                label: shift.label,
                sublabel: sum
                  ? sum.status === 'submitted'
                    ? `Done · ${sum.okCount}`
                    : `${sum.checkedCount}/${sum.totalItems}`
                  : shift.window.split(' ')[0],
              };
            })}
          />
        </div>

        {/* Live Progress Meter */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-neutral-900">
                {stats.checkedCount}/{stats.totalItems} checked ({stats.completionPct}%)
              </span>
              <span className="text-emerald-700 font-medium">{stats.okCount} OK</span>
              {stats.notOkCount > 0 && (
                <span className="text-red-700 font-semibold">{stats.notOkCount} Not OK</span>
              )}
            </div>
            <span className="hidden sm:inline text-neutral-500">
              Readings {stats.filledReadingsCount}/{stats.totalReadingsCount}
            </span>
          </div>
          <div className="h-2 w-full bg-neutral-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand transition-all duration-300"
              style={{ width: `${stats.completionPct}%` }}
            />
          </div>
        </div>

        {/* Collapsible Shift Details & High-Risk Safety Notice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-neutral-100">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium text-neutral-800 cursor-pointer"
          >
            <span className="truncate">
              Shift details · {log.site || 'Main Data Center'}
              {log.handoverTo ? ` → ${log.handoverTo}` : ''}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            aria-expanded={safetyOpen}
            onClick={() => setSafetyOpen((prev) => !prev)}
            className="flex items-center justify-between px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100/70 text-xs font-semibold text-amber-950 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
              <span>High-risk electrical switching notice</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-amber-700 shrink-0 transition-transform ${safetyOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {detailsOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            <div className="space-y-1">
              <label htmlFor="meta-site" className="block text-xs font-medium text-neutral-700">
                DC / Site
              </label>
              <input
                id="meta-site"
                type="text"
                value={log.site}
                onChange={(e) => {
                  setLog((prev) => ({ ...prev, site: e.target.value }));
                  setDirty(true);
                }}
                placeholder="Main Data Center"
                className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs text-neutral-900"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="meta-staff" className="block text-xs font-medium text-neutral-700">
                Staff name
              </label>
              <input
                id="meta-staff"
                type="text"
                value={log.staffName}
                onChange={(e) => {
                  setLog((prev) => ({
                    ...prev,
                    staffName: e.target.value,
                    correctiveActions: {
                      ...prev.correctiveActions,
                      inspectedBy: e.target.value,
                    },
                  }));
                  setDirty(true);
                }}
                className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs text-neutral-900"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="meta-time" className="block text-xs font-medium text-neutral-700">
                Inspection time
              </label>
              <input
                id="meta-time"
                type="time"
                value={log.inspectionTime}
                onChange={(e) => {
                  setLog((prev) => ({ ...prev, inspectionTime: e.target.value }));
                  setDirty(true);
                }}
                className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs font-mono text-neutral-900 tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="meta-handover" className="block text-xs font-medium text-neutral-700">
                Handover to
              </label>
              <input
                id="meta-handover"
                type="text"
                value={log.handoverTo}
                onChange={(e) => {
                  setLog((prev) => ({ ...prev, handoverTo: e.target.value }));
                  setDirty(true);
                }}
                placeholder="Incoming shift staff"
                className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs text-neutral-900"
              />
            </div>
          </div>
        )}

        {safetyOpen && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-xs text-amber-950 leading-relaxed">
            {DOCUMENT_META.dangerBanner}
          </div>
        )}
      </div>

      {/* Paginated Step Navigator + Quick Filters */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-neutral-700 tabular-nums">
            {filterMode === 'step'
              ? `Step ${currentStep.stepNumber} of ${DAILY_LOG_STEPS.length}: ${currentStep.title}`
              : filterMode === 'not_ok'
                ? `Showing ${stats.notOkCount} Not OK items`
                : `Showing ${stats.pendingCount} pending items`}
          </div>
          <GlidingTabs
            ariaLabel="Filter checklist view"
            size="sm"
            value={filterMode}
            onChange={setFilterMode}
            containerClassName="bg-neutral-100 rounded-lg p-0.5"
            activeTextClassName={filterMode === 'not_ok' ? 'text-red-700' : 'text-neutral-900'}
            options={[
              { value: 'step', label: 'Steps' },
              { value: 'pending', label: `Left (${stats.pendingCount})` },
              { value: 'not_ok', label: `Issues (${stats.notOkCount})` },
            ]}
          />
        </div>

        {/* Scrollable Step Tabs */}
        <div
          data-no-pull
          className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-9"
          role="tablist"
          aria-label="Inspection steps"
        >
          {DAILY_LOG_STEPS.map((step, idx) => {
            const active = filterMode === 'step' && idx === currentStepIndex;
            const prog = stepProgress[idx];
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goToStep(idx)}
                className={`px-3 py-2 rounded-lg border text-left transition-all duration-200 shrink-0 min-w-[92px] lg:min-w-0 cursor-pointer active:scale-[0.97] ${
                  active
                    ? 'bg-brand border-brand text-white shadow-xs'
                    : prog.done
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100/70'
                      : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                  <span>{step.stepNumber}/{DAILY_LOG_STEPS.length}</span>
                  {prog.done && !active && (
                    <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-700" strokeWidth={2.8} />
                  )}
                  {!active && prog.notOk > 0 && step.kind === 'checklist' && (
                    <span className="text-red-700 font-bold">{prog.notOk}!</span>
                  )}
                </div>
                <div className="text-[11px] font-semibold truncate mt-0.5">{step.shortLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Content */}
      {loading ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-3">
          <div className="h-5 w-44 bg-neutral-200 rounded animate-pulse" />
          <div className="h-12 w-full bg-neutral-100 rounded-lg animate-pulse" />
          <div className="h-12 w-full bg-neutral-100 rounded-lg animate-pulse" />
          <div className="h-12 w-full bg-neutral-100 rounded-lg animate-pulse" />
        </div>
      ) : filterMode !== 'step' ? (
        <div className="space-y-4">
          {visibleSections.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-800">
                {filterMode === 'not_ok'
                  ? 'No items marked Not OK in this shift.'
                  : 'All 78 inspection points are checked!'}
              </p>
              <button
                type="button"
                onClick={() => setFilterMode('step')}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                Return to step view
              </button>
            </div>
          ) : (
            visibleSections.map((section) => (
              <ChecklistSectionCard
                key={section.id}
                section={section}
                entries={log.items}
                onChangeEntry={updateEntry}
                onMarkRemainingOk={markSectionRemainingOk}
                attachmentsByItem={attachmentsByItem}
                onAddPhoto={(itemId, dataUrl) => handleAddPhoto('item', itemId, dataUrl)}
                onRemovePhoto={handleRemovePhoto}
              />
            ))
          )}
        </div>
      ) : currentStep.kind === 'checklist' ? (
        <div className="space-y-4">
          {visibleSections.map((section) => (
            <div key={section.id} className="space-y-4">
              <ChecklistSectionCard
                section={section}
                entries={log.items}
                onChangeEntry={updateEntry}
                onMarkRemainingOk={markSectionRemainingOk}
                attachmentsByItem={attachmentsByItem}
                onAddPhoto={(itemId, dataUrl) => handleAddPhoto('item', itemId, dataUrl)}
                onRemovePhoto={handleRemovePhoto}
              />

              {/* Section 2B Rotation Tracking Table */}
              {section.id === 'sec-2b' && (
                <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-neutral-900">
                      Generator Rotation Record (15-day cycle)
                    </h4>
                    {rotationDays !== null && (
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          rotationDays < 0
                            ? 'text-red-700'
                            : rotationDays <= 3
                              ? 'text-amber-700'
                              : 'text-neutral-600'
                        }`}
                      >
                        {rotationDays < 0
                          ? `Overdue by ${Math.abs(rotationDays)}d`
                          : rotationDays === 0
                            ? 'Due today'
                            : `Due in ${rotationDays}d`}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="rot-dg" className="block text-xs font-medium text-neutral-700">
                        Selected DG
                      </label>
                      <select
                        id="rot-dg"
                        value={log.rotation.selectedDg}
                        onChange={(e) => {
                          setLog((prev) => ({
                            ...prev,
                            rotation: {
                              ...prev.rotation,
                              selectedDg: e.target.value as '' | 'DG-A' | 'DG-B',
                            },
                          }));
                          setDirty(true);
                        }}
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-base lg:text-sm text-neutral-900"
                      >
                        <option value="">Select unit</option>
                        <option value="DG-A">DG-A</option>
                        <option value="DG-B">DG-B</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="rot-last" className="block text-xs font-medium text-neutral-700">
                        Last rotation date
                      </label>
                      <input
                        id="rot-last"
                        type="date"
                        value={log.rotation.lastRotationDate}
                        onChange={(e) => {
                          setLog((prev) => ({
                            ...prev,
                            rotation: { ...prev.rotation, lastRotationDate: e.target.value },
                          }));
                          setDirty(true);
                        }}
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm font-mono text-neutral-900 tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="rot-next" className="block text-xs font-medium text-neutral-700">
                        Next due date
                      </label>
                      <input
                        id="rot-next"
                        type="date"
                        value={log.rotation.nextDueDate}
                        onChange={(e) => {
                          setLog((prev) => ({
                            ...prev,
                            rotation: { ...prev.rotation, nextDueDate: e.target.value },
                          }));
                          setDirty(true);
                        }}
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm font-mono text-neutral-900 tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="rot-auth" className="block text-xs font-medium text-neutral-700">
                        Reason / authorization
                      </label>
                      <input
                        id="rot-auth"
                        type="text"
                        value={log.rotation.reasonAuthorization}
                        onChange={(e) => {
                          setLog((prev) => ({
                            ...prev,
                            rotation: { ...prev.rotation, reasonAuthorization: e.target.value },
                          }));
                          setDirty(true);
                        }}
                        placeholder="Ref / approval"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm text-neutral-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 2C Service Table */}
              {section.id === 'sec-2c' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 bg-neutral-50 border-b border-neutral-200 text-sm font-semibold text-neutral-900">
                    Generator Servicing Summary
                  </div>
                  <div className="divide-y divide-neutral-200">
                    {log.serviceRecords.map((row, idx) => (
                      <div key={row.unit} className="p-4 sm:px-5 grid grid-cols-1 lg:grid-cols-[80px_1fr_1fr_1fr] gap-3 items-center">
                        <div className="font-mono text-sm font-semibold text-neutral-900">{row.unit}</div>
                        <input
                          type="text"
                          aria-label={`${row.unit} last service date or hours`}
                          value={row.lastServiceDateHours}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLog((prev) => ({
                              ...prev,
                              serviceRecords: prev.serviceRecords.map((r, i) =>
                                i === idx ? { ...r, lastServiceDateHours: val } : r
                              ),
                            }));
                            setDirty(true);
                          }}
                          placeholder="Last service date / hrs"
                          className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs font-mono"
                        />
                        <input
                          type="text"
                          aria-label={`${row.unit} next due date or hours`}
                          value={row.nextDueDateHours}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLog((prev) => ({
                              ...prev,
                              serviceRecords: prev.serviceRecords.map((r, i) =>
                                i === idx ? { ...r, nextDueDateHours: val } : r
                              ),
                            }));
                            setDirty(true);
                          }}
                          placeholder="Next due date / hrs"
                          className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs font-mono"
                        />
                        <input
                          type="text"
                          aria-label={`${row.unit} completion or job reference`}
                          value={row.completionJobRef}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLog((prev) => ({
                              ...prev,
                              serviceRecords: prev.serviceRecords.map((r, i) =>
                                i === idx ? { ...r, completionJobRef: val } : r
                              ),
                            }));
                            setDirty(true);
                          }}
                          placeholder="Job ref / status"
                          className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : currentStep.kind === 'readings' ? (
        <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-neutral-900">
                8. Daily readings – Main Data Center
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                {stats.filledReadingsCount} / {stats.totalReadingsCount} parameters recorded
              </p>
            </div>
            <button
              type="button"
              disabled={copyingBaseline || !isOnline}
              onClick={() => void handleCopyPreviousShift()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-50 text-xs font-semibold text-neutral-800 whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{copyingBaseline ? 'Copying...' : 'Copy Previous Shift'}</span>
            </button>
          </div>
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {DAILY_READINGS_FIELDS.map((field) => (
              <div key={field.id} className="space-y-1">
                <label htmlFor={`dr-${field.id}`} className="block text-xs font-medium text-neutral-700">
                  {field.label}
                </label>
                <input
                  id={`dr-${field.id}`}
                  type="text"
                  value={log.dailyReadings[field.id] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLog((prev) => ({
                      ...prev,
                      dailyReadings: { ...prev.dailyReadings, [field.id]: val },
                    }));
                    setDirty(true);
                  }}
                  placeholder={field.placeholder}
                  className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs font-mono text-neutral-900 placeholder:text-neutral-400 placeholder:font-sans tabular-nums focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                />
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Corrective Actions & Sign-off */}
          <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-neutral-200">
              <h3 className="text-base font-semibold text-neutral-900">
                Corrective actions & sign-off
              </h3>
            </div>
            <div className="p-4 sm:p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="ca-incidents" className="block text-xs font-semibold text-neutral-700">
                  Incidents / alarms / abnormal observations
                </label>
                <textarea
                  id="ca-incidents"
                  rows={2}
                  value={log.correctiveActions.incidentsAlarms}
                  onChange={(e) => {
                    setLog((prev) => ({
                      ...prev,
                      correctiveActions: { ...prev.correctiveActions, incidentsAlarms: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="Record any alarms, abnormal sounds, temperatures, leaks, or faults observed."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ca-action" className="block text-xs font-semibold text-neutral-700">
                  Action taken / Electrical Head or Operation Head informed
                </label>
                <textarea
                  id="ca-action"
                  rows={2}
                  value={log.correctiveActions.actionTakenInformed}
                  onChange={(e) => {
                    setLog((prev) => ({
                      ...prev,
                      correctiveActions: { ...prev.correctiveActions, actionTakenInformed: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="Document Level 1 checks, notification times, and who was informed."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ca-pending" className="block text-xs font-semibold text-neutral-700">
                  Pending maintenance / responsible person / target date
                </label>
                <textarea
                  id="ca-pending"
                  rows={2}
                  value={log.correctiveActions.pendingMaintenance}
                  onChange={(e) => {
                    setLog((prev) => ({
                      ...prev,
                      correctiveActions: { ...prev.correctiveActions, pendingMaintenance: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="Open work orders, owner, and target completion date."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ca-ac" className="block text-xs font-semibold text-neutral-700">
                  AC unit IDs, filter replacements and water system actions
                </label>
                <textarea
                  id="ca-ac"
                  rows={2}
                  value={log.correctiveActions.acFilterWaterActions}
                  onChange={(e) => {
                    setLog((prev) => ({
                      ...prev,
                      correctiveActions: { ...prev.correctiveActions, acFilterWaterActions: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="AC unit IDs serviced, air/water filters replaced, tank notes."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-200">
                <div className="space-y-1">
                  <label htmlFor="ca-inspected-by" className="block text-xs font-medium text-neutral-700">
                    Inspected by
                  </label>
                  <input
                    id="ca-inspected-by"
                    type="text"
                    value={log.correctiveActions.inspectedBy}
                    onChange={(e) => {
                      setLog((prev) => ({
                        ...prev,
                        correctiveActions: { ...prev.correctiveActions, inspectedBy: e.target.value },
                      }));
                      setDirty(true);
                    }}
                    className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ca-signature" className="block text-xs font-medium text-neutral-700">
                    Signature / initials
                  </label>
                  <input
                    id="ca-signature"
                    type="text"
                    value={log.correctiveActions.signature}
                    onChange={(e) => {
                      setLog((prev) => ({
                        ...prev,
                        correctiveActions: { ...prev.correctiveActions, signature: e.target.value },
                      }));
                      setDirty(true);
                    }}
                    placeholder="Type full name or initials"
                    className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm"
                  />
                </div>
              </div>

              <div className="pt-1">
                <SignaturePad
                  label="Drawn staff signature (mobile / mouse)"
                  value={log.correctiveActions.signatureData || ''}
                  onChange={(dataUrl) => {
                    setLog((prev) => ({
                      ...prev,
                      correctiveActions: { ...prev.correctiveActions, signatureData: dataUrl },
                    }));
                    setDirty(true);
                  }}
                />
              </div>
            </div>
          </section>

          {/* Supervisor / Electrical Head Verification */}
          <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">
                    Electrical Head verification
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Optional in-app sign-off after reviewing shift readings and escalations.
                  </p>
                </div>
              </div>
              {log.verifiedBy && log.verifiedAt && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-700" strokeWidth={2.8} />
                  <span>
                    Verified · {new Date(log.verifiedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="space-y-1 max-w-md">
                <label htmlFor="verifier-name" className="block text-xs font-medium text-neutral-700">
                  Verified by (Electrical Head / supervisor)
                </label>
                <input
                  id="verifier-name"
                  type="text"
                  value={verifierName}
                  onChange={(e) => setVerifierName(e.target.value)}
                  placeholder="Enter verifier full name"
                  className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-sm"
                />
              </div>

              <SignaturePad
                label="Electrical Head signature"
                value={verifierSignature}
                onChange={setVerifierSignature}
              />

              <div className="flex flex-wrap items-center gap-3">
                <ProgressButton
                  type="button"
                  variant="secondary"
                  status={verifyBtnStatus}
                  disabled={!isOnline || saving || loading}
                  onClick={() => void handleRecordVerification()}
                  idleIcon={<ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  idleLabel={log.verifiedBy ? 'Update Verification' : 'Record Verification'}
                  loadingLabel="Recording..."
                  successLabel="Verified"
                  className="h-10 sm:h-9 px-4"
                />
                {!isOnline && (
                  <span className="text-xs text-amber-800">
                    Verification requires an active connection to the server.
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Section 11 Escalations */}
          <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-neutral-900">
                  11. Escalation records ({log.escalations.length})
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Log any abnormal findings requiring tracking or escalation.
                </p>
              </div>
              <button
                type="button"
                onClick={addEscalation}
                className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Escalation</span>
              </button>
            </div>

            {log.escalations.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                No escalations logged for this shift.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {log.escalations.map((esc, idx) => (
                  <div key={esc.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-neutral-900">
                        Escalation #{idx + 1}
                      </h4>
                      <HoldToDeleteButton
                        ariaLabel={`Remove escalation record ${idx + 1}`}
                        label="Hold to Remove"
                        holdingLabel="Hold to Remove"
                        onConfirm={() => removeEscalation(esc.id)}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="text"
                        aria-label="Date, time, and staff name"
                        value={esc.dateTimeStaff}
                        onChange={(e) => updateEscalation(esc.id, { dateTimeStaff: e.target.value })}
                        placeholder="Date / time / staff name"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs font-mono"
                      />
                      <input
                        type="text"
                        aria-label="Equipment ID or fault code"
                        value={esc.equipmentFaultCode}
                        onChange={(e) => updateEscalation(esc.id, { equipmentFaultCode: e.target.value })}
                        placeholder="Equipment ID / fault / alarm code"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                      />
                      <textarea
                        rows={2}
                        aria-label="Initial readings and affected services"
                        value={esc.initialReadingsAffected}
                        onChange={(e) => updateEscalation(esc.id, { initialReadingsAffected: e.target.value })}
                        placeholder="Initial readings & affected services"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base lg:text-xs resize-y"
                      />
                      <textarea
                        rows={2}
                        aria-label="First-level checks and action performed"
                        value={esc.firstLevelAction}
                        onChange={(e) => updateEscalation(esc.id, { firstLevelAction: e.target.value })}
                        placeholder="First-level checks & action performed"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-base lg:text-xs resize-y"
                      />
                      <input
                        type="text"
                        aria-label="Switching authorization"
                        value={esc.switchingAuthorization}
                        onChange={(e) => updateEscalation(esc.id, { switchingAuthorization: e.target.value })}
                        placeholder="Switching authorization & SOP (if applicable)"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                      />
                      <select
                        aria-label="Escalation result"
                        value={esc.result}
                        onChange={(e) =>
                          updateEscalation(esc.id, { result: e.target.value as EscalationRecord['result'] })
                        }
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-base lg:text-xs text-neutral-900"
                      >
                        <option value="">Select result</option>
                        <option value="resolved">Resolved</option>
                        <option value="unresolved">Unresolved</option>
                        <option value="unsafe_to_attempt">Unsafe to attempt</option>
                      </select>
                      <input
                        type="text"
                        aria-label="Readings after action"
                        value={esc.readingsAfterAction}
                        onChange={(e) => updateEscalation(esc.id, { readingsAfterAction: e.target.value })}
                        placeholder="Readings after action / verification"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs font-mono"
                      />
                      <input
                        type="text"
                        aria-label="Who was notified"
                        value={esc.notifiedDetails}
                        onChange={(e) => updateEscalation(esc.id, { notifiedDetails: e.target.value })}
                        placeholder="Electrical / Op Head notified (time / name)"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Ticket and pending owner"
                        value={esc.ticketPendingOwnerTarget}
                        onChange={(e) => updateEscalation(esc.id, { ticketPendingOwnerTarget: e.target.value })}
                        placeholder="Ticket / owner / target date"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Staff signature and supervisor verification"
                        value={esc.staffSignatureSupervisor}
                        onChange={(e) => updateEscalation(esc.id, { staffSignatureSupervisor: e.target.value })}
                        placeholder="Staff signature / supervisor verification"
                        className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 text-base lg:text-xs"
                      />
                    </div>
                    <div className="pt-2 border-t border-neutral-100">
                      <PhotoAttachmentStrip
                        label="Attach escalation photo"
                        attachments={attachmentsByEscalation[esc.id] ?? []}
                        onAddPhoto={(dataUrl) => handleAddPhoto('escalation', esc.id, dataUrl)}
                        onRemovePhoto={handleRemovePhoto}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      </div>
    </ElasticPullRefresh>

      {/* Sticky Bottom Step Pagination Bar (sits cleanly above mobile bottom tabs!) */}
      <div className="fixed bottom-16 lg:bottom-0 inset-x-0 lg:left-60 z-20 bg-white/95 backdrop-blur border-t border-neutral-200 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] px-4 py-2.5 lg:px-8 print:hidden">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={filterMode === 'step' && currentStepIndex === 0}
            onClick={() => {
              if (filterMode !== 'step') {
                setFilterMode('step');
              } else {
                goToStep(currentStepIndex - 1);
              }
            }}
            className="inline-flex items-center justify-center gap-1 h-11 sm:h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-neutral-800 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <ProgressButton
            type="button"
            variant="secondary"
            status={draftBtnStatus}
            disabled={saving || loading}
            onClick={() => void handleSave('draft')}
            aria-label="Save draft"
            idleIcon={<Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            idleLabel={<span className="tabular-nums">Save · {currentStepIndex + 1}/{DAILY_LOG_STEPS.length}</span>}
            loadingLabel="Saving..."
            successLabel="Saved"
            className="h-11 sm:h-9 px-3"
          />

          {isLastStep && filterMode === 'step' ? (
            <ProgressButton
              type="button"
              variant="brand"
              status={submitBtnStatus}
              disabled={saving || loading}
              onClick={() => void handleSave('submitted')}
              idleIcon={<Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              idleLabel="Submit Log"
              loadingLabel="Submitting..."
              successLabel="Submitted"
              className="h-11 sm:h-9 px-4 shrink-0"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                if (filterMode !== 'step') {
                  goToStep(currentStepIndex);
                } else {
                  goToStep(currentStepIndex + 1);
                }
              }}
              className="inline-flex items-center justify-center gap-1 h-11 sm:h-9 px-4 rounded-lg bg-brand hover:bg-brand-hover text-xs font-semibold text-white whitespace-nowrap cursor-pointer shrink-0 active:scale-[0.98] transition-transform"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
