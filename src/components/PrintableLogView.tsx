import { Fragment, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Printer, Download } from 'lucide-react';
import type { InspectionLog, PhotoAttachment } from '../types';
import {
  CHECKLIST_SECTIONS,
  DAILY_READINGS_FIELDS,
  DOCUMENT_META,
  SAFETY_RULES,
  SAFETY_STOP_NOTICE,
  TROUBLESHOOTING_COOLING,
  TROUBLESHOOTING_POWER,
} from '../data/checklistTemplate';
import { buildLogCsv } from '../utils/logHelpers';
import { fetchAttachments } from '../utils/api';
import { listQueuedAttachments, queuedAttachmentToDisplay } from '../utils/offlineQueue';

interface PrintableLogViewProps {
  log: InspectionLog;
  onClose: () => void;
}

export function PrintableLogView({ log, onClose }: PrintableLogViewProps) {
  const [attachments, setAttachments] = useState<PhotoAttachment[]>([]);

  useEffect(() => {
    let active = true;
    const queued = listQueuedAttachments(log.date, log.shift).map(queuedAttachmentToDisplay);
    fetchAttachments(log.date, log.shift)
      .then((serverAtts) => {
        if (active) setAttachments([...serverAtts, ...queued]);
      })
      .catch(() => {
        if (active) setAttachments(queued);
      });
    return () => {
      active = false;
    };
  }, [log.date, log.shift]);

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

  function handleDownloadCsv() {
    const csv = buildLogCsv(log);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `main-dc-log-${log.date}-${log.shift.toLowerCase()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-neutral-100 print:bg-white py-6 px-4 print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-[900px] mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-medium text-neutral-800 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to App</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-medium text-neutral-800 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-brand hover:bg-brand-hover text-sm font-semibold text-white cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Formal Controlled Sheet */}
      <article className="max-w-[900px] mx-auto bg-white border border-neutral-300 print:border-0 p-6 sm:p-10 print:p-0 space-y-6 text-neutral-900">
        <header className="space-y-3 border-b border-neutral-900 pb-4">
          <div className="flex items-center justify-between gap-4">
            <img
              src="/assets/times-global-logo.webp"
              alt="Times Global"
              className="h-9 w-auto object-contain"
            />
            <div className="text-right text-[11px] font-mono text-neutral-600 leading-tight">
              <div>{DOCUMENT_META.eyebrow}</div>
              <div>{DOCUMENT_META.revision}</div>
            </div>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-tight">
            {DOCUMENT_META.title}
          </h1>
          <p className="text-xs text-neutral-600">{DOCUMENT_META.subtitle}</p>

          <table className="w-full border-collapse border border-neutral-400 text-xs mt-3">
            <tbody>
              <tr>
                <td className="border border-neutral-400 p-2 w-1/4">
                  <div className="text-[10px] text-neutral-500">Date</div>
                  <div className="font-mono font-semibold">{log.date}</div>
                </td>
                <td className="border border-neutral-400 p-2 w-1/4">
                  <div className="text-[10px] text-neutral-500">Shift</div>
                  <div className="font-semibold">{log.shift}</div>
                </td>
                <td className="border border-neutral-400 p-2 w-1/4">
                  <div className="text-[10px] text-neutral-500">Staff name</div>
                  <div className="font-semibold">{log.staffName}</div>
                </td>
                <td className="border border-neutral-400 p-2 w-1/4">
                  <div className="text-[10px] text-neutral-500">Inspection time</div>
                  <div className="font-mono font-semibold">{log.inspectionTime || '—'}</div>
                </td>
              </tr>
              <tr>
                <td className="border border-neutral-400 p-2" colSpan={2}>
                  <div className="text-[10px] text-neutral-500">DC / Site</div>
                  <div className="font-semibold">{log.site}</div>
                </td>
                <td className="border border-neutral-400 p-2" colSpan={2}>
                  <div className="text-[10px] text-neutral-500">Handover to</div>
                  <div className="font-semibold">{log.handoverTo || '—'}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <p className="text-[11px] leading-relaxed border border-amber-400 bg-amber-50 p-2.5 text-amber-950">
            {DOCUMENT_META.dangerBanner}
          </p>
        </header>

        {/* Sections 1..7 */}
        {CHECKLIST_SECTIONS.map((section) => (
          <section key={section.id} className="space-y-1.5 print-avoid-break">
            {section.groupTitle && (
              <h2 className="text-sm font-semibold text-neutral-900 pt-2">{section.groupTitle}</h2>
            )}
            <h3 className="text-xs font-semibold text-neutral-900">
              {section.number}. {section.title}
            </h3>
            {section.warningNote && (
              <p className="text-[10px] text-amber-900 bg-amber-50 border border-amber-300 px-2 py-1">
                {section.warningNote}
              </p>
            )}
            <table className="w-full border-collapse border border-neutral-400 text-[11px]">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-400 px-2 py-1.5 w-[44%]">Inspection point</th>
                  <th className="border border-neutral-400 px-2 py-1.5 w-[18%]">Reading / status</th>
                  <th className="border border-neutral-400 px-2 py-1.5 w-[7%] text-center">OK</th>
                  <th className="border border-neutral-400 px-2 py-1.5 w-[8%] text-center">Not OK</th>
                  <th className="border border-neutral-400 px-2 py-1.5 w-[23%]">Remarks / action</th>
                </tr>
              </thead>
              <tbody>
                {section.items.map((item) => {
                  const entry = log.items[item.id];
                  const itemPhotos = attachmentsByItem[item.id] ?? [];
                  return (
                    <Fragment key={item.id}>
                      <tr>
                        <td className="border border-neutral-400 px-2 py-1">{item.label}</td>
                        <td className="border border-neutral-400 px-2 py-1 font-mono tabular-nums">
                          {entry?.reading || ''}
                        </td>
                        <td className="border border-neutral-400 px-2 py-1 text-center font-bold">
                          {entry?.status === 'ok' ? '✓' : ''}
                        </td>
                        <td className="border border-neutral-400 px-2 py-1 text-center font-bold text-red-700">
                          {entry?.status === 'not_ok' ? '✗' : ''}
                        </td>
                        <td className="border border-neutral-400 px-2 py-1">{entry?.remarks || ''}</td>
                      </tr>
                      {itemPhotos.length > 0 && (
                        <tr>
                          <td colSpan={5} className="border border-neutral-400 px-2 py-1.5 bg-neutral-50">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-semibold text-neutral-600">
                                Photo evidence ({itemPhotos.length}):
                              </span>
                              {itemPhotos.map((photo) => (
                                <img
                                  key={photo.id}
                                  src={photo.dataUrl}
                                  alt={`Evidence for ${item.id}`}
                                  className="h-14 w-auto max-w-[120px] object-cover border border-neutral-300 rounded-sm"
                                />
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>

            {section.id === 'sec-2b' && (
              <table className="w-full border-collapse border border-neutral-400 text-[11px] mt-1.5">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-400 px-2 py-1">Selected DG</th>
                    <th className="border border-neutral-400 px-2 py-1">Last rotation date</th>
                    <th className="border border-neutral-400 px-2 py-1">Next due date</th>
                    <th className="border border-neutral-400 px-2 py-1">Reason / authorization</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-mono">{log.rotation.selectedDg || '—'}</td>
                    <td className="border border-neutral-400 px-2 py-1 font-mono">{log.rotation.lastRotationDate || '—'}</td>
                    <td className="border border-neutral-400 px-2 py-1 font-mono">{log.rotation.nextDueDate || '—'}</td>
                    <td className="border border-neutral-400 px-2 py-1">{log.rotation.reasonAuthorization || '—'}</td>
                  </tr>
                </tbody>
              </table>
            )}

            {section.id === 'sec-2c' && (
              <table className="w-full border-collapse border border-neutral-400 text-[11px] mt-1.5">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-400 px-2 py-1 w-20">Unit</th>
                    <th className="border border-neutral-400 px-2 py-1">Last service date / hours</th>
                    <th className="border border-neutral-400 px-2 py-1">Next due date / hours</th>
                    <th className="border border-neutral-400 px-2 py-1">Completion / job ref.</th>
                  </tr>
                </thead>
                <tbody>
                  {log.serviceRecords.map((row) => (
                    <tr key={row.unit}>
                      <td className="border border-neutral-400 px-2 py-1 font-mono font-semibold">{row.unit}</td>
                      <td className="border border-neutral-400 px-2 py-1 font-mono">{row.lastServiceDateHours || '—'}</td>
                      <td className="border border-neutral-400 px-2 py-1 font-mono">{row.nextDueDateHours || '—'}</td>
                      <td className="border border-neutral-400 px-2 py-1">{row.completionJobRef || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {section.note && (
              <p className="text-[10px] text-neutral-600 italic">{section.note}</p>
            )}
          </section>
        ))}

        {/* Section 8 Daily Readings */}
        <section className="space-y-1.5 print-avoid-break">
          <h3 className="text-xs font-semibold text-neutral-900">8. Daily readings – Main Data Center</h3>
          <table className="w-full border-collapse border border-neutral-400 text-[11px]">
            <tbody>
              {Array.from({ length: Math.ceil(DAILY_READINGS_FIELDS.length / 2) }).map((_, rowIdx) => {
                const left = DAILY_READINGS_FIELDS[rowIdx * 2];
                const right = DAILY_READINGS_FIELDS[rowIdx * 2 + 1];
                return (
                  <tr key={left.id}>
                    <td className="border border-neutral-400 px-2 py-1 bg-neutral-50 w-1/4 font-medium">{left.label}</td>
                    <td className="border border-neutral-400 px-2 py-1 w-1/4 font-mono tabular-nums">
                      {log.dailyReadings[left.id] || ''}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1 bg-neutral-50 w-1/4 font-medium">
                      {right?.label ?? ''}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1 w-1/4 font-mono tabular-nums">
                      {right ? log.dailyReadings[right.id] || '' : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Corrective Actions */}
        <section className="space-y-2.5 print-avoid-break">
          <h2 className="text-sm font-semibold text-neutral-900">Corrective actions & safety</h2>
          <div className="space-y-2 text-[11px]">
            <div className="border-b border-neutral-400 pb-1.5">
              <div className="font-semibold">Incidents / alarms / abnormal observations</div>
              <div className="min-h-[20px] whitespace-pre-wrap">{log.correctiveActions.incidentsAlarms || '—'}</div>
            </div>
            <div className="border-b border-neutral-400 pb-1.5">
              <div className="font-semibold">Action taken / Electrical Head or Operation Head informed</div>
              <div className="min-h-[20px] whitespace-pre-wrap">{log.correctiveActions.actionTakenInformed || '—'}</div>
            </div>
            <div className="border-b border-neutral-400 pb-1.5">
              <div className="font-semibold">Pending maintenance / responsible person / target date</div>
              <div className="min-h-[20px] whitespace-pre-wrap">{log.correctiveActions.pendingMaintenance || '—'}</div>
            </div>
            <div className="border-b border-neutral-400 pb-1.5">
              <div className="font-semibold">AC unit IDs, filter replacements and water system actions</div>
              <div className="min-h-[20px] whitespace-pre-wrap">{log.correctiveActions.acFilterWaterActions || '—'}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-3 text-[11px] items-end">
            <div className="space-y-1">
              <div className="text-[10px] text-neutral-500">Inspected by</div>
              <div className="font-semibold border-b border-neutral-400 pb-1">
                {log.correctiveActions.inspectedBy || log.staffName || '—'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] text-neutral-500">Staff signature</div>
              <div className="border-b border-neutral-400 pb-1 min-h-[38px] flex items-end gap-2">
                {log.correctiveActions.signatureData ? (
                  <img
                    src={log.correctiveActions.signatureData}
                    alt="Staff drawn signature"
                    className="h-9 max-w-[140px] object-contain"
                  />
                ) : null}
                <span className="font-medium text-[11px]">
                  {log.correctiveActions.signature || (!log.correctiveActions.signatureData ? '______________' : '')}
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] text-neutral-500">Verified by (Electrical Head)</div>
              <div className="border-b border-neutral-400 pb-1 min-h-[38px] flex flex-col justify-end gap-0.5">
                {log.verifierSignatureData ? (
                  <img
                    src={log.verifierSignatureData}
                    alt="Electrical Head drawn signature"
                    className="h-9 max-w-[140px] object-contain"
                  />
                ) : null}
                <span className="font-semibold">
                  {log.verifiedBy || log.correctiveActions.verifiedBy || '______________'}
                </span>
                {log.verifiedAt && (
                  <span className="text-[9px] font-mono text-neutral-500">
                    {new Date(log.verifiedAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Escalation records if any */}
        {log.escalations.length > 0 && (
          <section className="space-y-3 print-page-break">
            <h2 className="text-sm font-semibold text-neutral-900">11. First-level action & escalation record</h2>
            {log.escalations.map((esc, idx) => (
              <table key={esc.id} className="w-full border-collapse border border-neutral-400 text-[11px] print-avoid-break">
                <tbody>
                  <tr className="bg-neutral-100">
                    <th colSpan={2} className="border border-neutral-400 px-2 py-1 text-left">
                      Escalation Record #{idx + 1}
                    </th>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium w-1/3">Date / time / staff name</td>
                    <td className="border border-neutral-400 px-2 py-1 font-mono">{esc.dateTimeStaff}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Equipment ID / fault / alarm code</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.equipmentFaultCode || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Initial readings & affected services</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.initialReadingsAffected || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">First-level checks & action performed</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.firstLevelAction || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Switching authorization & SOP</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.switchingAuthorization || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Readings after action / verification</td>
                    <td className="border border-neutral-400 px-2 py-1 font-mono">{esc.readingsAfterAction || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Result</td>
                    <td className="border border-neutral-400 px-2 py-1 capitalize">{esc.result.replace(/_/g, ' ') || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Electrical / Operation Head notified</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.notifiedDetails || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Ticket / pending action / owner / target date</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.ticketPendingOwnerTarget || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-400 px-2 py-1 font-medium">Staff signature / supervisor verification</td>
                    <td className="border border-neutral-400 px-2 py-1">{esc.staffSignatureSupervisor || '—'}</td>
                  </tr>
                  {(attachmentsByEscalation[esc.id] ?? []).length > 0 && (
                    <tr>
                      <td className="border border-neutral-400 px-2 py-1 font-medium">Photo evidence</td>
                      <td className="border border-neutral-400 px-2 py-1.5">
                        <div className="flex flex-wrap gap-2">
                          {(attachmentsByEscalation[esc.id] ?? []).map((photo) => (
                            <img
                              key={photo.id}
                              src={photo.dataUrl}
                              alt={`Escalation ${idx + 1} photo`}
                              className="h-16 w-auto max-w-[140px] object-cover border border-neutral-300 rounded-sm"
                            />
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ))}
          </section>
        )}

        {/* Safety rules & Troubleshooting Reference Appendix (print only page or visible appendix) */}
        <section className="space-y-3 print-page-break pt-4 border-t border-neutral-300">
          <h2 className="text-xs font-semibold text-neutral-900">Safety rules</h2>
          <ul className="list-disc pl-4 space-y-1 text-[10px] leading-relaxed text-neutral-800">
            {SAFETY_RULES.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
          <p className="text-[10px] font-semibold text-neutral-900">{SAFETY_STOP_NOTICE}</p>

          <h3 className="text-xs font-semibold text-neutral-900 pt-2">
            9. Level 1 troubleshooting – electrical supply, generators & UPS
          </h3>
          <table className="w-full border-collapse border border-neutral-400 text-[10px]">
            <thead>
              <tr className="bg-neutral-100 text-left">
                <th className="border border-neutral-400 px-2 py-1 w-[24%]">Fault / observation</th>
                <th className="border border-neutral-400 px-2 py-1 w-[40%]">Level 1 action by duty staff</th>
                <th className="border border-neutral-400 px-2 py-1 w-[36%]">Verify / escalate</th>
              </tr>
            </thead>
            <tbody>
              {TROUBLESHOOTING_POWER.map((row) => (
                <tr key={row.fault}>
                  <td className="border border-neutral-400 px-2 py-1 font-medium">{row.fault}</td>
                  <td className="border border-neutral-400 px-2 py-1">{row.action}</td>
                  <td className="border border-neutral-400 px-2 py-1">{row.escalate}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="text-xs font-semibold text-neutral-900 pt-2">
            10. Level 1 troubleshooting – cooling, water & earthing
          </h3>
          <table className="w-full border-collapse border border-neutral-400 text-[10px]">
            <thead>
              <tr className="bg-neutral-100 text-left">
                <th className="border border-neutral-400 px-2 py-1 w-[24%]">Fault / observation</th>
                <th className="border border-neutral-400 px-2 py-1 w-[40%]">Level 1 action by duty staff</th>
                <th className="border border-neutral-400 px-2 py-1 w-[36%]">Verify / escalate</th>
              </tr>
            </thead>
            <tbody>
              {TROUBLESHOOTING_COOLING.map((row) => (
                <tr key={row.fault}>
                  <td className="border border-neutral-400 px-2 py-1 font-medium">{row.fault}</td>
                  <td className="border border-neutral-400 px-2 py-1">{row.action}</td>
                  <td className="border border-neutral-400 px-2 py-1">{row.escalate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="text-right text-[10px] text-neutral-500 pt-2 border-t border-neutral-200">
          {DOCUMENT_META.controlRecord}
        </footer>
      </article>
    </div>
  );
}
