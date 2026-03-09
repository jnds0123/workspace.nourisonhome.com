import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import clsx from 'clsx';
import {
  LayoutDashboard, Ticket, User, Building2, Settings,
  ChevronLeft, ChevronRight, Headphones, Users, Phone, Plug,
  CheckSquare, BarChart3, BookOpen, Filter, Zap, MessageSquare, FolderKanban,
  Clock, GitBranch, ChevronDown, ChevronUp, Inbox,
  Shield, AlertTriangle, Shuffle, FileText, List, Star,
  Layers, AlertCircle, Lightbulb, CheckCircle2, Mail,
  ScrollText, Moon, RefreshCw, Globe, Activity, Bug,
  AppWindow, PanelTop, Hash, BarChart, Webhook, Key, FileSearch, Lock, Puzzle, Link2,
  Monitor, Contact, Building, DollarSign, PhoneCall, Voicemail, Radio, GitMerge
} from 'lucide-react';
import { useAuth } from '../../auth/AuthProvider';
import { useUiStore } from '../../store/uiStore';
import { queuesApi } from '../../api/queues';
// NourisonLogo used on LoginPage; sidebar uses styled text wordmark

function getInitials(name) {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0][0].toUpperCase();
}

// ─── Main nav items (top-level, always visible) ────────────────────────────
const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  { path: '/cams', icon: Monitor, label: 'CAMS', newWindow: true },
  { path: '/mailbox', icon: Mail, label: 'Mailbox' },
  { path: '/tickets', icon: Ticket, label: 'All Tickets' },
  { path: '/my-tickets', icon: Headphones, label: 'My Tickets' },
  { path: '/calls', icon: Phone, label: 'Calls', deptOrAdmin: true },
  { path: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { path: '/projects', icon: FolderKanban, label: 'Projects', hideDepts: ['CS Shipping'] },
  { path: '/reports', icon: BarChart3, label: 'Reports', roles: ['supervisor', 'admin', 'super_admin'] },
  { path: '/kb', icon: BookOpen, label: 'Knowledge Base' },
];

// ─── Admin sections — role-based visibility per spreadsheet ──────────────────
// roles: which roles can see this section
const adminSections = [
  {
    label: 'CRM',
    roles: ['agent', 'supervisor', 'admin', 'super_admin'],
    hideDepts: ['CS Shipping'],
    defaultCollapsed: false,
    items: [
      { path: '/crm/contacts', icon: Contact, label: 'Contacts' },
      { path: '/crm/companies', icon: Building, label: 'Companies' },
      { path: '/crm/deals', icon: DollarSign, label: 'Deals' },
    ],
  },
  {
    label: 'Agents',
    roles: ['agent', 'supervisor', 'admin', 'super_admin'],
    defaultCollapsed: false,
    items: [
      { path: '/admin/agents', icon: Users, label: 'Agents', roles: ['supervisor', 'admin', 'super_admin'] },
      { path: '/admin/teams', icon: Users, label: 'Teams', roles: ['supervisor', 'admin', 'super_admin'] },
      { path: '/admin/permission-groups', icon: Shield, label: 'Permission Groups', roles: ['super_admin'] },
      { path: '/admin/system-issues', icon: Bug, label: 'Wish List & Bugs' },
    ],
  },
  {
    label: 'Business Rules',
    roles: ['admin', 'super_admin'],
    defaultCollapsed: true,
    items: [
      { path: '/admin/queues', icon: Filter, label: 'Queues', roles: ['super_admin'] },
      { path: '/admin/automations', icon: GitBranch, label: 'Automations / Triggers' },
      { path: '/admin/slas', icon: Clock, label: 'SLAs' },
      { path: '/admin/escalations', icon: AlertTriangle, label: 'Escalations' },
      { path: '/admin/round-robin', icon: Shuffle, label: 'Round Robin' },
      { path: '/admin/routing', icon: RefreshCw, label: 'Routing Rules' },
      { path: '/admin/macros', icon: Zap, label: 'Macros' },
    ],
  },
  {
    label: 'Ticket Structure',
    roles: ['super_admin'],
    items: [
      { path: '/admin/statuses', icon: Settings, label: 'Ticket Statuses' },
      { path: '/admin/urgency', icon: Settings, label: 'Urgency Levels' },
      { path: '/admin/departments', icon: Building2, label: 'Departments' },
      { path: '/admin/labels', icon: Settings, label: 'Labels' },
      { path: '/admin/fields', icon: Settings, label: 'Custom Fields' },
      { path: '/admin/ticket-templates', icon: FileText, label: 'Ticket Templates' },
      { path: '/admin/ticket-lists', icon: List, label: 'Ticket Lists' },
    ],
  },
  {
    label: 'Features',
    roles: ['super_admin'],
    items: [
      { path: '/admin/snippets', icon: MessageSquare, label: 'Snippets' },
      { path: '/admin/snippet-categories', icon: Layers, label: 'Snippet Categories' },
      { path: '/admin/satisfaction', icon: Star, label: 'Satisfaction (CSAT)' },
      { path: '/admin/problems', icon: AlertCircle, label: 'Problems & Incidents' },
      { path: '/admin/deflection', icon: Lightbulb, label: 'Ticket Deflection' },
      { path: '/admin/approvals', icon: CheckCircle2, label: 'Approvals' },
    ],
  },
  {
    label: 'Workforce',
    roles: ['super_admin'],
    items: [
      { path: '/admin/business-hours', icon: Clock, label: 'Business Hours' },
      { path: '/admin/vacation-sets', icon: Moon, label: 'Vacation & Holidays' },
    ],
  },
  {
    label: 'Apps & Integrations',
    roles: ['super_admin'],
    items: [
      { path: '/admin/channels/email', icon: Mail, label: 'Email Channels' },
      { path: '/admin/integrations', icon: Plug, label: 'Integrations' },
      { path: '/admin/apps', icon: AppWindow, label: 'Installed Apps' },
      { path: '/admin/widgets', icon: PanelTop, label: 'Widgets' },
      { path: '/admin/slack-teams', icon: Hash, label: 'Slack Teams' },
      { path: '/admin/inbound-webhooks', icon: Webhook, label: 'Inbound Webhooks' },
      { path: '/admin/api-keys', icon: Key, label: 'API Keys' },
      { path: '/admin/oauth', icon: Lock, label: 'OAuth / SSO' },
      { path: '/admin/zapier', icon: Puzzle, label: 'Zapier' },
    ],
  },
  {
    label: 'PBX / Phone System',
    roles: ['admin', 'super_admin'],
    defaultCollapsed: true,
    items: [
      { path: '/pbx', icon: PhoneCall, label: 'PBX Dashboard' },
      { path: '/pbx/extensions', icon: Phone, label: 'Extensions', roles: ['super_admin'] },
      { path: '/pbx/queues', icon: Users, label: 'Call Queues', roles: ['super_admin'] },
      { path: '/pbx/ring-groups', icon: Radio, label: 'Ring Groups', roles: ['super_admin'] },
      { path: '/pbx/ivr', icon: GitMerge, label: 'IVR Menus', roles: ['super_admin'] },
      { path: '/pbx/cdr', icon: ScrollText, label: 'Call Records' },
    ],
  },
  {
    label: 'System',
    roles: ['super_admin'],
    items: [
      { path: '/admin/audit-log', icon: ScrollText, label: 'Audit Log' },
      { path: '/admin/system-health', icon: Activity, label: 'System Health' },
      { path: '/admin/geo-ip', icon: Globe, label: 'GeoIP Blocking' },
    ],
  },
];

