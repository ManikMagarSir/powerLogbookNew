import { useState, useEffect, type FormEvent } from 'react';
import { Server, X, RotateCcw, Wifi, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  buildServerBaseUrl,
  getDefaultServerConfig,
  loadServerConfig,
  saveServerConfig,
  validateServerConfig,
  type ServerConfig,
  type ServerProtocol,
} from '../utils/serverConfig';
import { testServerConnection } from '../utils/api';
import { GlidingTabs } from './motion/GlidingTabs';
import { ProgressButton, type ProgressButtonStatus } from './motion/ProgressButton';

interface ServerSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (newBaseUrl: string) => void;
}

export function ServerSettingsModal({ open, onClose, onSaved }: ServerSettingsModalProps) {
  const [config, setConfig] = useState<ServerConfig>(() => loadServerConfig());
  const [error, setError] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<ProgressButtonStatus>('idle');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setConfig(loadServerConfig());
      setError(null);
      setTestStatus('idle');
      setTestResult(null);
    }
  }, [open]);

  if (!open) return null;

  const previewUrl = buildServerBaseUrl(config);
  const validationError = validateServerConfig(config);

  async function handleTest() {
    setError(null);
    setTestResult(null);
    if (validationError) {
      setError(validationError);
      return;
    }
    setTestStatus('loading');
    const result = await testServerConnection(config);
    setTestResult(result);
    setTestStatus(result.ok ? 'success' : 'idle');
    if (result.ok) {
      setTimeout(() => setTestStatus('idle'), 1500);
    }
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const saveError = saveServerConfig(config);
    if (saveError) {
      setError(saveError);
      return;
    }
    onSaved(buildServerBaseUrl(config));
    onClose();
  }

  function handleReset() {
    const defaults = getDefaultServerConfig();
    setConfig(defaults);
    setError(null);
    setTestResult(null);
    setTestStatus('idle');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Server className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="server-settings-title" className="text-base font-semibold text-neutral-900">
                Server Settings
              </h2>
              <p className="text-xs text-neutral-500">Configure backend IP and port for this device</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close server settings"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-900 rounded-lg px-3.5 py-2.5 text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {testResult && !error && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-neutral-700">Protocol</span>
            <GlidingTabs<ServerProtocol>
              ariaLabel="Server protocol"
              fullWidth
              value={config.protocol}
              onChange={(protocol) => {
                setConfig((prev) => ({ ...prev, protocol }));
                setTestResult(null);
              }}
              options={[
                { value: 'http', label: 'HTTP' },
                { value: 'https', label: 'HTTPS' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_112px] gap-3">
            <div className="space-y-1.5">
              <label htmlFor="server-host" className="block text-xs font-medium text-neutral-700">
                Server IP / Hostname
              </label>
              <input
                id="server-host"
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={config.host}
                onChange={(e) => {
                  setConfig((prev) => ({ ...prev, host: e.target.value }));
                  setError(null);
                  setTestResult(null);
                }}
                placeholder="e.g. 192.168.1.50"
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white font-mono text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="server-port" className="block text-xs font-medium text-neutral-700">
                Port
              </label>
              <input
                id="server-port"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={5}
                value={config.port}
                onChange={(e) => {
                  setConfig((prev) => ({ ...prev, port: e.target.value.replace(/[^\d]/g, '') }));
                  setError(null);
                  setTestResult(null);
                }}
                placeholder="e.g. 3000"
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white font-mono text-sm text-neutral-900 placeholder:text-neutral-400 tabular-nums focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg bg-neutral-50 border border-neutral-200 px-3.5 py-2.5 space-y-0.5">
            <div className="text-[11px] font-medium text-neutral-500">Active API Endpoint</div>
            <div className="font-mono text-xs text-neutral-900 break-all">
              {previewUrl || 'Default (same origin as app)'}
            </div>
          </div>

          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Leave blank to use the built-in web server. In the Android APK, enter your server IP and port
            and tap <strong>Test</strong> before saving.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <div className="flex items-center gap-2">
              <ProgressButton
                type="button"
                variant="secondary"
                status={testStatus}
                onClick={() => void handleTest()}
                idleIcon={<Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                idleLabel="Test"
                loadingLabel="Testing..."
                successLabel="Online"
                className="h-9 px-3"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-brand hover:bg-brand-hover text-xs font-semibold text-white cursor-pointer transition-colors"
              >
                Save & Apply
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
