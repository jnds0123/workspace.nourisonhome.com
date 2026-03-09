import { useState, useEffect, useRef } from 'react';
import { Phone, PhoneCall, PhoneOff, PhoneIncoming, PhoneOutgoing, Users, Clock, BarChart3, Activity } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatTime(dateStr) {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function StatCard({ icon: Icon, label, value, color }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
    green: 'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-400',
    yellow: 'bg-yellow-50 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400',
    purple: 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400',
  };
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg ${colors[color] || colors.blue}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{value ?? '--'}</p>
        </div>
      </div>
    </div>
  );
}

export function PBXDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState([]);
  const [cdr, setCdr] = useState([]);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef(null);

  const fetchData = async () => {
    try {
      const [dashData, agentData, cdrData] = await Promise.all([
        pbxApi.dashboard(),
        pbxApi.listAgentStatus(),
        pbxApi.listCDR({ limit: 20, offset: 0 }),
      ]);
      setStats(dashData);
      setAgents(Array.isArray(agentData) ? agentData : agentData.data || []);
      setCdr(Array.isArray(cdrData) ? cdrData : cdrData.data || []);
    } catch (err) {
      toast.error('Failed to load PBX dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    intervalRef.current = setInterval(fetchData, 10000);
    return () => clearInterval(intervalRef.current);
  }, []);

  const statusBadge = (status) => {
    const map = {
      available: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      on_call: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
      ringing: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
      dnd: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
      offline: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400',
    };
    return map[status] || map.offline;
  };

  const directionIcon = (dir) => {
    if (dir === 'inbound') return <PhoneIncoming className="w-4 h-4 text-green-500" />;
    if (dir === 'outbound') return <PhoneOutgoing className="w-4 h-4 text-blue-500" />;
    return <Phone className="w-4 h-4 text-gray-400" />;
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">PBX Dashboard</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Real-time phone system overview. Auto-refreshes every 10 seconds.</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard icon={Phone} label="Total Extensions" value={stats?.total_extensions} color="blue" />
        <StatCard icon={PhoneCall} label="Active Calls" value={stats?.active_calls} color="green" />
        <StatCard icon={Users} label="Calls in Queue" value={stats?.calls_in_queue} color="yellow" />
        <StatCard icon={BarChart3} label="Total Calls Today" value={stats?.total_calls_today} color="purple" />
        <StatCard icon={Clock} label="Avg Duration" value={stats?.avg_duration ? formatDuration(stats.avg_duration) : '--'} color="indigo" />
        <StatCard icon={Activity} label="Answer Rate" value={stats?.answer_rate != null ? `${stats.answer_rate}%` : '--'} color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Agent Status */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Agent Status</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Agent</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Extension</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Time in Status</th>
                </tr>
              </thead>
              <tbody>
                {agents.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400">No agent data available.</td></tr>
                ) : agents.map((a) => (
                  <tr key={a.id || a.agent_id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{a.agent_name || a.display_name || '--'}</td>
                    <td className="px-4 py-2 text-gray-600 dark:text-gray-300">{a.extension || '--'}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${statusBadge(a.status)}`}>
                        {(a.status || 'offline').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-gray-500 dark:text-gray-400">{a.time_in_status ? formatDuration(a.time_in_status) : '--'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent CDR */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Recent Calls</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Dir</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Caller</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Destination</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Duration</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {cdr.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No recent calls.</td></tr>
                ) : cdr.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="px-4 py-2">{directionIcon(c.direction)}</td>
                    <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{c.caller_id_number || c.caller || '--'}</td>
                    <td className="px-4 py-2 text-gray-600 dark:text-gray-300">{c.destination_number || c.destination || '--'}</td>
                    <td className="px-4 py-2 text-gray-500 dark:text-gray-400">{formatDuration(c.duration)}</td>
                    <td className="px-4 py-2">
                      <span className={`text-xs font-medium ${c.hangup_cause === 'NORMAL_CLEARING' || c.status === 'answered' ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
                        {c.status || (c.hangup_cause === 'NORMAL_CLEARING' ? 'answered' : c.hangup_cause || '--')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
