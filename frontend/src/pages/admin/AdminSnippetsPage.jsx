import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { snippetsApi } from '../../api/snippets';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

const defaultForm = { title: '', shortcode: '', body: '', is_shared: true };

export function AdminSnippetsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const { data: snippets = [], isLoading } = useQuery({
    queryKey: queryKeys.snippets.list({}),
    queryFn: () => snippetsApi.list(),
  });

  const createMut = useMutation({
    mutationFn: snippetsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.snippets.all }); toast.success('Snippet created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => snippetsApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.snippets.all }); toast.success('Snippet updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: snippetsApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.snippets.all }); toast.success('Snippet deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const openEdit = (s) => {
    setForm({ title: s.title, shortcode: s.shortcode || '', body: s.body, is_shared: s.is_shared });
    setEditItem(s);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editItem) updateMut.mutate({ id: editItem.id, ...form });
    else createMut.mutate(form);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Snippets / Canned Responses</h1>
          <p className="text-sm text-gray-500">Pre-written replies agents can insert in the reply box</p>
        </div>
        <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
          <Plus className="w-4 h-4" /> New Snippet
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : snippets.length === 0 ? (
          <p className="p-6 text-sm text-gray-400 text-center">No snippets yet.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Title</th>
                <th className="table-th">Shortcode</th>
                <th className="table-th">Preview</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {snippets.map(s => (
                <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td font-medium text-gray-900 dark:text-gray-100">{s.title}</td>
                  <td className="table-td">
                    {s.shortcode ? (
                      <code className="text-xs bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-blue-600">::{s.shortcode}</code>
                    ) : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="table-td text-sm text-gray-500 max-w-xs truncate">{s.body}</td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(s)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteMut.mutate(s.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Snippet' : 'New Snippet'} size="md">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Title *</label>
            <input className="input" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Greeting, Password Reset Instructions" />
          </div>
          <div>
            <label className="label">Shortcode <span className="text-gray-400 font-normal">(optional — type ::code in reply box)</span></label>
            <div className="flex items-center gap-1">
              <span className="text-gray-400 text-sm">::</span>
              <input className="input flex-1" value={form.shortcode} onChange={e => setForm(p => ({ ...p, shortcode: e.target.value.replace(/[^a-z0-9-_]/g, '') }))} placeholder="greeting" />
            </div>
          </div>
          <div>
            <label className="label">Body *</label>
            <textarea className="input" rows={6} required value={form.body} onChange={e => setForm(p => ({ ...p, body: e.target.value }))} placeholder="Write the canned response text here..." />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input type="checkbox" checked={form.is_shared} onChange={e => setForm(p => ({ ...p, is_shared: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
            Shared with all agents
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
