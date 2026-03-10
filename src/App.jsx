import { useState, useEffect, useCallback } from 'react'
import { useAuth } from './auth/AuthContext'
import Login from './pages/Login'
import KnowledgeBase from './pages/KnowledgeBase'
import Dialer from './components/Dialer'
import FusionAdmin from './pages/FusionAdmin'
import UserManagement from './pages/UserManagement'
import CallHistory from './pages/CallHistory'
import OutboundRules from './pages/OutboundRules'
import ConferenceBridge from './pages/ConferenceBridge'
import UserProfile from './components/UserProfile'
import { KB_ARTICLES, KB_CATEGORIES } from './data/kbArticles'
import './App.css'

const KB_TOPIC_COUNT = [...new Set(KB_ARTICLES.flatMap(a => a.tags))].length

const NAV_CATEGORIES = [
  { key: 'telephony', label: 'Telephony Services', icon: 'fa-phone-volume', items: [
    { name: 'Users',                icon: 'fa-users' },
    { name: 'Call Routing',         icon: 'fa-headset' },
    { name: 'Inbound Rules',       icon: 'fa-arrow-right-to-bracket' },
    { name: 'Outbound Rules',      icon: 'fa-route' },
    { name: 'Call History',         icon: 'fa-clock-rotate-left' },
    { name: 'Conference Bridge',   icon: 'fa-users-between-lines' },
    { name: 'Call Reporting',         icon: 'fa-chart-line' },
    { name: 'Call Recordings',       icon: 'fa-record-vinyl' },
    { name: 'Carrier Connections',  icon: 'fa-tower-cell' },
  ]},
  { key: 'callcenter', label: 'Call Center Workforce', icon: 'fa-headphones-simple', items: [
    { name: 'Queues',               icon: 'fa-layer-group' },
    { name: 'Agents',               icon: 'fa-user-gear' },
    { name: 'Wallboard',            icon: 'fa-tv' },
    { name: 'Schedules',            icon: 'fa-calendar-days' },
    { name: 'CC Recordings',        icon: 'fa-record-vinyl' },
  ]},
  { key: 'finance', label: 'Financial Services', icon: 'fa-coins', items: [
    { name: 'Invoicing',            icon: 'fa-file-invoice-dollar' },
    { name: 'Payments',             icon: 'fa-credit-card' },
    { name: 'Billing Plans',        icon: 'fa-receipt' },
  ]},
  { key: 'company', label: 'Company Settings', icon: 'fa-building', items: [
    { name: 'Company Profile',     icon: 'fa-address-card' },
    { name: 'Departments',         icon: 'fa-sitemap' },
    { name: 'Locations',           icon: 'fa-location-dot' },
  ]},
  { key: 'system', label: 'System Settings', icon: 'fa-gears', items: [
    { name: 'General',             icon: 'fa-sliders' },
    { name: 'Security',            icon: 'fa-shield-halved' },
    { name: 'Integrations',        icon: 'fa-puzzle-piece' },
    { name: 'Login Module',         icon: 'fa-right-to-bracket' },
  ]},
  { key: 'website', label: 'Website Settings', icon: 'fa-globe', items: [
    { name: 'Pages',               icon: 'fa-file-lines' },
    { name: 'Themes',              icon: 'fa-palette' },
    { name: 'Menus',               icon: 'fa-bars' },
  ]},
]

const NAV_TOP = [
  { name: 'Dashboard', icon: 'fa-gauge' },
]

const NAV_BOTTOM = [
  { name: 'Telephony Mockup', icon: 'fa-phone-volume' },
  { name: 'Knowledge Base',   icon: 'fa-book-open' },
]


const SYNC_URL = '/pbx/app/workspace/user_api.php'
const SYNC_TOKEN = 'ws-fusion-2026-token'

