import { useNavigate, useLocation } from 'react-router-dom';
import { Plus, LogOut, Bell, Sun, Moon, Check, UserPlus, Users, Shield, CheckSquare, BookOpen, Menu as MenuIcon, X, Bug, Mail, Search } from 'lucide-react';
import { Menu, Transition } from '@headlessui/react';
import { Fragment, useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthProvider';
import { SearchBar } from '../shared/SearchBar';
import { PresenceDot } from '../shared/PresenceDot';
import { useUpdatePresence } from '../../hooks/useAgents';
import { PRESENCE_LABELS } from '../../utils/constants';
import { useUiStore } from '../../store/uiStore';
import { notificationsApi } from '../../api/notifications';

const presenceOptions = ['online', 'away', 'offline'];

function getInitials(name) {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0][0].toUpperCase();
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function Topbar() {
  const { agent, accessToken, logout, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const updatePresence = useUpdatePresence();
  const { theme, setTheme, pageSubtitle, mailSearchQuery, setMailSearchQuery } = useUiStore();
  const pathname = location.pathname;
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
    refetchInterval: 30000,
  });

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 15000,
  });

  const unreadCount = unreadData?.count || 0;

  // SSE for real-time notifications
  useEffect(() => {
    if (!accessToken) return;
    let es;
    try {
      es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(accessToken)}`);
      es.addEventListener('notification', () => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      });
      es.onerror = () => { es.close(); };
    } catch {}
    return () => { if (es) es.close(); };
  }, [accessToken, qc]);

  // Close bell dropdown on outside click
  useEffect(() => {
    const handler = (e) => { if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markAllRead = useCallback(async () => {
    await notificationsApi.markAllRead();
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
  }, [qc]);

  const handleNotifClick = async (notif) => {
    if (!notif.is_read) {
      await notificationsApi.markRead(notif.id);
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    }
    if (notif.ticket_id) {
      navigate(`/tickets/${notif.ticket_id}`);
      setBellOpen(false);
    }
  };

  const pageConfig = {
    '/admin/agents': { description: null, actions: [{ event: 'open-add-agent', icon: UserPlus, label: 'Add Agent' }] },
    '/admin/teams': { description: 'Group agents into teams for ticket routing and workload management', actions: [{ event: 'open-add-team', icon: Users, label: 'New Team' }] },
    '/admin/permission-groups': { description: 'Define role-based access control — what each agent group can see and do', actions: [{ event: 'open-add-permission-group', icon: Shield, label: 'New Group' }] },
    '/tasks': { description: 'Create and track to-do items for your team', actions: [{ event: 'open-add-task', icon: CheckSquare, label: 'New Task' }] },
    '/reports': { description: 'Helpdesk performance overview' },
    '/kb': { description: 'Self-service help articles', actions: [
      { event: 'open-add-category', icon: Plus, label: 'Category', className: 'btn-secondary' },
      { event: 'open-add-article', icon: BookOpen, label: 'Article' },
    ]},
    '/admin/geo-ip': { actions: [{ event: 'geoip-apply', icon: Shield, label: 'Apply Changes' }] },
    '/admin/system-issues': { actions: [{ event: 'open-log-issue', icon: Bug, label: 'Log Issue' }] },
    '/admin/channels/email': { actions: [{ event: 'open-add-email', icon: Mail, label: 'Add Email Account' }] },
  };

  const adminPage = pageConfig[pathname];

  return (
    <header className="h-14 md:h-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 flex items-center px-3 md:pl-4 md:pr-[30px] gap-2 md:gap-4 sticky top-0 z-30">
      {/* Mobile hamburger */}
      <button
        onClick={() => useUiStore.getState().setMobileSidebarOpen(true)}
        className="btn-ghost p-2 md:hidden"
      >
        <MenuIcon className="w-5 h-5" />
      </button>

      <SearchBar />

      {/* Email search — visible only on /mailbox */}
      {pathname === '/mailbox' && (
        <div className="relative flex-1 max-w-[13rem]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search emails..."
            value={mailSearchQuery}
            onChange={(e) => setMailSearchQuery(e.target.value)}
            className="input pl-9 pr-8 py-2 text-sm w-full"
          />
          {mailSearchQuery && (
            <button onClick={() => setMailSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2">
              <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
            </button>
          )}
        </div>
      )}

      {adminPage?.description && (
        <p className="text-sm text-gray-500 dark:text-gray-400 shrink-0 hidden lg:block">{adminPage.description}</p>
      )}

      {pageSubtitle && (
        <p className="text-sm text-gray-500 dark:text-gray-400 shrink-0" dangerouslySetInnerHTML={{ __html: pageSubtitle }} />
      )}

      <div className="ml-auto" />

      <button
        onClick={() => navigate('/tickets/new')}
        className="btn-primary shrink-0 mr-1 md:mr-2"
        title="New Ticket"
      >
        <Plus className="w-4 h-4" />
        <span className="hidden sm:inline">New Ticket</span>
      </button>

      {adminPage?.actions?.map(action => (
        <button
          key={action.event}
          onClick={() => window.dispatchEvent(new CustomEvent(action.event))}
          className={`${action.className || 'btn-primary'} shrink-0 mr-1 md:mr-2 hidden sm:flex`}
        >
          <action.icon className="w-4 h-4" />
          {action.label}
        </button>
      ))}

      {/* Notification bell */}
      <div className="relative" ref={bellRef}>
        <button
          onClick={() => setBellOpen(o => !o)}
          className="btn-ghost p-2 relative"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {bellOpen && (
          <div className="absolute right-0 mt-1 w-80 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xl z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Notifications</h3>
              {unreadCount > 0 && (
                <button onClick={markAllRead} className="text-xs text-blue-500 hover:underline">Mark all read</button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No notifications</p>
              ) : (
                notifications.map(n => (
                  <button
                    key={n.id}
                    onClick={() => handleNotifClick(n)}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-750 border-b border-gray-50 dark:border-gray-700/50 transition-colors ${
                      !n.is_read ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.is_read && <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm truncate ${!n.is_read ? 'font-medium text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'}`}>{n.title}</p>
                        {n.body && <p className="text-xs text-gray-400 truncate mt-0.5">{n.body}</p>}
                        <p className="text-xs text-gray-400 mt-0.5">{timeAgo(n.created_at)}</p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Theme toggle */}
      <button
        onClick={() => setTheme(theme === 'midnight' ? 'light' : 'midnight')}
        className="btn-ghost p-2"
        title={theme === 'midnight' ? 'Switch to Light' : 'Switch to Midnight'}
      >
        {theme === 'midnight' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>

      {/* Agent menu */}
      <Menu as="div" className="relative">
        <Menu.Button className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
          <div className="relative">
            <div className="w-8 h-8 bg-blue-100 dark:bg-blue-600 rounded-full flex items-center justify-center text-blue-700 dark:text-white text-sm font-semibold">
              {getInitials(agent?.displayName)}
            </div>
            <PresenceDot
              presence={agent?.presence || 'online'}
              size="sm"
              className="absolute -bottom-0.5 -right-0.5 ring-2 ring-white dark:ring-gray-800"
            />
          </div>
        </Menu.Button>

        <Transition
          as={Fragment}
          enter="transition ease-out duration-100"
          enterFrom="transform opacity-0 scale-95"
          enterTo="transform opacity-100 scale-100"
          leave="transition ease-in duration-75"
          leaveFrom="transform opacity-100 scale-100"
          leaveTo="transform opacity-0 scale-95"
        >
          <Menu.Items className="absolute right-0 mt-1 w-52 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-lg py-1 z-50 focus:outline-none">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{agent?.displayName}</p>
              <p className="text-xs text-gray-400 truncate">{agent?.email}</p>
            </div>

            <div className="px-3 py-2">
              <p className="text-xs text-gray-400 mb-1 px-1">Status</p>
              {presenceOptions.map(p => (
                <Menu.Item key={p}>
                  {({ active }) => (
                    <button
                      onClick={() => updatePresence.mutate({ id: agent?.id, presence: p })}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm dark:text-gray-300 ${active ? 'bg-gray-50 dark:bg-gray-700' : ''}`}
                    >
                      <PresenceDot presence={p} size="sm" />
                      {PRESENCE_LABELS[p]}
                      {agent?.presence === p && <Check className="ml-auto w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    </button>
                  )}
                </Menu.Item>
              ))}
            </div>

            <div className="border-t border-gray-100 dark:border-gray-700 py-1">
              <Menu.Item>
                {({ active }) => (
                  <button
                    onClick={logout}
                    className={`w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 ${active ? 'bg-red-50 dark:bg-red-900/20' : ''}`}
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                )}
              </Menu.Item>
            </div>
          </Menu.Items>
        </Transition>
      </Menu>
    </header>
  );
}
