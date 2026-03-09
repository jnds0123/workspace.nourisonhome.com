import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, TrendingUp, Clock, Users, ChevronLeft, ChevronRight } from 'lucide-react';
import { statsApi } from '../api/stats';
import { agentsApi } from '../api/agents';
import { queryKeys } from '../utils/queryKeys';
import { PageLoader } from '../components/shared/LoadingSpinner';

const AGENT_PAGE_SIZE = 10;

function StatCard({ label, value, icon: Icon, color = 'blue' }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
    green: 'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-400',
    yellow: 'bg-yellow-50 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
  };
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors[color]}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{value ?? '—'}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </div>
  );
}

function SimpleBar({ label, value, max, color }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-gray-600 dark:text-gray-300 w-32 truncate flex-shrink-0">{label}</span>
      <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-2">
        <div className="h-2 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color || '#3b82f6' }} />
      </div>
      <span className="text-sm font-medium text-gray-700 dark:text-gray-200 w-6 text-right">{value}</span>
    </div>
  );
}

export function ReportsPage() {
  const { data: stats, isLoading } = useQuery({
    queryKey: queryKeys.stats.dashboard(),
    queryFn: statsApi.dashboard,
  });

  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: agentsApi.list,
  });

  const [agentPage, setAgentPage] = useState(1);
  const [agentShowAll, setAgentShowAll] = useState(false);

  if (isLoading) return <PageLoader />;

  const statuses = stats?.by_status || [];
  const urgencies = stats?.by_urgency || [];
  const activeAgents = agents.filter(a => a.is_active);
  const agentTotalPages = Math.ceil(activeAgents.length / AGENT_PAGE_SIZE);
  const displayedAgents = agentShowAll
    ? activeAgents
    : activeAgents.slice((agentPage - 1) * AGENT_PAGE_SIZE, agentPage * AGENT_PAGE_SIZE);
  const maxStatus = Math.max(...statuses.map(s => s.count), 1);
  const maxUrgency = Math.max(...urgencies.map(u => u.count), 1);

  return (
    <div className="p-6">
      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Open Tickets" value={stats?.open_count} icon={BarChart3} color="blue" />
        <StatCard label="Created Today" value={stats?.created_today} icon={TrendingUp} color="green" />
        <StatCard label="Resolved Today" value={stats?.resolved_today} icon={Clock} color="yellow" />
        <StatCard label="Unassigned" value={stats?.unassigned_count} icon={Users} color="red" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* By Status */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-4">Tickets by Status</h2>
          {statuses.length === 0 ? (
            <p className="text-sm text-gray-400">No data</p>
          ) : (
            <div className="space-y-3">
              {statuses.map(s => (
                <SimpleBar key={s.status_id} label={s.status_name} value={s.count} max={maxStatus} color={s.color} />
              ))}
            </div>
          )}
        </div>

        {/* By Urgency */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-4">Tickets by Urgency</h2>
          {urgencies.length === 0 ? (
            <p className="text-sm text-gray-400">No data</p>
          ) : (
            <div className="space-y-3">
              {urgencies.map(u => (
                <SimpleBar key={u.urgency_id} label={u.urgency_name} value={u.count} max={maxUrgency} color={u.color} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Agent workload */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-4">Agent Overview</h2>
        {activeAgents.length === 0 ? (
          <p className="text-sm text-gray-400">No agents</p>
        ) : (
          <>
            <div className={agentShowAll ? 'max-h-[70vh] overflow-y-auto' : ''}>
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="table-th">Agent</th>
                    <th className="table-th">Role</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {displayedAgents.map(a => (
                    <tr key={a.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                      <td className="table-td font-medium text-gray-900 dark:text-gray-100">{a.display_name}</td>
                      <td className="table-td text-sm text-gray-600 dark:text-gray-300 capitalize">{a.role}</td>
                      <td className="table-td">
                        <span className={`badge capitalize ${
                          a.presence === 'online' ? 'bg-green-50 text-green-700'
                          : a.presence === 'away' ? 'bg-yellow-50 text-yellow-700'
                          : 'bg-gray-50 text-gray-500'
                        }`}>{a.presence}</span>
                      </td>
                      <td className="table-td text-sm text-gray-500">
                        {a.last_seen_at ? new Date(a.last_seen_at).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {activeAgents.length > AGENT_PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  {agentShowAll
                    ? `Showing all ${activeAgents.length} agents`
                    : `Page ${agentPage} of ${agentTotalPages} (${activeAgents.length} total)`}
                </p>
                <div className="flex items-center gap-1">
                  {agentShowAll ? (
                    <button
                      onClick={() => { setAgentShowAll(false); setAgentPage(1); }}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      Paginate
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={agentPage <= 1}
                        onClick={() => setAgentPage(p => p - 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {Array.from({ length: agentTotalPages }, (_, i) => i + 1).map(p => (
                        <button
                          key={p}
                          onClick={() => setAgentPage(p)}
                          className={`py-1.5 px-3 text-xs rounded-lg transition-colors ${
                            p === agentPage ? 'bg-blue-600 text-white' : 'btn-secondary'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                      <button
                        disabled={agentPage >= agentTotalPages}
                        onClick={() => setAgentPage(p => p + 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => { setAgentShowAll(true); setAgentPage(1); }}
                        className="btn-secondary py-1.5 px-3 text-xs ml-2"
                      >
                        Show All
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
