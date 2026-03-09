import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Phone, PhoneIncoming, PhoneOutgoing, PhoneMissed, PhoneForwarded, PhoneCall, PhoneOff, Headphones, ChevronLeft, ChevronRight, Server, HardDrive, Shield, Calendar, AlertTriangle } from 'lucide-react';
import { callsApi } from '../../api/calls';
import { settingsApi } from '../../api/settings';
import { formatDate } from '../../utils/dateFormat';
import { useUiStore } from '../../store/uiStore';

function DirectionIcon({ direction, status }) {
  if (status === 'missed') return <PhoneMissed className="w-4 h-4 text-red-500" />;
  if (direction === 'outbound') return <PhoneOutgoing className="w-4 h-4 text-blue-500" />;
  if (direction === 'internal') return <PhoneForwarded className="w-4 h-4 text-gray-400" />;
  return <PhoneIncoming className="w-4 h-4 text-green-500" />;
}

function StatusBadge({ status }) {
  const colors = {
    answered: 'bg-green-50 text-green-700',
    missed: 'bg-red-50 text-red-600',
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-500'}`}>
      {status}
    </span>
  );
}

function formatDuration(secs) {
  if (!secs) return '—';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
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
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  return <span className="text-xs font-mono text-gray-500">{m}:{s.toString().padStart(2, '0')}</span>;
}

