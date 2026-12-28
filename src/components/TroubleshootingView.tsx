import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Search } from 'lucide-react';
import {
  SAFETY_RULES,
  SAFETY_STOP_NOTICE,
  TROUBLESHOOTING_COOLING,
  TROUBLESHOOTING_POWER,
} from '../data/checklistTemplate';
import { GlidingTabs } from './motion/GlidingTabs';

type GuideTab = 'power' | 'cooling' | 'safety';

export function TroubleshootingView() {
  const [activeTab, setActiveTab] = useState<GuideTab>('power');
  const [search, setSearch] = useState('');
  const [openFault, setOpenFault] = useState<string | null>(TROUBLESHOOTING_POWER[0]?.fault ?? null);

  const query = search.trim().toLowerCase();

  const powerRows = useMemo(() => {
    if (!query) return TROUBLESHOOTING_POWER;
    return TROUBLESHOOTING_POWER.filter(
      (r) =>
        r.fault.toLowerCase().includes(query) ||
        r.action.toLowerCase().includes(query) ||
        r.escalate.toLowerCase().includes(query)
    );
  }, [query]);

  const coolingRows = useMemo(() => {
    if (!query) return TROUBLESHOOTING_COOLING;
    return TROUBLESHOOTING_COOLING.filter(
      (r) =>
        r.fault.toLowerCase().includes(query) ||
        r.action.toLowerCase().includes(query) ||
        r.escalate.toLowerCase().includes(query)
    );
  }, [query]);

  const rules = useMemo(() => {
    if (!query) return SAFETY_RULES;
    return SAFETY_RULES.filter((r) => r.toLowerCase().includes(query));
  }, [query]);

  const rows = activeTab === 'power' ? powerRows : coolingRows;
  const notice =
    activeTab === 'power'
      ? 'Immediate hazards: smoke, sparking, burning smell, exposed live parts or major fuel leakage — keep clear, warn others, follow emergency SOP and notify the Electrical Head / Operation Head immediately.'
      : 'Routine actions only within staff training and written authorization. If unsafe, uncertain, unsuccessful or recurring, stop and escalate; do not repeatedly reset equipment.';

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="space-y-1">
        <div className="text-xs font-mono text-neutral-500">SECTIONS 9–10 · LEVEL 1 GUIDE</div>
        <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">
          Troubleshooting & Safety
        </h1>
        <p className="text-sm text-neutral-600">
          Fast field reference for abnormal readings, permitted Level 1 checks, and escalation thresholds.
        </p>
      </div>

      {/* Search + Category Tabs */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search faults, actions, or safety rules"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fault, alarm, UPS, generator, cooling..."
            className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
          />
        </div>

        <GlidingTabs
          ariaLabel="Troubleshooting categories"
          fullWidth
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'power', label: `Power & UPS (${powerRows.length})` },
            { value: 'cooling', label: `Cooling (${coolingRows.length})` },
            { value: 'safety', label: `Safety (${rules.length})` },
          ]}
        />
      </div>

      {/* Tab Content */}
      {activeTab === 'safety' ? (
        <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-neutral-900">Safety rules</h2>
          </div>
          <div className="p-4 sm:p-5 space-y-4">
            {rules.length === 0 ? (
              <p className="text-sm text-neutral-500 text-center py-4">No safety rules match your search.</p>
            ) : (
              <ul className="space-y-3 text-sm text-neutral-700 leading-relaxed list-disc pl-5">
                {rules.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ul>
            )}
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-xs sm:text-sm font-semibold text-amber-950 leading-relaxed">
              {SAFETY_STOP_NOTICE}
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-neutral-200">
            <h2 className="text-base font-semibold text-neutral-900">
              {activeTab === 'power'
                ? '9. Electrical supply, generators & UPS'
                : '10. Cooling, water & earthing'}
            </h2>
          </div>

          {rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              No matching procedures found. Try a different keyword.
            </div>
          ) : (
            <>
              {/* Mobile Accordion Cards */}
              <div className="md:hidden divide-y divide-neutral-200">
                {rows.map((row) => {
                  const expanded = query.length > 0 || openFault === row.fault;
                  return (
                    <div key={row.fault}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenFault(expanded ? null : row.fault)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer active:bg-neutral-50"
                      >
                        <span className="text-sm font-semibold text-neutral-900 leading-snug">
                          {row.fault}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {expanded && (
                        <div className="px-4 pb-4 space-y-3 text-sm">
                          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-3 space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                              Level 1 action
                            </div>
                            <p className="text-neutral-800 leading-relaxed">{row.action}</p>
                          </div>
                          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                              Verify / escalate
                            </div>
                            <p className="text-amber-950 leading-relaxed">{row.escalate}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-left text-xs font-semibold text-neutral-600">
                      <th className="py-3 px-5 w-1/4">Fault / observation</th>
                      <th className="py-3 px-4 w-2/5">Level 1 action by duty staff</th>
                      <th className="py-3 px-5 w-[35%]">Verify / escalate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {rows.map((row) => (
                      <tr key={row.fault} className="align-top hover:bg-neutral-50/60">
                        <td className="py-3.5 px-5 font-semibold text-neutral-900">{row.fault}</td>
                        <td className="py-3.5 px-4 text-neutral-700 leading-relaxed">{row.action}</td>
                        <td className="py-3.5 px-5 text-neutral-700 leading-relaxed">{row.escalate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="px-4 sm:px-5 py-3 bg-neutral-50 border-t border-neutral-200 text-xs text-neutral-600 leading-relaxed">
            {notice}
          </div>
        </section>
      )}
    </div>
  );
}
