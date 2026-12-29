import { useState, type FormEvent } from 'react';
import { ShieldAlert, Lock, User, Eye, EyeOff, Server } from 'lucide-react';
import type { AuthBootstrapStatus, AuthUser } from '../types';
import { DOCUMENT_META, SHIFT_OPTIONS } from '../data/checklistTemplate';
import { login, setupAdmin, ApiError } from '../utils/api';
import { ProgressButton, type ProgressButtonStatus } from './motion/ProgressButton';

interface LoginScreenProps {
  bootstrapStatus: AuthBootstrapStatus | null;
  bootstrapLoading: boolean;
  onAuthenticated: (user: AuthUser, updatedNeedsSetup?: boolean) => void;
  activeServerUrl?: string;
  onOpenServerSettings?: () => void;
}

export function LoginScreen({
  bootstrapStatus,
  bootstrapLoading,
  onAuthenticated,
  activeServerUrl = '',
  onOpenServerSettings,
}: LoginScreenProps) {
  const needsSetup = Boolean(bootstrapStatus?.needsSetup);

  const [username, setUsername] = useState(
    needsSetup ? bootstrapStatus?.defaultAdminUsername || 'admin' : ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<ProgressButtonStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const effectiveUsername =
    username || (needsSetup ? bootstrapStatus?.defaultAdminUsername || 'admin' : '');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedUser = effectiveUsername.trim();
    if (!trimmedUser || !password) {
      setError('Enter both username and password.');
      return;
    }

    if (needsSetup) {
      if (password.length < 6) {
        setError('Admin password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitStatus('loading');
    try {
      if (needsSetup) {
        const res = await setupAdmin(trimmedUser, password);
        setSubmitStatus('success');
        setTimeout(() => onAuthenticated(res.user, false), 380);
      } else {
        const res = await login(trimmedUser, password);
        setSubmitStatus('success');
        setTimeout(() => onAuthenticated(res.user), 380);
      }
    } catch (err) {
      setSubmitStatus('idle');
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Please try again.');
      }
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row">
      {/* Compact Mobile Header Band — keeps sign-in form immediately above the fold */}
      <header className="lg:hidden bg-[#0f0f10] text-white px-5 py-5 flex items-center justify-between gap-4 border-b border-neutral-800 shrink-0">
        <div className="inline-flex items-center bg-white rounded-md px-3 py-1.5 shrink-0">
          <img
            src="/assets/times-global-logo.webp"
            alt="Times Global"
            className="h-6 w-auto object-contain"
          />
        </div>
        <div className="text-right min-w-0">
          <div className="text-xs font-semibold text-white truncate">Main Data Center</div>
          <div className="text-[10px] font-mono text-neutral-400 truncate">
            {DOCUMENT_META.revision} · Daily Log
          </div>
        </div>
      </header>

      {/* Desktop Left Context Panel — Times Global Obsidian Black + Crimson */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-[#0f0f10] text-neutral-100 p-12 xl:p-16 flex-col justify-between gap-10">
        <div className="space-y-8">
          <div className="inline-flex items-center bg-white rounded-lg px-4 py-2.5">
            <img
              src="/assets/times-global-logo.webp"
              alt="Times Global"
              className="h-10 w-auto object-contain"
            />
          </div>

          <div className="space-y-3">
            <div className="text-xs font-mono tracking-wide text-neutral-400">
              {DOCUMENT_META.eyebrow} · {DOCUMENT_META.revision}
            </div>
            <h1
              className="text-3xl xl:text-4xl font-semibold leading-tight text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Main Data Center Daily Inspection Log
            </h1>
            <p className="text-base text-neutral-300 leading-relaxed max-w-lg">
              Controlled shift logbook for utility supply, standby generators, UPS distribution,
              cooling systems, earthing, fire suppression, and Level 1 escalation records.
            </p>
          </div>

          <div className="border-t border-neutral-800 pt-6 grid grid-cols-3 gap-5">
            {SHIFT_OPTIONS.map((shift) => (
              <div key={shift.value} className="space-y-1">
                <div className="text-sm font-semibold text-white">{shift.label}</div>
                <div className="text-xs font-mono text-neutral-400 tabular-nums">{shift.window}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-neutral-800 bg-neutral-900/80 rounded-lg p-5 space-y-2">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>High-Risk Electrical Switching Notice</span>
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Visual checks only without explicit prior authorization from the Electrical Head. Never
            operate ACB, MCCB, ATS, manual changeover, generator selector, or UPS breakers
            without approved switching SOP.
          </p>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="flex-1 flex flex-col items-center justify-start lg:justify-center px-5 py-7 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-semibold text-neutral-900 tracking-tight">
                {bootstrapLoading
                  ? 'Checking server status'
                  : needsSetup
                    ? 'Set up administrator account'
                    : 'Sign in'}
              </h2>
              {onOpenServerSettings && (
                <button
                  type="button"
                  onClick={onOpenServerSettings}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 shrink-0 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                  <span>Server</span>
                </button>
              )}
            </div>
            <p className="text-sm text-neutral-600 leading-relaxed">
              {needsSetup
                ? 'No ADMIN_PASSWORD was detected in .env. Set the initial administrator password to get started.'
                : 'Sign in with your administrator or employee credentials.'}
            </p>
            {activeServerUrl && (
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-600 bg-neutral-100 border border-neutral-200 rounded-md px-2 py-1 break-all">
                <span className="w-1.5 h-1.5 rounded-full bg-brand shrink-0" aria-hidden="true" />
                <span>{activeServerUrl}</span>
              </div>
            )}
          </div>

          {bootstrapLoading ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-4">
              <div className="h-4 w-32 bg-neutral-200 rounded animate-pulse" />
              <div className="h-11 w-full bg-neutral-100 rounded-lg animate-pulse" />
              <div className="h-11 w-full bg-neutral-100 rounded-lg animate-pulse" />
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-8 space-y-4 sm:space-y-5 shadow-xs"
              noValidate
            >
              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-4 py-3 text-sm"
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-neutral-700"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    required
                    value={effectiveUsername}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={needsSetup ? 'admin' : 'Enter username'}
                    className="w-full h-12 sm:h-11 pl-10 pr-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-neutral-700"
                >
                  {needsSetup ? 'New administrator password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsSetup ? 'Minimum 6 characters' : 'Enter password'}
                    className="w-full h-12 sm:h-11 pl-10 pr-11 rounded-lg border border-neutral-300 bg-white text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-neutral-500 hover:text-neutral-900 rounded cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-password"
                    className="block text-sm font-medium text-neutral-700"
                  >
                    Confirm administrator password
                  </label>
                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-12 sm:h-11 px-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                </div>
              )}

              <ProgressButton
                type="submit"
                status={submitStatus}
                idleLabel={needsSetup ? 'Create Administrator & Continue' : 'Sign In'}
                loadingLabel={needsSetup ? 'Saving administrator...' : 'Signing in...'}
                successLabel="Signed In"
                className="w-full h-12 sm:h-11 text-sm"
              />

              <p className="text-xs text-neutral-500 leading-relaxed pt-0.5 text-center sm:text-left">
                {needsSetup
                  ? 'You can also define ADMIN_USERNAME and ADMIN_PASSWORD inside .env (or Secrets).'
                  : 'Need an account? Contact your administrator.'}
              </p>
            </form>
          )}

          {/* Compact Mobile Shift Schedule & Safety Notice below the fold */}
          <div className="lg:hidden space-y-3 pt-1">
            <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-3 gap-2 text-center">
              {SHIFT_OPTIONS.map((shift) => (
                <div key={shift.value} className="space-y-0.5">
                  <div className="text-xs font-semibold text-neutral-900">{shift.label}</div>
                  <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
                    {shift.window.replace(' – ', '–')}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[11px] text-amber-950 leading-relaxed">
                <strong>Safety notice:</strong> Visual checks only without explicit Electrical Head
                authorization. Never operate ACB, MCCB, ATS, changeover, selector, or UPS breakers.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
