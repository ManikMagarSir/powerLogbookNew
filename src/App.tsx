import { useState, useEffect } from 'react';
import { LogOut } from 'lucide-react';
import type { AuthBootstrapStatus, AuthUser, InspectionLog, ShiftType } from './types';
import { detectShiftFromHour, getTodayDateString } from './utils/logHelpers';
import { fetchBootstrapStatus, logout } from './utils/api';
import { LoginScreen } from './components/LoginScreen';
import { AppSidebar, type AppView } from './components/AppSidebar';
import { DailyLogView } from './components/DailyLogView';
import { HistoryView } from './components/HistoryView';
import { TroubleshootingView } from './components/TroubleshootingView';
import { EmployeesView } from './components/EmployeesView';
import { PrintableLogView } from './components/PrintableLogView';
import { ScrollProgressRail } from './components/motion/ScrollProgressRail';

export default function App() {
  const [bootstrapStatus, setBootstrapStatus] = useState<AuthBootstrapStatus | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activeView, setActiveView] = useState<AppView>('log');

  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [selectedShift, setSelectedShift] = useState<ShiftType>(() =>
    detectShiftFromHour(new Date().getHours())
  );

  const [printLog, setPrintLog] = useState<InspectionLog | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView, printLog]);

  useEffect(() => {
    let active = true;
    fetchBootstrapStatus()
      .then((status) => {
        if (active) setBootstrapStatus(status);
      })
      .catch(() => {
        if (active) {
          setBootstrapStatus({
            adminConfiguredByEnv: false,
            adminClaimed: false,
            needsSetup: false,
            defaultAdminUsername: 'admin',
          });
        }
      })
      .finally(() => {
        if (active) setBootstrapLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await logout();
    setUser(null);
    setActiveView('log');
    setPrintLog(null);
  }

  function handleAuthenticated(authedUser: AuthUser, updatedNeedsSetup?: boolean) {
    setUser(authedUser);
    if (updatedNeedsSetup === false) {
      setBootstrapStatus((prev) =>
        prev ? { ...prev, adminClaimed: true, needsSetup: false } : prev
      );
    }
    setActiveView(authedUser.role === 'admin' ? 'team' : 'log');
  }

  function handleOpenLog(date: string, shift: ShiftType) {
    setSelectedDate(date);
    setSelectedShift(shift);
    setActiveView('log');
  }

  if (!user) {
    return (
      <LoginScreen
        bootstrapStatus={bootstrapStatus}
        bootstrapLoading={bootstrapLoading}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = user.role === 'admin';

  if (printLog && !isAdmin) {
    return <PrintableLogView log={printLog} onClose={() => setPrintLog(null)} />;
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <ScrollProgressRail />
      <AppSidebar
        activeView={isAdmin ? 'team' : activeView}
        onSelectView={(next) => {
          if (isAdmin && next !== 'team') return;
          if (!isAdmin && next === 'team') return;
          setActiveView(next);
        }}
        user={user}
        onLogout={() => void handleLogout()}
      />

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-20 h-14 px-4 bg-white border-b border-neutral-200 flex items-center justify-between gap-3 print:hidden">
        <img
          src="/assets/times-global-logo.webp"
          alt="Times Global"
          className="h-7 w-auto object-contain shrink-0"
        />

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-neutral-600 truncate max-w-[110px]">
            {user.username}
          </span>
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Sign out"
            className="inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Out</span>
          </button>
        </div>
      </header>

      <main
        className={`lg:pl-60 min-h-screen ${
          !isAdmin && activeView === 'log' ? 'pb-36 lg:pb-24' : !isAdmin ? 'pb-24 lg:pb-10' : 'pb-10'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-8">
          {isAdmin ? (
            <EmployeesView />
          ) : (
            <>
              {activeView === 'log' && (
                <DailyLogView
                  user={user}
                  selectedDate={selectedDate}
                  selectedShift={selectedShift}
                  onChangeDate={setSelectedDate}
                  onChangeShift={setSelectedShift}
                  onOpenPrintReport={setPrintLog}
                />
              )}

              {activeView === 'history' && (
                <HistoryView
                  onOpenLog={handleOpenLog}
                  onPrintLog={setPrintLog}
                />
              )}

              {activeView === 'reference' && <TroubleshootingView />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
