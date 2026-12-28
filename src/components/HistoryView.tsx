import { useState, useEffect, useCallback, useMemo } from 'react';
import { Printer, FolderOpen, Search } from 'lucide-react';
import type { InspectionLog, LogSummary, ShiftType } from '../types';
import { fetchLogDetail, fetchLogs, ApiError } from '../utils/api';
import { paginateItems } from '../utils/pagination';
import { PaginationBar } from './PaginationBar';
import { GlidingTabs } from './motion/GlidingTabs';
import { ElasticPullRefresh } from './motion/ElasticPullRefresh';

interface HistoryViewProps {
  onOpenLog: (date: string, shift: ShiftType) => void;
  onPrintLog: (log: InspectionLog) => void;
}

export function HistoryView({ onOpenLog, onPrintLog }: HistoryViewProps) {
  const [logs, setLogs] = useState<LogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'submitted'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchLogs();
      setLogs(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load shift history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function handlePrint(summary: LogSummary) {
    setBusyKey(summary.id);
    setError(null);
    try {
      const detail = await fetchLogDetail(summary.date, summary.shift);
      if (detail) onPrintLog(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open report for printing.');
    } finally {
      setBusyKey(null);
    }
  }

  const filtered = useMemo(() => {
    return logs.filter((item) => {
      if (shiftFilter !== 'all' && item.shift !== shiftFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.date.includes(q) ||
          item.shift.toLowerCase().includes(q) ||
          item.staffName.toLowerCase().includes(q) ||
          item.staffUsername.toLowerCase().includes(q) ||
          item.site.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, shiftFilter, statusFilter, search]);

  const pagination = paginateItems(filtered, page, pageSize);

  const submittedCount = logs.filter((l) => l.status === 'submitted').length;
  const issueLogsCount = logs.filter((l) => l.notOkCount > 0 || l.escalationCount > 0).length;

  return (
    <ElasticPullRefresh onRefresh={loadHistory}>
      <div className="space-y-5 sm:space-y-6">
      <div className="space-y-1">
        <div className="text-xs font-mono text-neutral-500">SHIFT RECORDS · ARCHIVE</div>
        <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">Shift History</h1>
        <p className="text-sm text-neutral-600 tabular-nums">
          {logs.length} total {logs.length === 1 ? 'record' : 'records'} · {submittedCount} submitted · {issueLogsCount} with issues or escalations
        </p>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 lg:max-w-md">
          <Search
            className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search shift logs"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search date, staff, username, or site..."
            className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <GlidingTabs
            ariaLabel="Filter by shift"
            value={shiftFilter}
            onChange={(shift) => {
              setShiftFilter(shift);
              setPage(1);
            }}
            size="sm"
            options={[
              { value: 'all', label: 'All' },
              { value: 'Morning', label: 'Morning' },
              { value: 'Afternoon', label: 'Afternoon' },
              { value: 'Night', label: 'Night' },
            ]}
          />

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'draft' | 'submitted');
              setPage(1);
            }}
            className="h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-sm sm:text-xs font-medium text-neutral-700"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Results Card */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-800">
              {logs.length === 0 ? 'No shift inspection logs recorded yet.' : 'No logs match your filters.'}
            </p>
            <p className="text-xs text-neutral-500">
              {logs.length === 0
                ? 'Open Daily Log to record and submit Morning, Afternoon, or Night inspections.'
                : 'Try clearing the search query or selecting a different shift.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-neutral-200">
              {pagination.pageItems.map((item) => {
                const isBusy = busyKey === item.id;
                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-sm font-semibold text-neutral-900">
                          {item.shift} Shift
                        </div>
                        <div className="text-xs font-mono text-neutral-500 tabular-nums truncate">
                          {item.date} · {item.staffName}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">{item.site}</div>
                      </div>
                      <span
                        className={`text-xs shrink-0 px-2 py-0.5 rounded-md border ${
                          item.status === 'submitted'
                            ? 'font-semibold text-emerald-800 bg-emerald-50 border-emerald-200'
                            : 'font-medium text-amber-800 bg-amber-50 border-amber-200'
                        }`}
                      >
                        {item.status === 'submitted' ? 'Submitted' : 'Draft'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums bg-neutral-50 border border-neutral-200/80 rounded-lg p-2.5">
                      <div>
                        <div className="text-neutral-500 text-[11px]">Checked</div>
                        <div className="font-mono font-semibold text-neutral-900">
                          {item.checkedCount}/{item.totalItems}
                        </div>
                      </div>
                      <div>
                        <div className="text-neutral-500 text-[11px]">Not OK</div>
                        <div
                          className={`font-mono font-semibold ${
                            item.notOkCount > 0 ? 'text-red-700' : 'text-neutral-700'
                          }`}
                        >
                          {item.notOkCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-neutral-500 text-[11px]">Escalations</div>
                        <div
                          className={`font-mono font-semibold ${
                            item.escalationCount > 0 ? 'text-amber-700' : 'text-neutral-700'
                          }`}
                        >
                          {item.escalationCount}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLog(item.date, item.shift)}
                        className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg border border-neutral-300 bg-white active:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4" aria-hidden="true" />
                        <span>Open Log</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePrint(item)}
                        className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Printer className="w-4 h-4" aria-hidden="true" />
                        <span>{isBusy ? 'Loading...' : 'Print'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-left text-xs font-semibold text-neutral-600">
                    <th className="py-3 px-5 whitespace-nowrap">Date</th>
                    <th className="py-3 px-4 whitespace-nowrap">Shift</th>
                    <th className="py-3 px-4 whitespace-nowrap">Staff</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Checked</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Not OK</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Escalations</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {pagination.pageItems.map((item) => {
                    const isBusy = busyKey === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-5 font-mono text-xs text-neutral-900 whitespace-nowrap tabular-nums">
                          {item.date}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-neutral-800 whitespace-nowrap">
                          {item.shift}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-xs font-medium text-neutral-900">{item.staffName}</div>
                          <div className="text-[11px] text-neutral-500">{item.site}</div>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              item.status === 'submitted'
                                ? 'font-semibold text-emerald-700'
                                : 'font-medium text-amber-700'
                            }
                          >
                            {item.status === 'submitted' ? 'Submitted' : 'Draft'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-right text-neutral-700 whitespace-nowrap tabular-nums">
                          {item.checkedCount}/{item.totalItems}
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-mono text-right whitespace-nowrap tabular-nums ${
                            item.notOkCount > 0 ? 'font-semibold text-red-700' : 'text-neutral-500'
                          }`}
                        >
                          {item.notOkCount}
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-mono text-right whitespace-nowrap tabular-nums ${
                            item.escalationCount > 0 ? 'font-semibold text-amber-700' : 'text-neutral-500'
                          }`}
                        >
                          {item.escalationCount}
                        </td>
                        <td className="py-3 px-5 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenLog(item.date, item.shift)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePrint(item)}
                              aria-label={`Print ${item.date} ${item.shift} log`}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-brand hover:bg-brand-hover disabled:opacity-50 text-xs font-medium text-white cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isBusy ? '...' : 'Print'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              currentPage={pagination.safePage}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
              pageSize={pageSize}
              itemLabel={pagination.total === 1 ? 'log' : 'logs'}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </>
        )}
      </div>
    </div>
    </ElasticPullRefresh>
  );
}