function QueueItem({ queue, sidebarOpen }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = location.search.includes(`queue=${queue.id}`);

  return (
    <button
      onClick={() => navigate(`/tickets?queue=${queue.id}`)}
      className={clsx(
        'sidebar-link w-full text-left',
        isActive && 'active',
        !sidebarOpen && 'justify-center px-2'
      )}
      title={!sidebarOpen ? queue.name : undefined}
    >
      <Inbox className="w-4 h-4 flex-shrink-0 text-gray-400" />
      {sidebarOpen && (
        <span className="flex-1 truncate">{queue.name}</span>
      )}
      {sidebarOpen && queue.ticket_count > 0 && (
        <span className="ml-auto text-xs font-medium bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-full px-1.5 py-0.5 min-w-[20px] text-center">
          {queue.ticket_count > 99 ? '99+' : queue.ticket_count}
        </span>
      )}
    </button>
  );
}

function AdminSection({ section, sidebarOpen, defaultOpen = false, agentRole, forceCollapsed = false }) {
  const [open, setOpen] = useState(section.defaultCollapsed === false ? true : (forceCollapsed ? false : defaultOpen));
  const location = useLocation();
  const visibleItems = section.items.filter(item => !item.roles || item.roles.includes(agentRole));
  const hasActive = visibleItems.some(item => location.pathname === item.path || location.pathname.startsWith(item.path + '/'));

  if (!visibleItems.length) return null;

  return (
    <>
      {/* Section label */}
      {sidebarOpen && (
        <div className="pt-2 pb-0.5 px-1">
          <button
            onClick={() => setOpen(o => !o)}
            className={clsx(
              'flex items-center gap-1 w-full text-left text-xs font-semibold uppercase tracking-wider transition-colors',
              hasActive ? 'text-blue-400 dark:text-blue-300' : 'text-blue-400/70 hover:text-blue-500 dark:text-blue-400/60 dark:hover:text-blue-300'
            )}
          >
            <span className="flex-1">{section.label}</span>
            {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      )}

      {/* Items */}
      {(open || !sidebarOpen) && visibleItems.map(({ path, icon: Icon, label }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) =>
            clsx('sidebar-link', isActive && 'active', !sidebarOpen && 'justify-center px-2')
          }
          title={!sidebarOpen ? label : undefined}
        >
          <Icon className="w-4 h-4 flex-shrink-0" />
          {sidebarOpen && <span>{label}</span>}
        </NavLink>
      ))}
    </>
  );
}