const AVATAR_COLORS = ['#6366f1','#8b5cf6','#f59e0b','#06b6d4','#10b981','#ef4444','#ec4899','#f97316','#14b8a6','#4f46e5']
function avatarColor(name) { let h = 0; for (let i = 0; i < (name||'').length; i++) h = name.charCodeAt(i) + ((h << 5) - h); return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length] }
function initials(name) { return (name || '?').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() }

const PROVIDER_ICONS = {
  m365:    'fa-brands fa-microsoft',
  hotmail: 'fa-brands fa-microsoft',
  google:  'fa-brands fa-google',
  yahoo:   'fa-brands fa-yahoo',
  apple:   'fa-brands fa-apple',
}

function DashboardHome({ user }) {
  const firstName = user?.name?.split(' ')[0] || 'User'
  const [live, setLive] = useState(null)
  const [liveErr, setLiveErr] = useState(false)

  const fetchLive = useCallback(() => {
    fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: SYNC_TOKEN, action: 'live_status' }) })
      .then(r => r.json())
      .then(d => { if (d.ok) { setLive(d); setLiveErr(false) } })
      .catch(() => setLiveErr(true))
  }, [])

  // TESTING: 2000ms polling (change to 5000 for production)
  useEffect(() => { fetchLive(); const id = setInterval(fetchLive, 2000); return () => clearInterval(id) }, [fetchLive])

  // Build logged-in list: join registrations with extensions
  const extMap = {}
  ;(live?.extensions || []).forEach(e => { extMap[e.extension] = e })
  const loggedIn = (live?.registrations || []).map(r => {
    const ext = extMap[r.reg_user] || {}
    const name = ext.effective_caller_id_name || r.reg_user
    return { ext: r.reg_user, name, agent: r.user_agent, status: ext.user_status || 'available' }
  })

  // Call pairs (caller → callee, paired server-side by call_uuid)
  const callPairs = live?.call_pairs || []

  // Build set of extensions currently on a call
  const busyExts = new Set()
  callPairs.forEach(cp => {
    if (cp.caller_ext) busyExts.add(String(cp.caller_ext))
    if (cp.callee_ext) busyExts.add(String(cp.callee_ext))
  })

  const gateways = live?.gateways || []
  const queues = live?.queues || []
  const sys = live?.system || {}
  const regCount = live?.registrations_count || 0
  const extTotal = live?.extensions_total || 0
  const gwOnline = live?.gateways_online || 0
  const gwTotal = live?.gateways_total || 0
  const activeCalls = live?.active_calls || 0
  const queuedTotal = live?.queued_total || 0
  const fsVer = (sys.fs_version || '').replace(/FreeSWITCH Version /,'').split(' ')[0] || ''

  const greet = (() => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' })()

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <h1>{greet}, {firstName}</h1>
        <p>Here&apos;s what&apos;s happening in IT Support today.</p>
      </div>
      {/* ── Live Status Card ── */}
      <div className="card live-card">
        <div className="live-top">
          <div className="live-title">
            <i className="fa-solid fa-phone-volume" />
            <span>Live Status</span>
            {fsVer && <span className="version">{fsVer}</span>}
            {liveErr && <span className="version" style={{ color: '#ef4444' }}><i className="fa-solid fa-triangle-exclamation" /> offline</span>}
          </div>
          <div className="live-badges">
            <span className="lbadge green"><i className="fa-solid fa-headset" /> {regCount} Online</span>
            <span className="lbadge"><i className="fa-solid fa-phone" /> {activeCalls} Active</span>
            <span className="lbadge"><i className="fa-solid fa-layer-group" /> {queuedTotal} Queued</span>
          </div>
        </div>
        <div className="live-meta">
          <span><i className="fa-solid fa-network-wired" /> Trunks: <b>{gwOnline}/{gwTotal}</b></span>
          <span><i className="fa-solid fa-phone-volume" /> Extensions: <b>{regCount}/{extTotal}</b></span>
          <span><i className="fa-solid fa-headset" /> Calls In: <b>{sys.calls_in || 0}</b></span>
          <span><i className="fa-solid fa-phone-flip" /> Calls Out: <b>{sys.calls_out || 0}</b></span>
          <span><i className="fa-solid fa-hard-drive" /> Disk: <b className={sys.disk_pct > 80 ? 'warn' : ''}>{sys.disk_pct || 0}%</b></span>
        </div>
        <div className="live-grid">
          {/* LOGGED IN */}
          <div className="live-panel">
            <div className="live-panel-title">LOGGED IN ({loggedIn.length})</div>
            {loggedIn.length === 0 && <span className="live-empty">No extensions registered</span>}
            {loggedIn.map(u => (
              <div className="live-row" key={u.ext}>
                <div className="avatar avatar-xs" style={{ background: avatarColor(u.name) }}>{initials(u.name)}</div>
                <div className="live-row-info">
                  <span className="live-row-name">{u.name}</span>
                  <span className="live-row-sub">Ext {u.ext}</span>
                </div>
                {busyExts.has(String(u.ext))
                  ? <span className="badge-busy"><i className="fa-solid fa-phone" style={{ fontSize: 10, marginRight: 4 }} />On a Call</span>
                  : u.status === 'busy'
                    ? <span className="badge-status-busy">Busy</span>
                    : u.status === 'break'
                      ? <span className="badge-status-break">On Break</span>
                      : u.status === 'dnd'
                        ? <span className="badge-status-dnd">DND</span>
                        : <span className="badge-avail">Available</span>}
              </div>
            ))}
          </div>

          {/* ACTIVE CALLS */}
          <div className="live-panel">
            <div className="live-panel-title">ACTIVE CALLS ({activeCalls})</div>
            {callPairs.length === 0 && <span className="live-empty">No active calls</span>}
            {callPairs.map((cp, i) => {
              const dur = cp.created_epoch ? Math.floor(Date.now() / 1000) - cp.created_epoch : 0
              const hh = String(Math.floor(dur / 3600)).padStart(2, '0')
              const mm = String(Math.floor((dur % 3600) / 60)).padStart(2, '0')
              const ss = String(dur % 60).padStart(2, '0')
              return (
                <div className="live-row" key={cp.call_uuid || i}>
                  <i className="fa-solid fa-phone" style={{ color: '#22c55e', fontSize: 13 }} />
                  <div className="live-row-info">
                    <span className="live-row-name">{cp.caller_name} <i className="fa-solid fa-arrow-right" style={{ fontSize: 10, margin: '0 4px', opacity: 0.5 }} /> {cp.callee_name}</span>
                    <span className="live-row-sub">{cp.caller_ext} <i className="fa-solid fa-arrow-right" style={{ fontSize: 8, margin: '0 3px', opacity: 0.4 }} /> {cp.callee_ext} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Duration: {hh}:{mm}:{ss})</span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* QUEUES */}
          <div className="live-panel">
            <div className="live-panel-title">QUEUES ({queues.length})</div>
            {queues.length === 0 && <span className="live-empty">No queues configured</span>}
            {queues.map(q => (
              <div className="live-row" key={q.call_center_queue_uuid}>
                <div className="live-row-info">
                  <span className="live-row-name">{(q.queue_name || '').replace(/@.*$/, '')}</span>
                  <span className="live-row-sub">Ext {q.queue_extension} - {q.queue_strategy?.replace(/-/g,' ')}</span>
                </div>
                <span className={q.waiting > 0 ? 'badge-online' : 'badge-idle'}>{q.waiting > 0 ? `${q.waiting} waiting` : 'Idle'}</span>
              </div>
            ))}
          </div>

          {/* SIP TRUNKS */}
          <div className="live-panel">
            <div className="live-panel-title">SIP TRUNKS ({gwOnline}/{gwTotal})</div>
            {gateways.length === 0 && <span className="live-empty">No gateways configured</span>}
            {gateways.map(gw => {
              const online = gw.state === 'REGED' || gw.state === 'NOREG'
              return (
                <div className="live-row" key={gw.gateway_uuid}>
                  <i className={`fa-solid fa-circle ${online ? 'trunk-online' : 'trunk-offline'}`} />
                  <div className="live-row-info">
                    <span className="live-row-name">{gw.gateway}</span>
                    <span className="live-row-sub">{gw.channels ? `${gw.channels} channels` : 'No limit set'}</span>
                  </div>
                  <span className={online ? 'badge-online' : 'badge-offline'}>{online ? 'Online' : gw.state || 'Offline'}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function Dashboard() {
  const { user, logout } = useAuth()
  const [theme,     setTheme]     = useState('dark')
  const [collapsed, setCollapsed] = useState(false)
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [showProfile, setShowProfile] = useState(false)
  const [catOpen, setCatOpen] = useState({ telephony: false, callcenter: false, finance: false, company: false, website: false, erp: false, system: false })

  const initials = user?.name
    ? user.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
    : 'WA'

  return (
    <div className="app-shell" data-theme={theme}>

      {/* ── Sidebar ── */}
      <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        <div className="sidebar-header">
          {!collapsed && (
            <div className="logo">
              <span className="logo-main">Telecom ERP</span>
              <span className="logo-sub">Complete Solutions</span>
            </div>
          )}
          <button className="collapse-btn" onClick={() => setCollapsed(c => !c)}>
            <i className={`fa-solid ${collapsed ? 'fa-chevron-right' : 'fa-chevron-left'}`} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_TOP.map(item => (
            <button
              key={item.name}
              className={`nav-item${activeNav === item.name ? ' active' : ''}`}
              onClick={() => setActiveNav(item.name)}
              title={collapsed ? item.name : ''}
            >
              <i className={`fa-solid ${item.icon}`} />
              {!collapsed && <span>{item.name}</span>}
            </button>
          ))}

          {NAV_CATEGORIES.map(cat => (
            <div key={cat.key} className="nav-cat-group">
              <button
                className={`nav-category${catOpen[cat.key] ? ' open' : ''}`}
                onClick={() => setCatOpen(prev => ({ ...prev, [cat.key]: !prev[cat.key] }))}
                title={collapsed ? cat.label : ''}
              >
                {!collapsed ? (
                  <>
                    <span className="nav-category-label">{cat.label}</span>
                    <i className={`fa-solid fa-chevron-down nav-category-arrow${catOpen[cat.key] ? ' open' : ''}`} />
                  </>
                ) : (
                  <i className={`fa-solid ${cat.icon}`} />
                )}
              </button>
              {(catOpen[cat.key] || collapsed) && cat.items.map(item => (
                <button
                  key={item.name}
                  className={`nav-item nav-item-child${activeNav === item.name ? ' active' : ''}`}
                  onClick={() => setActiveNav(item.name)}
                  title={collapsed ? item.name : ''}
                >
                  <i className={`fa-solid ${item.icon}`} />
                  {!collapsed && <span>{item.name}</span>}
                </button>
              ))}
            </div>
          ))}

          {/* ERP Module Activations */}
          <div className="nav-cat-group">
            <button
              className={`nav-category${catOpen.erp ? ' open' : ''}`}
              onClick={() => setCatOpen(prev => ({ ...prev, erp: !prev.erp }))}
              title={collapsed ? 'ERP Module Activations' : ''}
            >
              {!collapsed ? (
                <>
                  <span className="nav-category-label">ERP Module Activations</span>
                  <i className={`fa-solid fa-chevron-down nav-category-arrow${catOpen.erp ? ' open' : ''}`} />
                </>
              ) : (
                <i className="fa-solid fa-cubes" />
              )}
            </button>
            {(catOpen.erp || collapsed) && [
              { name: 'Active Modules', icon: 'fa-cube' },
              { name: 'Licensing',      icon: 'fa-key' },
              { name: 'Module Store',   icon: 'fa-store' },
            ].map(item => (
              <button
                key={item.name}
                className={`nav-item nav-item-child${activeNav === item.name ? ' active' : ''}`}
                onClick={() => setActiveNav(item.name)}
                title={collapsed ? item.name : ''}
              >
                <i className={`fa-solid ${item.icon}`} />
                {!collapsed && <span>{item.name}</span>}
              </button>
            ))}
          </div>

          {NAV_BOTTOM.map(item => (
            <button
              key={item.name}
              className={`nav-item${activeNav === item.name ? ' active' : ''}`}
              onClick={() => setActiveNav(item.name)}
              title={collapsed ? item.name : ''}
            >
              <i className={`fa-solid ${item.icon}`} />
              {!collapsed && <span>{item.name}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user" onClick={() => setShowProfile(true)} style={{ cursor: 'pointer' }}>
            <div className="avatar" style={{ background: '#4f46e5' }}>{initials}</div>
            {!collapsed && (
              <div className="sidebar-user-info">
                <span className="sidebar-user-name">{user?.name || 'User'}</span>
                <span className="sidebar-user-role" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <i className={PROVIDER_ICONS[user?.provider] || 'fa-solid fa-user'} style={{ fontSize: 10 }} />
                  {user?.role || 'user'}
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <button className="nav-item" onClick={logout} style={{ color: '#ef4444', marginTop: 4 }}>
              <i className="fa-solid fa-right-from-bracket" />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="main-wrap">

        {/* Topbar */}
        <header className="topbar">
          <div className="search-wrap">
            <i className="fa-solid fa-magnifying-glass search-icon" />
            <input className="search-input" type="text" placeholder="Search articles, tags, topics…" />
          </div>
          <span className="topbar-tagline">Documentation, guides, and technical references for the Workspace Management System.</span>
          <div className="topbar-right">
            <div className="kb-topbar-stats">
              <span><i className="fa-solid fa-file-lines" /> {KB_ARTICLES.length} Articles</span>
              <span><i className="fa-solid fa-layer-group" /> {KB_CATEGORIES.length} Categories</span>
              <span><i className="fa-solid fa-tags" /> {KB_TOPIC_COUNT} Topics</span>
            </div>
            <button className="icon-btn">
              <i className="fa-regular fa-bell" />
            </button>
            <button className="icon-btn" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}>
              <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`} />
            </button>
            {user?.avatar
              ? <img src={user.avatar} className="avatar topbar-avatar" alt={user.name} onClick={() => setShowProfile(true)} style={{ cursor: 'pointer' }} />
              : <div className="avatar topbar-avatar" style={{ background: '#4f46e5', cursor: 'pointer' }} onClick={() => setShowProfile(true)}>{initials}</div>
            }
          </div>
        </header>

        {/* Content */}
        <main className={`content${activeNav === 'Knowledge Base' || activeNav === 'Telephony Mockup' ? ' content-full' : ''}`}>

          {activeNav === 'Dashboard'            && <DashboardHome user={user} />}
          {activeNav === 'Users'                 && <UserManagement view="users" />}
          {activeNav === 'Carrier Connections'   && <UserManagement view="carriers" />}
          {activeNav === 'Call Routing'          && <UserManagement view="routing" />}
          {activeNav === 'Inbound Rules'         && <UserManagement view="inbound" />}
          {activeNav === 'Outbound Rules'        && <OutboundRules />}
          {activeNav === 'Call History'           && <CallHistory />}
          {activeNav === 'Conference Bridge'      && <ConferenceBridge />}
          {activeNav === 'Telephony Mockup'      && <FusionAdmin theme={theme} />}
          {activeNav === 'Knowledge Base'         && <KnowledgeBase theme={theme} />}

        </main>
      </div>

      <Dialer />
      {showProfile && <UserProfile onClose={() => setShowProfile(false)} />}

    </div>
  )
}

export default function App() {
  const { user } = useAuth()
  return user ? <Dashboard /> : <Login />
}
