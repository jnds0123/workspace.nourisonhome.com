import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useEffect } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { setTokenGetter } from '../../api/client';
import { useCallEvents } from '../../hooks/useCallEvents';
import { IncomingCallToast } from '../calls/IncomingCallToast';
import { PhoneWidget } from '../telephony/PhoneWidget';
import { useSipRegistration } from '../../hooks/useSipRegistration';
import { useUiStore } from '../../store/uiStore';

const TELEPHONY_DEPTS = ['Customer Service', 'IT Support'];

export function AppShell() {
  const { accessToken, agent } = useAuth();
  const mobileSidebarOpen = useUiStore(s => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore(s => s.setMobileSidebarOpen);
  const location = useLocation();
  const hasTelephony = TELEPHONY_DEPTS.includes(agent?.departmentName);

  // Keep token getter in sync
  useEffect(() => {
    setTokenGetter(() => accessToken);
  }, [accessToken]);

  // 3CX real-time call events
  useCallEvents(accessToken);

  // SIP softphone auto-registration (only for telephony departments)
  useSipRegistration(hasTelephony);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname, setMobileSidebarOpen]);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-gray-900">
      {/* Desktop sidebar */}
      <div className="hidden md:block">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileSidebarOpen(false)} />
          <div className="fixed inset-y-0 left-0 w-64 z-50">
            <Sidebar forceMobileOpen />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Topbar />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <IncomingCallToast />
      {hasTelephony && <PhoneWidget />}
    </div>
  );
}