export function Sidebar({ forceMobileOpen }) {
  const { agent, isAdmin } = useAuth();
  const { sidebarOpen: desktopOpen, toggleSidebar } = useUiStore();
  const sidebarOpen = forceMobileOpen || desktopOpen;
  const location = useLocation();
  const navigate = useNavigate();
  const [queues, setQueues] = useState([]);
  const [queuesOpen, setQueuesOpen] = useState(agent?.role !== 'super_admin');

  useEffect(() => {
    queuesApi.list().then(setQueues).catch(() => {});
  }, []);

  return (
    <aside
      className={clsx(
        'flex flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300 h-screen sticky top-0',
        sidebarOpen ? 'w-64' : 'w-16'
      )}
    >
      {/* Logo */}
      <div className={clsx(
        'flex items-center h-16 border-b border-gray-200 dark:border-gray-700',
        sidebarOpen ? 'px-4 justify-between' : 'justify-center'
      )}>
        {sidebarOpen ? (
          <>
            <button onClick={() => window.location.replace('/')} className="cursor-pointer">
              <img src="/nourison-logo.png" alt="Nourison Home" className="h-[50px] select-none dark:hidden" />
              <img src="/nourison-logo-white.png" alt="Nourison Home" className="h-[50px] select-none hidden dark:block" />
            </button>
            <button
              onClick={toggleSidebar}
              className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 flex-shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            onClick={toggleSidebar}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {/* Main nav items */}
        {navItems
          .filter(item => {
            if (item.roles && !item.roles.includes(agent?.role)) return false;
            if (item.deptOrAdmin && agent?.role !== 'super_admin' && !['Customer Service', 'IT Support'].includes(agent?.departmentName)) return false;
            if (item.hideDepts && agent?.role !== 'super_admin' && item.hideDepts.includes(agent?.departmentName)) return false;
            return true;
          })
          .map(({ path, icon: Icon, label, exact, newWindow }) => (
          newWindow ? (
            <button
              key={path}
              onClick={() => window.open(path, '_blank', 'width=1100,height=750,menubar=no,toolbar=no')}
              className={clsx('sidebar-link w-full text-left', !sidebarOpen && 'justify-center px-2')}
              title={!sidebarOpen ? label : undefined}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {sidebarOpen && <span>{label}</span>}
            </button>
          ) : (
            <NavLink
              key={path}
              to={path}
              end={exact}
              className={({ isActive }) =>
                clsx('sidebar-link', isActive && 'active', !sidebarOpen && 'justify-center px-2')
              }
              title={!sidebarOpen ? label : undefined}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {sidebarOpen && <span>{label}</span>}
            </NavLink>
          )
        ))}

        {/* Queues section — super_admin only */}
        {agent?.role === 'super_admin' && queues.length > 0 && (
          <>
            <div className={clsx('pt-2 pb-0.5', sidebarOpen ? 'px-1' : 'hidden')}>
              <button
                onClick={() => setQueuesOpen(o => !o)}
                className="flex items-center gap-1 w-full text-left text-xs font-semibold uppercase tracking-wider transition-colors text-blue-400/70 hover:text-blue-500 dark:text-blue-400/60 dark:hover:text-blue-300"
              >
                <span className="flex-1 text-left">Queues</span>
                {queuesOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!sidebarOpen && <div className="my-2 border-t border-gray-200 dark:border-gray-700" />}
            {(queuesOpen || !sidebarOpen) && queues.map(queue => (
              <QueueItem key={queue.id} queue={queue} sidebarOpen={sidebarOpen} />
            ))}
          </>
        )}

        {/* Admin sections (role-based visibility) */}
        {adminSections
          .filter(section => section.roles.includes(agent?.role) && !(section.hideDepts && agent?.role !== 'super_admin' && section.hideDepts.includes(agent?.departmentName)))
          .map(section => (
            <AdminSection
              key={section.label}
              section={section}
              sidebarOpen={sidebarOpen}
              defaultOpen={true}
              agentRole={agent?.role}
              forceCollapsed={true}
            />
          ))}
      </nav>

      {/* Agent info */}
      {sidebarOpen && agent && (
        <>
          {agent.departmentName && (
            <div className="px-4 py-1.5">
              <p className="text-xs text-blue-400 font-medium truncate">{agent.departmentName}</p>
            </div>
          )}
          <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 dark:bg-blue-600 rounded-full flex items-center justify-center text-blue-700 dark:text-white text-sm font-semibold flex-shrink-0">
              {getInitials(agent.displayName)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">{agent.displayName}</p>
              <p className="text-xs text-gray-400 capitalize">{agent.role}</p>
            </div>
          </div>
        </div>
        </>
      )}
    </aside>
  );
}
