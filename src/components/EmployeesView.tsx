import { useState, useEffect, useCallback, useMemo, type FormEvent } from 'react';
import { UserPlus, Eye, EyeOff, Search, X, RefreshCw, Copy } from 'lucide-react';
import type { EmployeeSummary } from '../types';
import { createEmployee, deleteEmployee, fetchEmployees, ApiError } from '../utils/api';
import { generateTempPassword, paginateItems } from '../utils/pagination';
import { PaginationBar } from './PaginationBar';
import { HoldToDeleteButton } from './motion/HoldToDeleteButton';
import { ProgressButton, type ProgressButtonStatus } from './motion/ProgressButton';
import { LiquidCheckmark } from './motion/LiquidCheckmark';
import { ElasticPullRefresh } from './motion/ElasticPullRefresh';

export function EmployeesView() {
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<ProgressButtonStatus>('idle');
  const [copiedUser, setCopiedUser] = useState<string | null>(null);

  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchEmployees();
      setEmployees(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load user accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (emp) =>
        emp.fullName.toLowerCase().includes(q) ||
        emp.username.toLowerCase().includes(q) ||
        emp.createdBy.toLowerCase().includes(q)
    );
  }, [employees, search]);

  const pagination = paginateItems(filtered, page, pageSize);

  function openAddModal() {
    setFormError(null);
    setFullName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setModalOpen(true);
  }

  function handleGeneratePassword() {
    setPassword(generateTempPassword(12));
    setShowPassword(true);
  }

  async function handleCopyUsername(uname: string) {
    try {
      await navigator.clipboard.writeText(uname);
      setCopiedUser(uname);
      setTimeout(() => setCopiedUser((prev) => (prev === uname ? null : prev)), 1500);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  }

  async function handleAddEmployee(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSuccess(null);

    if (!fullName.trim() || !username.trim() || !password) {
      setFormError('Full name, username, and password are all required.');
      return;
    }

    setCreateStatus('loading');
    try {
      const created = await createEmployee({
        fullName: fullName.trim(),
        username: username.trim(),
        password,
      });
      setEmployees((prev) => [...prev, created].sort((a, b) => a.username.localeCompare(b.username)));
      setCreateStatus('success');
      setSuccess(`User "${created.fullName}" (@${created.username}) added and ready to sign in.`);
      setTimeout(() => {
        setModalOpen(false);
        setCreateStatus('idle');
        setFullName('');
        setUsername('');
        setPassword('');
      }, 650);
    } catch (err) {
      setCreateStatus('idle');
      setFormError(err instanceof ApiError ? err.message : 'Could not add user.');
    }
  }

  async function handleRemoveEmployee(emp: EmployeeSummary) {
    setRemovingId(emp.id);
    setError(null);
    setSuccess(null);
    try {
      await deleteEmployee(emp.id);
      setEmployees((prev) => prev.filter((item) => item.id !== emp.id));
      setSuccess(`Removed "${emp.fullName}" (@${emp.username}). Active sessions were revoked immediately.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove user.');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <ElasticPullRefresh onRefresh={loadEmployees}>
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-mono text-neutral-500">ADMIN CONSOLE · ACCESS CONTROL</div>
          <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">Manage Users</h1>
          <p className="text-sm text-neutral-600 max-w-2xl">
            Add or remove shift staff accounts. Added users sign in with their username and password to record daily logs, view history, print sheets, and use troubleshooting guides.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 h-11 sm:h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Add User</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs text-neutral-500">Total Users</div>
          <div className="text-2xl font-semibold font-mono text-neutral-900 tabular-nums mt-0.5">
            {employees.length}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs text-neutral-500">Matching Filter</div>
          <div className="text-2xl font-semibold font-mono text-neutral-900 tabular-nums mt-0.5">
            {filtered.length}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs text-neutral-500">Permissions</div>
          <div className="text-sm font-semibold text-neutral-900 mt-1.5">
            Shift logs, history, print & guide
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-sm flex items-start justify-between gap-3"
        >
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label="Dismiss message"
            className="text-emerald-700 hover:text-emerald-950 p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & User Directory Card */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search users"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name or username..."
              className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
            />
          </div>
          <span className="text-xs text-neutral-500 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
            <div className="h-12 bg-neutral-100 rounded-lg animate-pulse" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-neutral-800">
              {employees.length === 0 ? 'No users added yet.' : 'No users match your search.'}
            </p>
            <p className="text-xs text-neutral-500">
              {employees.length === 0
                ? 'Tap "Add User" to create credentials for your shift operators.'
                : 'Try a different name or clear the search box.'}
            </p>
            {employees.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-xs font-semibold text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add First User</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-neutral-200">
              {pagination.pageItems.map((emp) => {
                const removing = removingId === emp.id;
                return (
                  <div key={emp.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-10 h-10 rounded-full bg-neutral-900 text-white text-sm font-semibold flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        {emp.fullName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-neutral-900 truncate">
                          {emp.fullName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-xs text-neutral-600">@{emp.username}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyUsername(emp.username)}
                            aria-label={`Copy username ${emp.username}`}
                            className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                          >
                            {copiedUser === emp.username ? (
                              <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                          Added {new Date(emp.createdAt).toLocaleDateString()} by {emp.createdBy}
                        </div>
                      </div>
                    </div>

                    <HoldToDeleteButton
                      fullWidth
                      busy={removing}
                      ariaLabel={`Remove user ${emp.username}`}
                      label="Hold to Remove User"
                      holdingLabel="Keep holding to remove..."
                      onConfirm={() => handleRemoveEmployee(emp)}
                    />
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-left text-xs font-semibold text-neutral-600">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-4">Username</th>
                    <th className="py-3 px-4">Added by</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {pagination.pageItems.map((emp) => {
                    const removing = removingId === emp.id;
                    return (
                      <tr key={emp.id} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              {emp.fullName.slice(0, 1).toUpperCase()}
                            </div>
                            <span className="font-medium text-neutral-900">{emp.fullName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1.5 font-mono text-xs text-neutral-700">
                            <span>{emp.username}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyUsername(emp.username)}
                              aria-label={`Copy username ${emp.username}`}
                              className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                            >
                              {copiedUser === emp.username ? (
                                <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-neutral-600">{emp.createdBy}</td>
                        <td className="py-3 px-4 font-mono text-xs text-neutral-500 tabular-nums">
                          {new Date(emp.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex justify-end">
                            <HoldToDeleteButton
                              busy={removing}
                              ariaLabel={`Remove user ${emp.username}`}
                              label="Hold to Remove"
                              holdingLabel="Hold to Remove"
                              onConfirm={() => handleRemoveEmployee(emp)}
                            />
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
              itemLabel={pagination.total === 1 ? 'user' : 'users'}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </>
        )}
      </section>

      {/* Add User Modal / Mobile Bottom Sheet */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-user-title"
        >
          <div
            className="fixed inset-0 bg-neutral-950/50"
            aria-hidden="true"
            onClick={() => createStatus !== 'loading' && setModalOpen(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-xl border border-neutral-200 overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-brand" aria-hidden="true" />
                <h2 id="add-user-title" className="text-base font-semibold text-neutral-900">
                  Add User Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="p-5 space-y-4" noValidate>
              {formError && (
                <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-3.5 py-2.5 text-xs">
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="emp-fullname" className="block text-xs font-medium text-neutral-700">
                  Full name
                </label>
                <input
                  id="emp-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rajesh Sharma"
                  className="w-full h-11 sm:h-10 px-3 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emp-username" className="block text-xs font-medium text-neutral-700">
                  Username
                </label>
                <input
                  id="emp-username"
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. rsharma"
                  className="w-full h-11 sm:h-10 px-3 rounded-lg border border-neutral-300 text-base sm:text-sm font-mono text-neutral-900 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="emp-password" className="block text-xs font-medium text-neutral-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="emp-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full h-11 sm:h-10 pl-3 pr-10 rounded-lg border border-neutral-300 text-base sm:text-sm text-neutral-900 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-neutral-500 hover:text-neutral-900 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 sm:flex-none h-11 sm:h-10 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-medium text-neutral-700 cursor-pointer"
                >
                  Cancel
                </button>
                <ProgressButton
                  type="submit"
                  status={createStatus}
                  idleLabel="Create User"
                  loadingLabel="Creating user..."
                  successLabel="User Created"
                  className="flex-1 h-11 sm:h-10 px-5 text-sm"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </ElasticPullRefresh>
  );
}
