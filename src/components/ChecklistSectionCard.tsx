import { X, AlertTriangle, CheckCheck } from 'lucide-react';
import type { ChecklistEntry, ChecklistSectionDef, CheckStatus, PhotoAttachment } from '../types';
import { LiquidCheckmark } from './motion/LiquidCheckmark';
import { PhotoAttachmentStrip } from './PhotoAttachmentStrip';

interface ChecklistSectionCardProps {
  section: ChecklistSectionDef;
  entries: Record<string, ChecklistEntry>;
  onChangeEntry: (itemId: string, patch: Partial<ChecklistEntry>) => void;
  onMarkRemainingOk: (sectionId: string) => void;
  attachmentsByItem?: Record<string, PhotoAttachment[]>;
  onAddPhoto?: (itemId: string, dataUrl: string) => Promise<void>;
  onRemovePhoto?: (attachment: PhotoAttachment) => Promise<void>;
  readOnly?: boolean;
}

export function ChecklistSectionCard({
  section,
  entries,
  onChangeEntry,
  onMarkRemainingOk,
  attachmentsByItem = {},
  onAddPhoto,
  onRemovePhoto,
  readOnly = false,
}: ChecklistSectionCardProps) {
  const checkedCount = section.items.filter((i) => {
    const s = entries[i.id]?.status;
    return s === 'ok' || s === 'not_ok';
  }).length;
  const notOkCount = section.items.filter((i) => entries[i.id]?.status === 'not_ok').length;
  const hasUnchecked = checkedCount < section.items.length;

  return (
    <section
      id={section.id}
      className="bg-white border border-neutral-200 rounded-xl overflow-hidden scroll-mt-24 print-avoid-break"
    >
      {section.groupTitle && (
        <div className="px-4 sm:px-5 py-2 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
          {section.groupTitle}
        </div>
      )}

      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-base font-semibold text-neutral-900 leading-snug">
            {section.number}. {section.title}
          </h3>
          <div className="text-xs text-neutral-500 tabular-nums">
            {checkedCount} / {section.items.length} checked
            {notOkCount > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="text-red-700 font-semibold">{notOkCount} Not OK</span>
              </>
            )}
          </div>
        </div>

        {!readOnly && hasUnchecked && (
          <button
            type="button"
            onClick={() => onMarkRemainingOk(section.id)}
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer print:hidden"
          >
            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mark all OK</span>
          </button>
        )}
      </div>

      {section.warningNote && (
        <div className="px-4 sm:px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{section.warningNote}</span>
        </div>
      )}

      {section.note && (
        <div className="px-4 sm:px-5 py-3 bg-neutral-50/70 border-b border-neutral-200 text-xs text-neutral-600 leading-relaxed">
          {section.note}
        </div>
      )}

      {/* Desktop Column Headers */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(160px,1fr)_172px_minmax(180px,1.2fr)] gap-4 px-5 py-2.5 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
        <div>Inspection point</div>
        <div>Reading / status</div>
        <div>Condition</div>
        <div>Remarks / action</div>
      </div>

      <div className="divide-y divide-neutral-200">
        {section.items.map((item) => {
          const entry = entries[item.id] ?? { reading: '', status: '', remarks: '' };
          const setStatus = (next: CheckStatus) => {
            if (readOnly) return;
            onChangeEntry(item.id, { status: entry.status === next ? '' : next });
          };
          const isNotOk = entry.status === 'not_ok';

          return (
            <div
              key={item.id}
              className={`px-4 sm:px-5 py-4 lg:py-3.5 grid grid-cols-1 lg:grid-cols-[minmax(0,2.2fr)_minmax(160px,1fr)_172px_minmax(180px,1.2fr)] gap-3 lg:gap-4 items-start transition-colors ${
                isNotOk ? 'bg-red-50/40' : 'hover:bg-neutral-50/60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-neutral-400 tabular-nums shrink-0 w-8 pt-0.5">
                  {item.id}
                </span>
                <p className="text-sm text-neutral-900 lg:text-neutral-800 leading-snug">{item.label}</p>
              </div>

              {/* Condition buttons come right below label on mobile for rapid thumb logging */}
              <div
                className="flex items-center gap-2 lg:order-3"
                role="group"
                aria-label={`Status for ${item.id}`}
              >
                <button
                  type="button"
                  disabled={readOnly}
                  aria-pressed={entry.status === 'ok'}
                  aria-label={`Mark ${item.id} OK`}
                  onClick={() => setStatus('ok')}
                  className={`flex-1 h-11 lg:h-9 px-3 lg:px-2.5 rounded-lg border text-sm lg:text-xs font-semibold inline-flex items-center justify-center gap-1.5 lg:gap-1 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                    entry.status === 'ok'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-neutral-300 text-neutral-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800'
                  }`}
                >
                  <LiquidCheckmark
                    className="w-4 h-4 lg:w-3.5 lg:h-3.5"
                    animate={entry.status === 'ok'}
                    ringColorClass="bg-white/45"
                  />
                  <span>OK</span>
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  aria-pressed={entry.status === 'not_ok'}
                  aria-label={`Mark ${item.id} Not OK`}
                  onClick={() => setStatus('not_ok')}
                  className={`flex-1 h-11 lg:h-9 px-3 lg:px-2.5 rounded-lg border text-sm lg:text-xs font-semibold inline-flex items-center justify-center gap-1.5 lg:gap-1 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                    entry.status === 'not_ok'
                      ? 'bg-red-700 border-red-700 text-white'
                      : 'bg-white border-neutral-300 text-neutral-700 hover:bg-red-50 hover:border-red-300 hover:text-red-800'
                  }`}
                >
                  <X className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" aria-hidden="true" />
                  <span>Not OK</span>
                </button>
              </div>

              <div className="lg:order-2">
                <label htmlFor={`reading-${item.id}`} className="sr-only">
                  Reading or status for {item.id}
                </label>
                <input
                  id={`reading-${item.id}`}
                  type="text"
                  disabled={readOnly}
                  value={entry.reading}
                  onChange={(e) => onChangeEntry(item.id, { reading: e.target.value })}
                  placeholder="Reading / status"
                  className="w-full h-11 lg:h-9 px-3 rounded-lg border border-neutral-300 bg-white disabled:bg-neutral-50 text-base lg:text-xs font-mono text-neutral-900 placeholder:text-neutral-400 placeholder:font-sans focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none tabular-nums"
                />
              </div>

              <div className="lg:order-4">
                <label htmlFor={`remarks-${item.id}`} className="sr-only">
                  Remarks or action for {item.id}
                </label>
                <input
                  id={`remarks-${item.id}`}
                  type="text"
                  disabled={readOnly}
                  value={entry.remarks}
                  onChange={(e) => onChangeEntry(item.id, { remarks: e.target.value })}
                  placeholder={isNotOk ? 'Describe fault / action taken' : 'Remarks / action'}
                  className={`w-full h-11 lg:h-9 px-3 rounded-lg border bg-white disabled:bg-neutral-50 text-base lg:text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none ${
                    isNotOk ? 'border-red-300' : 'border-neutral-300'
                  }`}
                />
              </div>

              {(isNotOk || (attachmentsByItem[item.id]?.length ?? 0) > 0) && onAddPhoto && onRemovePhoto && (
                <div className="lg:col-span-4 lg:order-5 pt-1 print:hidden">
                  <PhotoAttachmentStrip
                    label="Attach evidence photo"
                    attachments={attachmentsByItem[item.id] ?? []}
                    disabled={readOnly}
                    onAddPhoto={(dataUrl) => onAddPhoto(item.id, dataUrl)}
                    onRemovePhoto={onRemovePhoto}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
