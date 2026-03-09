import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2, Filter } from 'lucide-react';
import { queuesApi } from '../../api/queues';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

const FILTER_FIELDS = [
  { key: 'exclude_resolved', label: 'Hide resolved tickets', type: 'boolean' },
  { key: 'unassigned', label: 'Unassigned only', type: 'boolean' },
  { key: 'assigned_to_me', label: 'Assigned to current user', type: 'boolean' },
];

const defaultForm = { name: '', description: '', filters: { exclude_resolved: true } };

export function AdminQueuesPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const { data: queues = [], isLoading } = useQuery({
    queryKey: queryKeys.queues.list(),
    queryFn: queuesApi.list,
  });

  const createMut = useMutation({
    mutationFn: queuesApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.queues.all }); toast.success('Queue created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => queuesApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.queues.all }); toast.success('Queue updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: queuesApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.queues.all }); toast.success('Queue deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const openEdit = (q) => {
    setForm({ name: q.name, description: q.description || '', filters: q.filters || {} });
    setEditItem(q);
  };

  const toggleFilter = (key) => {
    setForm(p => ({ ...p, filters: { ...p.filters, [key]: !p.filters[key] } }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editItem) updateMut.mutate({ id: editItem.id, ...form });
    else createMut.mutate(form);
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Ticket Queues</h1>
        <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
          <Plus className="w-4 h-4" /> New Queue
        </button>
      </div>
      <p className="text-sm text-gray-500 mb-4">Queues appear in the sidebar with live ticket counts. System queues cannot be deleted.</p>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : queues.length === 0 ? (
          <p className="p-6 text-sm text-gray-400 text-center">No queues configured.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Name</th>
                <th className="table-th">Filters</th>
                <th className="table-th">Tickets</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {queues.map(q => (
                <tr key={q.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 dark:text-gray-100">{q.name}</span>
                      {q.is_system && <span className="badge bg-gray-100 text-gray-500 text-xs">system</span>}
                    </div>
                    {q.description && <p className="text-xs text-gray-400 mt-0.5">{q.description}</p>}
                  </td>
                  <td className="table-td">
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(q.filters || {}).map(([k, v]) => v && (
                        <span key={k} className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                          {k.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="table-td">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">{q.ticket_count ?? '—'}</span>
                  </td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(q)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {!q.is_system && (
                        <button onClick={() => deleteMut.mutate(q.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Queue' : 'New Queue'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div>
            <label className="label">Filters</label>
            <div className="space-y-2 mt-1">
              {FILTER_FIELDS.map(f => (
                <label key={f.key} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={!!form.filters[f.key]} onChange={() => toggleFilter(f.key)} className="h-4 w-4 rounded text-blue-600" />
                  {f.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