function LiveStatusCard() {
  const { data, isLoading } = useQuery({
    queryKey: ['3cx-live-status'],
    queryFn: callsApi.getLiveStatus,
    refetchInterval: 1000,
    refetchOnMount: 'always',
  });

  if (isLoading) return <div className="card p-5"><p className="text-sm text-gray-400">Loading live status...</p></div>;
  if (data?.error) return (
    <div className="card overflow-hidden relative">
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
        <div className="text-center opacity-80">
          <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-2" />
          <p className="text-lg font-bold text-red-500">Telephony Service Unavailable</p>
          <p className="text-sm text-gray-400 mt-1">
            {data.error === 'disabled' ? '3CX integration is disabled in settings.' :
             data.error === 'no_credentials' ? '3CX API credentials are not configured.' :
             data.error === 'connection_failed' ? 'Cannot connect to the 3CX server.' :
             'Unable to reach the telephony server.'}
          </p>
          <p className="text-xs text-gray-500 mt-2">Contact your system administrator to resolve this issue.</p>
        </div>
      </div>
      <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
          <Phone className="w-4 h-4" /> Live Status
          <span className="ml-2 px-2 py-0.5 text-[10px] font-medium bg-red-100 text-red-600 rounded">Disconnected</span>
        </h2>
      </div>
      <div className="h-48 bg-gray-50/50 dark:bg-gray-800/30" />
    </div>
  );

  const users = data?.users || [];
  const activeCalls = data?.activeCalls || [];
  const queues = data?.queues || [];
  const trunks = data?.trunks || [];
  const system = data?.system;
  const loggedIn = users.filter(u => u.isRegistered);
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
          <span className="flex items-center gap-1 text-blue-600"><PhoneCall className="w-3.5 h-3.5" /> {activeCalls.length} Active</span>
          <span className="flex items-center gap-1 text-orange-600"><PhoneOff className="w-3.5 h-3.5" /> {data?.queueWaiting || 0} Queued</span>
        </div>
      </div>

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
        {/* Logged In */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Logged In ({loggedIn.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {loggedIn.length === 0 ? <p className="text-xs text-gray-400">No users online</p> : loggedIn.map(u => (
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
            {activeCalls.length === 0 ? <p className="text-xs text-gray-400">No active calls</p> : activeCalls.map((c, i) => (
              <div key={c.id || i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-750 rounded">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">{c.caller || 'Unknown'}</p>
                  <p className="text-[10px] text-gray-400 truncate">→ {c.callee || 'Unknown'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-medium">{c.status || 'Active'}</span>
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
            {queues.length === 0 ? <p className="text-xs text-gray-400">No queues configured</p> : queues.map((q, i) => (
              <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-750 rounded">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900">{q.name}</p>
                  <p className="text-[10px] text-gray-400">Ext {q.number} · {q.strategy}</p>
                </div>
                {q.callsWaiting > 0 ? (
                  <span className="text-xs px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full font-semibold animate-pulse">{q.callsWaiting} waiting</span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-medium">Idle</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Trunks */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">SIP Trunks ({trunksOnline}/{trunks.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {trunks.length === 0 ? <p className="text-xs text-gray-400">No trunks configured</p> : trunks.map((t, i) => (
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

function getPageNumbers(current, total) {
  const pages = [];
  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
  }
  return pages;
}

export function CallLogPanel() {
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const limit = showAll ? 9999 : 6;
  const setPageSubtitle = useUiStore(s => s.setPageSubtitle);

  const { data, isLoading } = useQuery({
    queryKey: ['call-history', showAll ? 'all' : page, limit],
    queryFn: () => callsApi.getHistory({ page: showAll ? 1 : page, limit }),
    refetchOnMount: 'always',
    staleTime: 0,
    refetchInterval: 30000,
  });

  const { data: cxStatus } = useQuery({
    queryKey: ['3cx-status'],
    queryFn: settingsApi.get3cxStatus,
    refetchInterval: 30000,
    refetchOnMount: 'always',
  });

  const calls = data?.data || [];
  const meta = data?.meta;

  // Show total calls + connection status in topbar
  useEffect(() => {
    const parts = [];
    if (meta) parts.push(`${meta.total} total calls`);
    if (cxStatus?.label) {
      const color = cxStatus.status === 'connected' ? '#16a34a' : cxStatus.status === 'disconnected' ? '#ef4444' : '#f97316';
      parts.push(`<span style="color:${color}">● ${cxStatus.label}</span>`);
    }
    setPageSubtitle(parts.length ? parts.join(' &nbsp;·&nbsp; ') : null);
    return () => setPageSubtitle(null);
  }, [meta, cxStatus, setPageSubtitle]);

  const pageNumbers = meta ? getPageNumbers(meta.page, meta.totalPages) : [];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <LiveStatusCard />

      <div className="card overflow-hidden mt-6">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Loading calls…</div>
        ) : data?.error ? (
          <div className="p-8 text-center">
            <Phone className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-500">
              {data.error === 'disabled' ? '3CX integration is disabled' :
               data.error === 'no_credentials' ? 'API credentials not configured' :
               'Unable to load call history'}
            </p>
          </div>
        ) : calls.length === 0 ? (
          <div className="p-8 text-center">
            <Phone className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-500">No calls recorded yet.</p>
          </div>
        ) : (
          <>
            <div className={showAll ? 'max-h-[70vh] overflow-y-auto' : 'overflow-x-auto'}>
              <table className="w-full">
                <thead className={showAll ? 'sticky top-0 z-10 bg-white dark:bg-gray-800' : ''}>
                  <tr>
                    <th className="table-th w-8"></th>
                    <th className="table-th">Time</th>
                    <th className="table-th">From</th>
                    <th className="table-th">To</th>
                    <th className="table-th hidden md:table-cell">Duration</th>
                    <th className="table-th">Status</th>
                    <th className="table-th hidden lg:table-cell">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {calls.map((call) => (
                    <tr key={call.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 group">
                      <td className="table-td">
                        <DirectionIcon direction={call.direction} status={call.status} />
                      </td>
                      <td className="table-td text-xs text-gray-500 whitespace-nowrap">
                        {formatDate(call.startTime)}
                      </td>
                      <td className="table-td">
                        <div>
                          <p className="text-sm text-gray-700 dark:text-gray-300">{call.srcName || call.srcNumber}</p>
                          {call.srcName && (
                            <p className="text-[10px] text-gray-400 font-mono">{call.srcNumber}</p>
                          )}
                        </div>
                      </td>
                      <td className="table-td">
                        <div>
                          <p className="text-sm text-gray-700 dark:text-gray-300">{call.dstName || call.dstNumber}</p>
                          {call.dstName && (
                            <p className="text-[10px] text-gray-400 font-mono">{call.dstNumber}</p>
                          )}
                        </div>
                      </td>
                      <td className="table-td hidden md:table-cell text-gray-500 text-sm font-mono">
                        {formatDuration(call.duration)}
                      </td>
                      <td className="table-td">
                        <StatusBadge status={call.status} />
                      </td>
                      <td className="table-td hidden lg:table-cell">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                          call.isInternal ? 'bg-gray-100 text-gray-600' :
                          call.direction === 'inbound' ? 'bg-blue-50 text-blue-700' :
                          'bg-purple-50 text-purple-700'
                        }`}>
                          {call.isInternal ? 'Internal' : call.direction === 'inbound' ? 'Inbound' : 'Outbound'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {meta && (
              <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  {showAll
                    ? `Showing all ${meta.total} calls`
                    : `${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total}`
                  }
                </p>
                <div className="flex items-center gap-1">
                  {!showAll && meta.totalPages > 1 && (
                    <>
                      <button
                        disabled={!meta.hasPrevPage}
                        onClick={() => setPage(p => p - 1)}
                        className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:pointer-events-none"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {pageNumbers.map((p, i) =>
                        p === '...' ? (
                          <span key={`dot-${i}`} className="px-1 text-gray-400 text-sm">…</span>
                        ) : (
                          <button
                            key={p}
                            onClick={() => setPage(p)}
                            className={`min-w-[32px] px-2 py-1 text-sm rounded font-medium ${
                              p === meta.page
                                ? 'bg-blue-600 text-white'
                                : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}
                      <button
                        disabled={!meta.hasNextPage}
                        onClick={() => setPage(p => p + 1)}
                        className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:pointer-events-none"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <span className="mx-2 text-gray-300 dark:text-gray-600">|</span>
                    </>
                  )}
                  <button
                    onClick={() => { setShowAll(!showAll); setPage(1); }}
                    className={`px-3 py-1 text-sm rounded font-medium ${
                      showAll
                        ? 'bg-blue-600 text-white'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {showAll ? 'Paginate' : 'Show All'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
