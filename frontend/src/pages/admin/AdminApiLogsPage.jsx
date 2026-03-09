import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSearch, Search, Filter, ArrowUpDown, Eye, RefreshCw, ToggleLeft, ToggleRight } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import { formatRelative } from '../../utils/dateFormat';

const PAGE_SIZE = 25;

export function AdminApiLogsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [liveUpdates, setLiveUpdates] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin', 'api-logs', { page, search, sortField, sortDir, filterMethod, filterStatus }],
    queryFn: () => adminApi.apiLogs?.list({ page, limit: PAGE_SIZE, search, sort: sortField, dir: sortDir, method: filterMethod, status: filterStatus }),
    refetchInterval: liveUpdates ? 5000 : false,
  });

  const logs = data?.rows || [];
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const statusColor = (status) => {
    if (!status) return 'text-gray-400';
    if (status >= 500) return 'text-red-600 font-medium';
    if (status >= 400) return 'text-orange-500';
    if (status >= 300) return 'text-blue-500';
    return 'text-green-600';
  };

  const methodColor = (method) => {
    const m = (method || '').toUpperCase();
    if (m === 'GET') return 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
    if (m === 'POST') return 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400';
    if (m === 'PUT' || m === 'PATCH') return 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400';
    if (m === 'DELETE') return 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    return 'bg-gray-50 text-gray-600';
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-50 dark:bg-blue-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
            <FileSearch className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">API Logs</h1>
            <p className="text-sm text-gray-500 mt-0.5">Monitor API requests, response times, and error rates</p>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search URL or Request ID..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            className="input pl-9 text-sm"
          />
        </div>

        <select
          value={filterMethod}
          onChange={e => { setFilterMethod(e.target.value); setPage(1); }}
          className="input w-32 text-sm"
        >
          <option value="">All Methods</option>
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="PATCH">PATCH</option>
          <option value="DELETE">DELETE</option>
        </select>

        <select
          value={filterStatus}
          onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
          className="input w-36 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="2xx">2xx Success</option>
          <option value="3xx">3xx Redirect</option>
          <option value="4xx">4xx Client Error</option>
          <option value="5xx">5xx Server Error</option>
        </select>

        <div className="ml-auto flex items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-500">
            <div
              onClick={() => setLiveUpdates(v => !v)}
              className={`relative w-9 h-5 rounded-full transition-colors ${liveUpdates ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${liveUpdates ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            Live updates
          </label>

          <button onClick={() => refetch()} className="btn-secondary text-sm flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th w-28">
                    <button onClick={() => toggleSort('id')} className="flex items-center gap-1 hover:text-gray-700">
                      Request ID <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="table-th w-24">Auth Mode</th>
                  <th className="table-th">Requested URL</th>
                  <th className="table-th w-24">
                    <button onClick={() => toggleSort('method')} className="flex items-center gap-1 hover:text-gray-700">
                      Method <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="table-th w-24">
                    <button onClick={() => toggleSort('status')} className="flex items-center gap-1 hover:text-gray-700">
                      HTTP Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="table-th w-36">
                    <button onClick={() => toggleSort('created_at')} className="flex items-center gap-1 hover:text-gray-700">
                      Start Time <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="table-th w-28">
                    <button onClick={() => toggleSort('duration_ms')} className="flex items-center gap-1 hover:text-gray-700">
                      Time (sec) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-td text-center text-gray-400 py-12">
                      No API log entries found
                    </td>
                  </tr>
                ) : logs.map(log => (
                  <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                    <td className="table-td text-xs font-mono text-gray-500">{log.request_id || log.id}</td>
                    <td className="table-td text-xs text-gray-500">{log.auth_mode || '—'}</td>
                    <td className="table-td text-sm text-gray-700 dark:text-gray-300 font-mono truncate max-w-xs" title={log.url}>{log.url}</td>
                    <td className="table-td">
                      <span className={`badge text-xs font-mono ${methodColor(log.method)}`}>{log.method}</span>
                    </td>
                    <td className={`table-td text-sm font-mono ${statusColor(log.status)}`}>{log.status}</td>
                    <td className="table-td text-xs text-gray-400 whitespace-nowrap">{log.created_at ? formatRelative(log.created_at) : '—'}</td>
                    <td className="table-td text-sm text-gray-500 font-mono">{log.duration_ms != null ? (log.duration_ms / 1000).toFixed(3) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-gray-400">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="btn-secondary text-sm disabled:opacity-50">
              Previous
            </button>
            <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="btn-secondary text-sm disabled:opacity-50">
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
