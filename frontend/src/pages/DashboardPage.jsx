import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ticket, AlertCircle, Users, CheckCircle, TrendingUp, Phone, PhoneCall, PhoneOff, Headphones, Shield, HardDrive, Server, Calendar } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useDashboardStats } from '../hooks/useStats';
import { PresenceDot } from '../components/shared/PresenceDot';
import { PageLoader } from '../components/shared/LoadingSpinner';
import { useAuth } from '../auth/AuthProvider';
import { callsApi } from '../api/calls';

function StatCard({ label, value, icon: Icon, color, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`card p-5 flex items-center gap-4 hover:shadow-md transition-shadow ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value ?? '—'}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </button>
  );
}

function StatusBadge3cx({ status }) {
  const colors = {
    Available: 'bg-green-100 text-green-700',
    Away: 'bg-yellow-100 text-yellow-700',
    DND: 'bg-red-100 text-red-700',
    Busy: 'bg-red-100 text-red-700',
    Lunch: 'bg-orange-100 text-orange-700',
  };
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${colors[status] || 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}

function formatDuration(secs) {
  if (!secs || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function LiveCallDuration({ establishedAt, serverNow }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!establishedAt) return;
    const offset = serverNow ? (Date.now() - new Date(serverNow).getTime()) : 0;
    const update = () => {
      const secs = Math.round((Date.now() - new Date(establishedAt).getTime() - offset) / 1000);
      setElapsed(Math.max(0, secs));
    };
    update();
    const iv = setInterval(update, 1000);
    return () => clearInterval(iv);
  }, [establishedAt, serverNow]);

  return <span className="text-xs font-mono text-gray-500">{formatDuration(elapsed)}</span>;
}

function CxLiveCard() {
  const { data, isLoading } = useQuery({
    queryKey: ['3cx-live-status'],
    queryFn: callsApi.getLiveStatus,
    refetchInterval: 5000,
  });

  if (isLoading) return <div className="card p-5"><p className="text-sm text-gray-400">Loading 3CX status...</p></div>;

  if (data?.error) {
    return (
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
          <Phone className="w-4 h-4" /> 3CX Telephony
        </h2>
        <p className="text-sm text-gray-400">
          {data.error === 'disabled' ? '3CX integration is disabled' :
           data.error === 'no_credentials' ? 'API credentials not configured — go to Admin > Integrations > Telephony' :
           data.message || 'Unable to connect to 3CX'}
        </p>
      </div>
    );
  }

  const users = data?.users || [];
  const activeCalls = data?.activeCalls || [];
  const queues = data?.queues || [];
  const trunks = data?.trunks || [];
  const system = data?.system;

  const loggedIn = users.filter(u => u.isRegistered);
  const onCall = activeCalls.length;
  const totalQueueWaiting = data?.queueWaiting || 0;
  const trunksOnline = trunks.filter(t => t.isOnline).length;

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <Phone className="w-4 h-4" /> Live Status
          {system && <span className="text-[10px] text-gray-400 font-normal">v{system.version}</span>}
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1 text-green-600"><Headphones className="w-3.5 h-3.5" /> {loggedIn.length} Online</span>
          <span className="flex items-center gap-1 text-blue-600"><PhoneCall className="w-3.5 h-3.5" /> {onCall} Active</span>
          <span className="flex items-center gap-1 text-orange-600"><PhoneOff className="w-3.5 h-3.5" /> {totalQueueWaiting} Queued</span>
        </div>
      </div>

      {/* System Health Bar */}
      {system && (
        <div className="px-5 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700 flex items-center gap-6 text-xs overflow-x-auto">
          <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
            <Server className="w-3.5 h-3.5" />
            Trunks: <strong className={trunksOnline === trunks.length ? 'text-green-600' : 'text-red-600'}>{trunksOnline}/{trunks.length}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
            <Headphones className="w-3.5 h-3.5" />
            Extensions: <strong>{system.extensionsRegistered}/{system.extensionsTotal}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
            <PhoneCall className="w-3.5 h-3.5" />
            Max Calls: <strong>{system.maxSimCalls}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
            <HardDrive className="w-3.5 h-3.5" />
            Disk: <strong className={system.diskUsagePercent > 80 ? 'text-red-600' : 'text-green-600'}>{system.diskUsagePercent}%</strong>
          </span>
          <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5" />
            License: <strong className={system.licenseActive ? 'text-green-600' : 'text-red-600'}>
              {system.licenseExpiry ? new Date(system.licenseExpiry).toLocaleDateString() : 'N/A'}
            </strong>
          </span>
          {system.lastBackup && (
            <span className="flex items-center gap-1.5 text-gray-600 whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5" />
              Backup: <strong>{new Date(system.lastBackup).toLocaleDateString()}</strong>
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-gray-100">
        {/* Logged In Users */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Logged In ({loggedIn.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {loggedIn.length === 0 ? (
              <p className="text-xs text-gray-400">No users online</p>
            ) : loggedIn.map(u => (
              <div key={u.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 text-[10px] font-semibold">
                    {u.name?.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm text-gray-900 leading-none">{u.name}</p>
                    <p className="text-[10px] text-gray-400">Ext {u.extension}</p>
                  </div>
                </div>
                <StatusBadge3cx status={u.status} />
              </div>
            ))}
          </div>
        </div>

        {/* Active Calls */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Active Calls ({activeCalls.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {activeCalls.length === 0 ? (
              <p className="text-xs text-gray-400">No active calls</p>
            ) : activeCalls.map((c, i) => (
              <div key={c.id || i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-750 rounded">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">{c.caller || 'Unknown'}</p>
                  <p className="text-[10px] text-gray-400 truncate">→ {c.callee || 'Unknown'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-medium">
                    {c.status || 'Active'}
                  </span>
                  <LiveCallDuration establishedAt={c.establishedAt} serverNow={c.serverNow} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Queues */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Queues ({queues.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {queues.length === 0 ? (
              <p className="text-xs text-gray-400">No queues configured</p>
            ) : queues.map((q, i) => (
              <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-750 rounded">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900">{q.name}</p>
                  <p className="text-[10px] text-gray-400">Ext {q.number} · {q.strategy}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {q.callsWaiting > 0 ? (
                    <span className="text-xs px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full font-semibold animate-pulse">
                      {q.callsWaiting} waiting
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-medium">Idle</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Trunks */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">SIP Trunks ({trunksOnline}/{trunks.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {trunks.length === 0 ? (
              <p className="text-xs text-gray-400">No trunks configured</p>
            ) : trunks.map((t, i) => (
              <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-750 rounded">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${t.isOnline ? 'bg-green-500' : 'bg-red-500'}`} />
                  <div>
                    <p className="text-sm text-gray-900">{t.name}</p>
                    <p className="text-[10px] text-gray-400">Max {t.maxCalls} calls</p>
                  </div>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${t.isOnline ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {t.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { agent } = useAuth();
  const { data, isLoading } = useDashboardStats();
  const navigate = useNavigate();

  if (isLoading) return <PageLoader />;

  const today = data?.today || {};

  return (
    <div className="p-3 md:p-6 max-w-7xl mx-auto space-y-4 md:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          Good {getGreeting()}, {agent?.displayName?.split(' ')[0]}
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">Here's what's happening in IT Support today.</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Open Tickets"
          value={today.open_total}
          icon={Ticket}
          color="bg-blue-500"
          onClick={() => navigate('/tickets?status=1')}
        />
        <StatCard
          label="Created Today"
          value={today.created_today}
          icon={TrendingUp}
          color="bg-purple-500"
        />
        <StatCard
          label="Resolved Today"
          value={today.resolved_today}
          icon={CheckCircle}
          color="bg-green-500"
        />
        <StatCard
          label="Unassigned"
          value={today.unassigned_count}
          icon={AlertCircle}
          color="bg-orange-500"
          onClick={() => navigate('/tickets?assigned_agent_id=unassigned')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Status breakdown */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Tickets by Status</h2>
          <div className="space-y-2">
            {data?.statusCounts?.filter(s => !s.is_resolved).map(s => (
              <button
                key={s.id}
                onClick={() => navigate(`/tickets?status=${s.id}`)}
                className="w-full flex items-center gap-3 group hover:bg-gray-50 px-2 py-1.5 rounded-lg -mx-2"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-sm text-gray-700 flex-1 text-left group-hover:text-gray-900">{s.name}</span>
                <span className="text-sm font-semibold text-gray-900">{s.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Urgency breakdown */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Open by Urgency</h2>
          <div className="space-y-2">
            {data?.urgencyCounts?.map(u => (
              <button
                key={u.id}
                onClick={() => navigate(`/tickets?urgency=${u.id}`)}
                className="w-full flex items-center gap-3 group hover:bg-gray-50 px-2 py-1.5 rounded-lg -mx-2"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: u.color }}
                />
                <span className="text-sm text-gray-700 flex-1 text-left group-hover:text-gray-900">{u.name}</span>
                <span className="text-sm font-semibold text-gray-900">{u.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Department agents */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4" />
            My Team ({data?.onlineAgents?.filter(a => a.presence !== 'offline').length || 0})
          </h2>
          <div className="space-y-2">
            {(() => {
              const online = data?.onlineAgents?.filter(a => a.presence !== 'offline') || [];
              if (online.length === 0) return <p className="text-sm text-gray-400">No agents online</p>;
              return online.map(a => {
                const parts = a.display_name?.trim().split(/\s+/) || [];
                const initials = parts.length >= 2
                  ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                  : (parts[0]?.[0] || '').toUpperCase();
                return (
                  <div key={a.id} className="flex items-center gap-2.5">
                    <div className="relative">
                      <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 text-xs font-semibold">
                        {initials}
                      </div>
                      <PresenceDot
                        presence={a.presence}
                        size="sm"
                        className="absolute -bottom-0.5 -right-0.5 ring-1 ring-white"
                      />
                    </div>
                    <div>
                      <p className="text-sm text-gray-900 leading-none">{a.display_name}</p>
                      <p className="text-xs text-gray-400 mt-0.5 capitalize">{a.presence}</p>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      </div>

      {/* 3CX Live Status — only for Customer Service & IT Support */}
      {['Customer Service', 'IT Support'].includes(agent?.departmentName) && <CxLiveCard />}
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}
