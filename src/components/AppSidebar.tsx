import {
  ClipboardCheck,
  History,
  BookOpen,
  Users,
  LogOut,
  Server,
} from 'lucide-react';
import type { AuthUser } from '../types';

export type AppView = 'log' | 'history' | 'reference' | 'team';

interface AppSidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  user: AuthUser;
  onLogout: () => void;
  onOpenServerSettings?: () => void;
}

export function AppSidebar({
  activeView,
  onSelectView,
  user,
  onLogout,
  onOpenServerSettings,
}: AppSidebarProps) {
  const isAdmin = user.role === 'admin';

  const navItems: { id: AppView; label: string; shortLabel: string; icon: typeof ClipboardCheck }[] = isAdmin
    ? [{ id: 'team', label: 'Manage Users', shortLabel: 'Users', icon: Users }]
    : [
        { id: 'log', label: 'Daily Log', shortLabel: 'Log', icon: ClipboardCheck },
        { id: 'history', label: 'Shift History', shortLabel: 'History', icon: History },
        { id: 'reference', label: 'Troubleshooting', shortLabel: 'Guide', icon: BookOpen },
      ];

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 z-20 w-60 bg-white border-r border-neutral-200 select-none print:hidden">
        <div className="h-16 px-5 border-b border-neutral-200 flex items-center shrink-0">
          <img
            src="/assets/times-global-logo.webp"
            alt="Times Global"
            className="h-8 w-auto object-contain shrink-0"
          />
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-1.5 pt-1 text-[11px] font-semibold text-neutral-400 tracking-wide uppercase">
            {isAdmin ? 'Admin Console' : 'Shift Operations'}
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 space-y-3 shrink-0">
          <div className="flex items-center gap-2.5 px-1">
            <div
              className="w-8 h-8 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {user.fullName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-neutral-900 truncate">{user.fullName}</div>
              <div className="text-xs text-neutral-500 truncate">
                {user.username} · {isAdmin ? 'Admin' : 'Staff'}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            {onOpenServerSettings && (
              <button
                type="button"
                onClick={onOpenServerSettings}
                className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium text-neutral-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Server className="w-3.5 h-3.5 shrink-0 text-neutral-600" aria-hidden="true" />
                <span>Server Settings</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-medium text-neutral-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar (Employees only; Admin has a single Manage Users view) */}
      {!isAdmin && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white border-t border-neutral-200 grid grid-cols-3 print:hidden"
        >
          {/* Gliding top crimson indicator */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-[2.5px] w-1/3 flex justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{
              transform: `translate3d(${Math.max(0, navItems.findIndex((i) => i.id === activeView)) * 100}%, 0, 0)`,
            }}
          >
            <span className="w-12 h-full bg-brand rounded-b-full" />
          </span>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 h-full text-[11px] font-semibold transition-colors duration-200 cursor-pointer ${
                  active ? 'text-brand' : 'text-neutral-500 active:bg-neutral-50'
                }`}
              >
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-110' : 'scale-100'}`}
                  aria-hidden="true"
                />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
