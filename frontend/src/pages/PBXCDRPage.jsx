import { useState, useEffect } from 'react';
import { PhoneIncoming, PhoneOutgoing, Phone, Search, ChevronLeft, ChevronRight, Play, Link, X } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function PBXCDRPage() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [linkTicketId, setLinkTicketId] = useState('');

  const [filters, setFilters] = useState({
    direction: '', search: '', date_from: '', date_to: '', agent_id: '',
  });
  const [page, setPage] = useState(0);
  const limit = 25;

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = { limit, offset: page * limit };
      if (filters.direction) params.direction = filters.direction;
      if (filters.search) params.search = filters.search;
      if (filters.date_from) params.date_from = filters.date_from;
      if (filters.date_to) params.date_to = filters.date_to;
      if (filters.agent_id) params.agent_id = filters.agent_id;

      const data = await pbxApi.listCDR(params);
      if (Array.isArray(data)) {
        setRecords(data);
        setTotal(data.length);
      } else {
        setRecords(data.data || []);
        setTotal(data.total ?? data.data?.length ?? 0);
      }
    } catch (err) {
      toast.error('Failed to load CDR');
    } finally {
      setLoading(false);
    }
  };

  const fetchAgents = async () => {
    try {
      const data = await apiClient.get('/agents').then(r => r.data);
      setAgents(Array.isArray(data) ? data : data.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => { fetchAgents(); }, []);
  useEffect(() => { fetchData(); }, [page, filters]);

  const setFilter = (key, val) => {
    setFilters(p => ({ ...p, [key]: val }));
    setPage(0);
  };

  const directionIcon = (dir) => {
    if (dir === 'inbound') return <PhoneIncoming className="w-4 h-4 text-green-500" />;
    if (dir === 'outbound') return <PhoneOutgoing className="w-4 h-4 text-blue-500" />;
    return <Phone className="w-4 h-4 text-gray-400" />;
  };

  const openDetail = async (record) => {
    try {
      const full = await pbxApi.getCDR(record.id);
      setDetail(full);
    } catch {
      setDetail(record);
    }
  };

  const handleLinkTicket = async () => {
    if (!detail || !linkTicketId) return;
    try {
      await pbxApi.linkTicket(detail.id, linkTicketId);
      toast.success('Linked to ticket');
      setLinkTicketId('');
      setDetail(prev => ({ ...prev, ticket_id: linkTicketId }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Call Detail Records</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Browse and search call history with full metadata.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select value={filters.direction} onChange={(e) => setFilter('direction', e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
          <option value="">All Directions</option>
          <option value="inbound">Inbound</option>
          <option value="outbound">Outbound</option>
          <option value="internal">Internal</option>
        </select>
        <input type="date" value={filters.date_from} onChange={(e) => setFilter('date_from', e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        <input type="date" value={filters.date_to} onChange={(e) => setFilter('date_to', e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        <select value={filters.agent_id} onChange={(e) => setFilter('agent_id', e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
          <option value="">All Agents</option>
          {agents.map(a => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
        </select>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={filters.search} onChange={(e) => setFilter('search', e.target.value)} placeholder="Search caller/destination..."
            className="pl-9 pr-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 w-64" />
        </div>
      </div>

      {/* CDR Table */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Date/Time</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Dir</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Caller</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Destination</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Duration</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Agent</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Queue</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Hangup Cause</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Rec</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">No records found.</td></tr>
              ) : records.map((r) => (
                <tr key={r.id} onClick={() => openDetail(r)}
                  className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30 cursor-pointer">
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300 whitespace-nowrap">{formatDateTime(r.start_time || r.created_at)}</td>
                  <td className="px-4 py-3">{directionIcon(r.direction)}</td>
                  <td className="px-4 py-3 text-gray-900 dark:text-gray-100">{r.caller_id_number || r.caller || '--'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{r.destination_number || r.destination || '--'}</td>
                  <td className="px-4 py-3 text-gray-500 dark:text-gray-400 font-mono">{formatDuration(r.duration)}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{r.agent_name || '--'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{r.queue_name || '--'}</td>
                  <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">{r.hangup_cause || '--'}</td>
                  <td className="px-4 py-3">
                    {r.recording_path && (
                      <button onClick={(e) => { e.stopPropagation(); window.open(r.recording_path, '_blank'); }}
                        className="p-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300">
                        <Play className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 dark:border-gray-700">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Showing {page * limit + 1}-{Math.min((page + 1) * limit, total)} of {total}
            </span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 disabled:opacity-30">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-gray-600 dark:text-gray-300 px-2">Page {page + 1} of {totalPages}</span>
              <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 disabled:opacity-30">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Panel */}
      {detail && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md max-h-[80vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Call Detail</h2>
              <button onClick={() => setDetail(null)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm">
              {[
                ['Direction', detail.direction],
                ['Caller ID', `${detail.caller_id_name || ''} <${detail.caller_id_number || detail.caller || ''}>`],
                ['Destination', detail.destination_number || detail.destination],
                ['Start Time', formatDateTime(detail.start_time || detail.created_at)],
                ['Answer Time', formatDateTime(detail.answer_time)],
                ['End Time', formatDateTime(detail.end_time)],
                ['Duration', formatDuration(detail.duration)],
                ['Billable', formatDuration(detail.billsec)],
                ['Agent', detail.agent_name],
                ['Queue', detail.queue_name],
                ['Hangup Cause', detail.hangup_cause],
                ['UUID', detail.uuid],
                ['Ticket', detail.ticket_id ? `#${detail.ticket_id}` : null],
              ].map(([label, value]) => value ? (
                <div key={label} className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">{label}</span>
                  <span className="text-gray-900 dark:text-gray-100 font-mono text-xs">{value}</span>
                </div>
              ) : null)}

              {detail.recording_path && (
                <div className="pt-2">
                  <audio controls src={detail.recording_path} className="w-full" />
                </div>
              )}

              {/* Link to Ticket */}
              <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Link to Ticket</label>
                <div className="flex gap-2">
                  <input value={linkTicketId} onChange={(e) => setLinkTicketId(e.target.value)} placeholder="Ticket ID"
                    className="flex-1 px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                  <button onClick={handleLinkTicket} disabled={!linkTicketId}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50">
                    <Link className="w-3.5 h-3.5" /> Link
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
