import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Filter, ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useUiStore } from '../store/uiStore';
import { useTickets, useDeleteTicket } from '../hooks/useTickets';
import { useAgents } from '../hooks/useAgents';
import { useAuth } from '../auth/AuthProvider';
import { useQuery } from '@tanstack/react-query';
import { ticketsApi } from '../api/tickets';
import { queuesApi } from '../api/queues';
import { queryKeys } from '../utils/queryKeys';
import { StatusBadge } from '../components/shared/StatusBadge';
import { PageLoader } from '../components/shared/LoadingSpinner';
import { EmptyState } from '../components/shared/EmptyState';
import { formatRelative } from '../utils/dateFormat';

const SORT_OPTIONS = [
  { value: 'updated_at:desc', label: 'Last updated' },
  { value: 'created_at:desc', label: 'Newest' },
  { value: 'created_at:asc', label: 'Oldest' },
  { value: 'urgency_id:asc', label: 'Urgency (high first)' },
];

const PAGE_SIZE = 10;

export function AllTicketsPage({ myTicketsOnly = false }) {
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const deleteMutation = useDeleteTicket();

  const sort = searchParams.get('sort') || 'updated_at';
  const order = searchParams.get('order') || 'desc';
  const statusFilter = searchParams.get('status');
  const urgencyFilter = searchParams.get('urgency');
  const agentFilter = myTicketsOnly ? 'me' : (searchParams.get('assigned_agent_id') || '');
  const queueId = searchParams.get('queue');

  const params = {
    page: showAll ? 1 : page,
    limit: showAll ? 9999 : PAGE_SIZE,
    sort,
    order,
    ...(statusFilter && { status: statusFilter }),
    ...(urgencyFilter && { urgency: urgencyFilter }),
    ...(agentFilter && { assigned_agent_id: agentFilter }),
  };

  // Use queue API when a queue is selected, otherwise use regular tickets API
  const ticketParams = queueId ? { page: 1, limit: 1 } : params; // dummy params when queue active
  const { data: ticketData, isLoading: ticketsLoading } = useTickets(ticketParams);
  const { data: queueData, isLoading: queueLoading } = useQuery({
    queryKey: ['queue-tickets', queueId, page, showAll],
    queryFn: () => queuesApi.getTickets(queueId, { page: showAll ? 1 : page, limit: showAll ? 9999 : PAGE_SIZE }),
    enabled: !!queueId,
  });

  const data = queueId ? queueData : ticketData;
  const isLoading = queueId ? queueLoading : ticketsLoading;

  const { data: agents } = useAgents();
  const { data: statuses } = useQuery({ queryKey: ['lookups', 'statuses'], queryFn: ticketsApi.getStatuses });
  const { data: urgencyLevels } = useQuery({ queryKey: ['lookups', 'urgency'], queryFn: ticketsApi.getUrgencyLevels });

  const tickets = data?.data || [];
  const meta = data?.meta;
  const setPageSubtitle = useUiStore(s => s.setPageSubtitle);

  useEffect(() => {
    if (meta) setPageSubtitle(`${meta.total} tickets`);
    return () => setPageSubtitle(null);
  }, [meta, setPageSubtitle]);

  const updateFilter = (key, value) => {
    setPage(1);
    setShowAll(false);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  };

  return (
    <div className="p-3 md:p-6 max-w-7xl mx-auto">
      {/* Filters */}
      <div className="card p-3 md:p-4 mb-3 md:mb-4 flex flex-wrap gap-2 md:gap-3 items-center">
        <Filter className="w-4 h-4 text-gray-400" />

        <select
          value={statusFilter || ''}
          onChange={e => updateFilter('status', e.target.value)}
          className="input py-1.5 text-sm w-auto"
        >
          <option value="">All Statuses</option>
          {statuses?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        <select
          value={urgencyFilter || ''}
          onChange={e => updateFilter('urgency', e.target.value)}
          className="input py-1.5 text-sm w-auto"
        >
          <option value="">All Urgency</option>
          {urgencyLevels?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>

        {!myTicketsOnly && (
          <select
            value={agentFilter}
            onChange={e => updateFilter('assigned_agent_id', e.target.value)}
            className="input py-1.5 text-sm w-auto"
          >
            <option value="">All Agents</option>
            <option value="unassigned">Unassigned</option>
            <option value="me">Assigned to Me</option>
            {agents?.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
          </select>
        )}

        <select
          value={`${sort}:${order}`}
          onChange={e => {
            const [s, o] = e.target.value.split(':');
            updateFilter('sort', s);
            updateFilter('order', o);
          }}
          className="input py-1.5 text-sm w-auto ml-auto"
        >
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <PageLoader />
        ) : tickets.length === 0 ? (
          <EmptyState title="No tickets found" description="Try changing your filters or create a new ticket." />
        ) : (
          <>
            <div className={showAll ? 'max-h-[70vh] overflow-y-auto' : ''}>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th w-24 hidden sm:table-cell">Number</th>
                  <th className="table-th">Subject</th>
                  <th className="table-th w-24 sm:w-32">Status</th>
                  <th className="table-th w-24 hidden sm:table-cell">Urgency</th>
                  <th className="table-th w-32 hidden md:table-cell">Assigned To</th>
                  <th className="table-th w-28 hidden lg:table-cell">Updated</th>
                  {isSuperAdmin && <th className="table-th w-24 text-center">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tickets.map(ticket => (
                  <tr
                    key={ticket.id}
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                    className="cursor-pointer hover:bg-gray-50 transition-colors"
                  >
                    <td className="table-td hidden sm:table-cell">
                      <span className="font-mono text-xs text-gray-500">{ticket.ticket_number}</span>
                    </td>
                    <td className="table-td">
                      <div>
                        <p className="font-medium text-gray-900 truncate max-w-[200px] sm:max-w-xs">{ticket.subject}</p>
                        <p className="text-xs text-gray-400 sm:hidden">{ticket.ticket_number}</p>
                        {(ticket.requester_name || ticket.requester_name_manual) && (
                          <p className="text-xs text-gray-400">
                            {ticket.requester_name || ticket.requester_name_manual}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="table-td">
                      <StatusBadge name={ticket.status_name} color={ticket.status_color} />
                    </td>
                    <td className="table-td hidden sm:table-cell">
                      <StatusBadge name={ticket.urgency_name} color={ticket.urgency_color} />
                    </td>
                    <td className="table-td hidden md:table-cell">
                      <span className="text-gray-600">{ticket.assigned_agent_name || <span className="text-gray-400 italic">Unassigned</span>}</span>
                    </td>
                    <td className="table-td hidden lg:table-cell text-gray-400 text-xs">
                      {formatRelative(ticket.updated_at)}
                    </td>
                    {isSuperAdmin && (
                      <td className="table-td text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            title="Edit ticket"
                            onClick={(e) => { e.stopPropagation(); navigate(`/tickets/${ticket.id}`); }}
                            className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            title="Delete ticket"
                            onClick={(e) => { e.stopPropagation(); setDeleteConfirm(ticket); }}
                            className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Pagination */}
            {meta && (
              <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  {showAll ? `Showing all ${meta.total} tickets` : `Page ${meta.page} of ${meta.totalPages} (${meta.total} total)`}
                </p>
                <div className="flex items-center gap-1">
                  {showAll ? (
                    <button
                      onClick={() => { setShowAll(false); setPage(1); }}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      Paginate
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={!meta.hasPrevPage}
                        onClick={() => setPage(p => p - 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {(() => {
                        const totalPages = meta.totalPages;
                        const current = meta.page;
                        let pages = [];
                        if (totalPages <= 7) {
                          pages = Array.from({ length: totalPages }, (_, i) => i + 1);
                        } else {
                          pages = [1];
                          if (current > 3) pages.push('...');
                          const start = Math.max(2, current - 1);
                          const end = Math.min(totalPages - 1, current + 1);
                          for (let i = start; i <= end; i++) pages.push(i);
                          if (current < totalPages - 2) pages.push('...');
                          pages.push(totalPages);
                        }
                        return pages.map((p, idx) =>
                          p === '...' ? (
                            <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 text-sm">...</span>
                          ) : (
                            <button
                              key={p}
                              onClick={() => setPage(p)}
                              className={`py-1.5 px-3 text-xs rounded-lg transition-colors ${
                                p === current
                                  ? 'bg-blue-600 text-white'
                                  : 'btn-secondary'
                              }`}
                            >
                              {p}
                            </button>
                          )
                        );
                      })()}
                      <button
                        disabled={!meta.hasNextPage}
                        onClick={() => setPage(p => p + 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {meta.totalPages > 1 && (
                        <button
                          onClick={() => { setShowAll(true); setPage(1); }}
                          className="btn-secondary py-1.5 px-3 text-xs ml-2"
                        >
                          Show All
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete Ticket</h3>
            <p className="text-gray-600 mb-1">
              Are you sure you want to delete <strong>{deleteConfirm.ticket_number}</strong>?
            </p>
            <p className="text-sm text-gray-500 mb-4">{deleteConfirm.subject}</p>
            <p className="text-sm text-red-600 mb-4">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="btn-secondary px-4 py-2">
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteMutation.mutate(deleteConfirm.id, { onSettled: () => setDeleteConfirm(null) });
                }}
                disabled={deleteMutation.isPending}
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
