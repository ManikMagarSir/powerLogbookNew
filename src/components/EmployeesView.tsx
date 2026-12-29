import { useState, useEffect, useCallback, useMemo, type FormEvent } from 'react';
import {
  UserPlus,
  Eye,
  EyeOff,
  Search,
  X,
  RefreshCw,
  Copy,
  KeyRound,
  UserX,
  UserCheck,
} from 'lucide-react';
import type { EmployeeSummary } from '../types';
import {
  createEmployee,
  deleteEmployee,
  fetchEmployees,
  resetEmployeePassword,
  setEmployeeDisabled,
  ApiError,
} from '../utils/api';
import { generateTempPassword, paginateItems } from '../utils/pagination';
import { PaginationBar } from './PaginationBar';
import { HoldToDeleteButton } from './motion/HoldToDeleteButton';
import { ProgressButton, type ProgressButtonStatus } from './motion/ProgressButton';
import { LiquidCheckmark } from './motion/LiquidCheckmark';
import { ElasticPullRefresh } from './motion/ElasticPullRefresh';
import { GlidingTabs } from './motion/GlidingTabs';

type StatusFilter = 'all' | 'active' | 'disabled';

export function EmployeesView() {
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Add user modal
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<ProgressButtonStatus>('idle');
  const [copiedUser, setCopiedUser] = useState<string | null>(null);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<EmployeeSummary | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetStatus, setResetStatus] = useState<ProgressButtonStatus>('idle');

  const [togglingId, setTogglingId] = useState<string | null>(null);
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

  const activeCount = useMemo(() => employees.filter((e) => !e.disabled).length, [employees]);
  const disabledCount = useMemo(() => employees.filter((e) => Boolean(e.disabled)).length, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter === 'active' && emp.disabled) return false;
      if (statusFilter === 'disabled' && !emp.disabled) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.username.toLowerCase().includes(q) ||
        emp.createdBy.toLowerCase().includes(q)
      );
    });
  }, [employees, search, statusFilter]);

  const pagination = paginateItems(filtered, page, pageSize);

  function openAddModal() {
    setFormError(null);
    setFullName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setModalOpen(true);
  }

  function openResetModal(emp: EmployeeSummary) {
    setResetTarget(emp);
    setResetPasswordVal('');
    setShowResetPassword(false);
    setResetError(null);
    setResetStatus('idle');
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

  async function handleResetPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    setSuccess(null);
    if (!resetPasswordVal) {
      setResetError('Enter a new password.');
      return;
    }
    setResetStatus('loading');
    try {
      const updated = await resetEmployeePassword(resetTarget.id, resetPasswordVal);
      setEmployees((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setResetStatus('success');
      setSuccess(`Password reset for @${updated.username}. Any active session has been signed out.`);
      setTimeout(() => {
        setResetTarget(null);
        setResetPasswordVal('');
        setResetStatus('idle');
      }, 650);
    } catch (err) {
      setResetStatus('idle');
      setResetError(err instanceof ApiError ? err.message : 'Could not reset password.');
    }
  }

  async function handleToggleDisabled(emp: EmployeeSummary) {
    setError(null);
    setSuccess(null);
    setTogglingId(emp.id);
    const nextDisabled = !emp.disabled;
    try {
      const updated = await setEmployeeDisabled(emp.id, nextDisabled);
      setEmployees((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setSuccess(
        nextDisabled
          ? `Disabled @${updated.username}. They can no longer sign in until reactivated.`
          : `Reactivated @${updated.username}. They can sign in again.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update account status.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleRemoveEmployee(emp: EmployeeSummary) {
    setError(null);
    setSuccess(null);
    setRemovingId(emp.id);
    try {
      await deleteEmployee(emp.id);
      setEmployees((prev) => prev.filter((item) => item.id !== emp.id));
      setSuccess(`Removed user "${emp.fullName}" (@${emp.username}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove user.');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <ElasticPullRefresh onRefresh={loadEmployees}>
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-neutral-500">ADMIN CONSOLE · ACCESS CONTROL</div>
            <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">Manage Users</h1>
            <p className="text-sm text-neutral-600 max-w-xl">
              Add, reset passwords, temporarily disable, or remove shift staff accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 h-11 sm:h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto active:scale-[0.98]"
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add User</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white border border-neutral-200 rounded-xl px-4 py-3.5">
            <div className="text-xs text-neutral-500">Total Users</div>
            <div className="text-xl sm:text-2xl font-semibold text-neutral-900 tabular-nums mt-0.5">
              {employees.length}
            </div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl px-4 py-3.5">
            <div className="text-xs text-neutral-500">Active</div>
            <div className="text-xl sm:text-2xl font-semibold text-emerald-700 tabular-nums mt-0.5">
              {activeCount}
            </div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl px-4 py-3.5">
            <div className="text-xs text-neutral-500">Disabled</div>
            <div className="text-xl sm:text-2xl font-semibold text-neutral-500 tabular-nums mt-0.5">
              {disabledCount}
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
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-sm"
          >
            {success}
          </div>
        )}

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          {/* Search & Status Filter Bar */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search
                className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name or username..."
                aria-label="Search users"
                className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
              />
            </div>

            <GlidingTabs<StatusFilter>
              ariaLabel="Filter users by status"
              value={statusFilter}
              onChange={(next) => {
                setStatusFilter(next);
                setPage(1);
              }}
              containerClassName="bg-neutral-100 rounded-lg p-0.5"
              options={[
                { value: 'all', label: `All (${employees.length})` },
                { value: 'active', label: `Active (${activeCount})` },
                { value: 'disabled', label: `Disabled (${disabledCount})` },
              ]}
            />
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-neutral-500">Loading users...</div>
          ) : employees.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="text-sm font-medium text-neutral-800">No users added yet</div>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                Click <strong>Add User</strong> to create a username and password for shift staff.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-xs font-semibold text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add First User</span>
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-sm text-neutral-600">No users match your filter.</div>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="text-xs font-medium text-brand hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-neutral-200">
                {pagination.pageItems.map((emp) => {
                  const removing = removingId === emp.id;
                  const toggling = togglingId === emp.id;
                  return (
                    <div key={emp.id} className={`p-4 space-y-3 ${emp.disabled ? 'bg-neutral-50/70' : ''}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full text-sm font-semibold flex items-center justify-center shrink-0 ${
                              emp.disabled ? 'bg-neutral-300 text-neutral-600' : 'bg-neutral-900 text-white'
                            }`}
                            aria-hidden="true"
                          >
                            {emp.fullName.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="text-sm font-semibold text-neutral-900 truncate">
                                {emp.fullName}
                              </div>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                  emp.disabled
                                    ? 'bg-neutral-100 border-neutral-300 text-neutral-600'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                }`}
                              >
                                {emp.disabled ? 'Disabled' : 'Active'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopyUsername(emp.username)}
                              className="inline-flex items-center gap-1.5 font-mono text-xs text-neutral-600 hover:text-brand mt-0.5 cursor-pointer"
                            >
                              <span>@{emp.username}</span>
                              {copiedUser === emp.username ? (
                                <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3 text-neutral-400" aria-hidden="true" />
                              )}
                            </button>
                            <div className="text-[11px] text-neutral-400 mt-0.5">
                              Added {new Date(emp.createdAt).toLocaleDateString()} by {emp.createdBy}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openResetModal(emp)}
                          className="h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reset Password</span>
                        </button>
                        <button
                          type="button"
                          disabled={toggling}
                          onClick={() => void handleToggleDisabled(emp)}
                          className="h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {emp.disabled ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                              <span>Reactivate</span>
                            </>
                          ) : (
                            <>
                              <UserX className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                              <span>Disable</span>
                            </>
                          )}
                        </button>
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
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                      <th className="py-3 px-5">User</th>
                      <th className="py-3 px-4">Username</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {pagination.pageItems.map((emp) => {
                      const removing = removingId === emp.id;
                      const toggling = togglingId === emp.id;
                      return (
                        <tr
                          key={emp.id}
                          className={`transition-colors ${emp.disabled ? 'bg-neutral-50/70' : 'hover:bg-neutral-50/60'}`}
                        >
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-8 h-8 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 ${
                                  emp.disabled ? 'bg-neutral-300 text-neutral-600' : 'bg-neutral-900 text-white'
                                }`}
                                aria-hidden="true"
                              >
                                {emp.fullName.slice(0, 1).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-medium text-neutral-900">{emp.fullName}</div>
                                <div className="text-[11px] text-neutral-500">by {emp.createdBy}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => void handleCopyUsername(emp.username)}
                              title="Copy username"
                              className="inline-flex items-center gap-1.5 font-mono text-xs text-neutral-700 hover:text-brand cursor-pointer"
                            >
                              <span>{emp.username}</span>
                              {copiedUser === emp.username ? (
                                <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3 text-neutral-400" aria-hidden="true" />
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                emp.disabled
                                  ? 'bg-neutral-100 border-neutral-300 text-neutral-600'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              }`}
                            >
                              {emp.disabled ? 'Disabled' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-neutral-500 tabular-nums">
                            {new Date(emp.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openResetModal(emp)}
                                title="Reset password"
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Reset</span>
                              </button>
                              <button
                                type="button"
                                disabled={toggling}
                                onClick={() => void handleToggleDisabled(emp)}
                                title={emp.disabled ? 'Reactivate account' : 'Disable account'}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer disabled:opacity-50"
                              >
                                {emp.disabled ? (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                    <span>Enable</span>
                                  </>
                                ) : (
                                  <>
                                    <UserX className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                                    <span>Disable</span>
                                  </>
                                )}
                              </button>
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
                pageSize={pageSize}
                startIndex={pagination.startIndex}
                endIndex={pagination.endIndex}
                itemLabel="users"
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </>
          )}
        </div>

        {/* Add User Modal */}
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-user-title"
          >
            <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                <h2 id="add-user-title" className="text-base font-semibold text-neutral-900">
                  Add New User
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddEmployee} className="p-5 space-y-4">
                {formError && (
                  <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-3 py-2 text-xs">
                    {formError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="emp-fullname" className="block text-xs font-medium text-neutral-700">
                    Full Name
                  </label>
                  <input
                    id="emp-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Shrestha"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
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
                    placeholder="e.g. rajesh.dc"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 font-mono text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="emp-password" className="block text-xs font-medium text-neutral-700">
                      Initial Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPassword(generateTempPassword(12));
                        setShowPassword(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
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
                      placeholder="Minimum 6 characters"
                      className="w-full h-10 pl-3 pr-10 rounded-lg border border-neutral-300 font-mono text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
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

                <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <ProgressButton
                    type="submit"
                    status={createStatus}
                    idleLabel="Create User"
                    loadingLabel="Creating..."
                    successLabel="Created"
                    className="h-9 px-4"
                  />
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Reset Password Modal */}
        {resetTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-pwd-title"
          >
            <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                <div>
                  <h2 id="reset-pwd-title" className="text-base font-semibold text-neutral-900">
                    Reset Password
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {resetTarget.fullName} (@{resetTarget.username})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleResetPassword} className="p-5 space-y-4">
                {resetError && (
                  <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-3 py-2 text-xs">
                    {resetError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="reset-password-input" className="block text-xs font-medium text-neutral-700">
                      New Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPasswordVal(generateTempPassword(12));
                        setShowResetPassword(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="reset-password-input"
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      value={resetPasswordVal}
                      onChange={(e) => setResetPasswordVal(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-10 pl-3 pr-10 rounded-lg border border-neutral-300 font-mono text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-neutral-500 hover:text-neutral-900 cursor-pointer"
                    >
                      {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Resetting signs this user out of any active device immediately.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="h-9 px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <ProgressButton
                    type="submit"
                    status={resetStatus}
                    idleLabel="Save Password"
                    loadingLabel="Saving..."
                    successLabel="Updated"
                    className="h-9 px-4"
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
