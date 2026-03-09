import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Server, Cpu, Database, Clock, Activity } from 'lucide-react';
import { statsApi } from '../../api/stats';
import { PageLoader } from '../../components/shared/LoadingSpinner';

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function ProgressBar({ percent, color = 'blue' }) {
  const colorClass = percent > 90 ? 'bg-red-500' : percent > 70 ? 'bg-yellow-500' : `bg-${color}-500`;
  return (
    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
      <div
        className={`${colorClass} h-2.5 rounded-full transition-all`}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  );
}

function StatusBadge({ status }) {
  const isGood = ['running', 'connected', 'online'].includes(status);
  const isBad = ['stopped', 'disconnected', 'errored'].includes(status);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
        isGood
          ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300'
          : isBad
          ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
          : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
      }`}
    >
      {status}
    </span>
  );
}

export function AdminSystemHealthPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['stats', 'system-health'],
    queryFn: statsApi.systemHealth,
    refetchInterval: 30000,
  });

  if (isLoading) return <PageLoader />;

  const { server, database, pm2, services } = data || {};
  const loadAvg1m = server?.cpu?.load_avg?.[0] || 0;
  const loadColor = loadAvg1m >= 2 ? 'text-red-500' : loadAvg1m >= 1 ? 'text-yellow-500' : 'text-green-500';
  const memPercent = server?.memory?.percent || 0;
  const diskPercent = server?.disk?.percent || 0;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">System Health</h1>
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* CPU Load */}
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-2">
            <Cpu className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">CPU Load</span>
          </div>
          <p className={`text-2xl font-bold ${loadColor}`}>{loadAvg1m.toFixed(2)}</p>
          <p className="text-xs text-gray-400 mt-1">1m load average</p>
        </div>

        {/* Memory */}
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Memory</span>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{memPercent}%</p>
          <div className="mt-2">
            <ProgressBar percent={memPercent} color="blue" />
          </div>
        </div>

        {/* Database */}
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-2">
            <Database className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Database</span>
          </div>
          <div className="mb-1">
            <StatusBadge status={database?.status || 'unknown'} />
          </div>
          <p className="text-xs text-gray-400 mt-1">{database?.response_ms || 0}ms response</p>
        </div>

        {/* Uptime */}
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Uptime</span>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {formatUptime(server?.uptime_seconds || 0)}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            {Math.floor((server?.uptime_seconds || 0) / 86400)} days, {Math.floor(((server?.uptime_seconds || 0) % 86400) / 3600)} hours
          </p>
        </div>
      </div>

      {/* Server Details */}
      <div className="card p-5 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Server className="w-5 h-5 text-gray-400" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Server Details</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500 dark:text-gray-400">Hostname</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">{server?.hostname}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">Platform</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">{server?.platform}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">Architecture</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">{server?.arch}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">CPU Model</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">{server?.cpu?.model}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">CPU Cores</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">{server?.cpu?.count}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400">Load Averages</span>
            <p className="font-medium text-gray-900 dark:text-gray-100">
              {server?.cpu?.load_avg?.map(l => l.toFixed(2)).join(' / ')}
              <span className="text-gray-400 text-xs ml-1">(1m / 5m / 15m)</span>
            </p>
          </div>
        </div>
      </div>

      {/* Memory & Disk */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Memory */}
        <div className="card p-5">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Memory</h2>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Used</span>
              <span className="font-medium text-gray-900 dark:text-gray-100">
                {((server?.memory?.used_mb || 0) / 1024).toFixed(1)} GB
              </span>
            </div>
            <ProgressBar percent={memPercent} color="blue" />
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Total</span>
              <span className="font-medium text-gray-900 dark:text-gray-100">
                {((server?.memory?.total_mb || 0) / 1024).toFixed(1)} GB
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Free</span>
              <span className="font-medium text-gray-900 dark:text-gray-100">
                {((server?.memory?.free_mb || 0) / 1024).toFixed(1)} GB
              </span>
            </div>
          </div>
        </div>

        {/* Disk */}
        <div className="card p-5">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Disk</h2>
          {server?.disk?.error ? (
            <p className="text-sm text-red-500">{server.disk.error}</p>
          ) : (
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 dark:text-gray-400">Used</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  {server?.disk?.used_gb} GB
                </span>
              </div>
              <ProgressBar percent={diskPercent} color="blue" />
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 dark:text-gray-400">Total</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  {server?.disk?.total_gb} GB
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 dark:text-gray-400">Free</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  {server?.disk?.free_gb} GB
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 dark:text-gray-400">Usage</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{diskPercent}%</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Services Status */}
      <div className="card p-5 mb-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Services Status</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {services &&
            Object.entries(services).map(([name, status]) => (
              <div key={name} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100 capitalize">{name}</span>
                <StatusBadge status={status} />
              </div>
            ))}
        </div>
      </div>

      {/* PM2 Processes */}
      <div className="card p-5">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">PM2 Processes</h2>
        {pm2?.[0]?.error ? (
          <p className="text-sm text-red-500">{pm2[0].error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700">
                  <th className="text-left py-2 px-3 font-medium text-gray-500 dark:text-gray-400">Name</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-500 dark:text-gray-400">PID</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-500 dark:text-gray-400">Status</th>
                  <th className="text-right py-2 px-3 font-medium text-gray-500 dark:text-gray-400">CPU %</th>
                  <th className="text-right py-2 px-3 font-medium text-gray-500 dark:text-gray-400">Memory (MB)</th>
                  <th className="text-right py-2 px-3 font-medium text-gray-500 dark:text-gray-400">Restarts</th>
                  <th className="text-right py-2 px-3 font-medium text-gray-500 dark:text-gray-400">Uptime</th>
                </tr>
              </thead>
              <tbody>
                {pm2?.map((proc, i) => (
                  <tr key={i} className="border-b border-gray-100 dark:border-gray-700/50">
                    <td className="py-2 px-3 font-medium text-gray-900 dark:text-gray-100">{proc.name}</td>
                    <td className="py-2 px-3 text-gray-600 dark:text-gray-400">{proc.pid}</td>
                    <td className="py-2 px-3">
                      <StatusBadge status={proc.status} />
                    </td>
                    <td className="py-2 px-3 text-right text-gray-900 dark:text-gray-100">{proc.cpu}%</td>
                    <td className="py-2 px-3 text-right text-gray-900 dark:text-gray-100">{proc.memory_mb}</td>
                    <td className="py-2 px-3 text-right text-gray-900 dark:text-gray-100">{proc.restarts}</td>
                    <td className="py-2 px-3 text-right text-gray-900 dark:text-gray-100">
                      {formatUptime((proc.uptime_ms || 0) / 1000)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
