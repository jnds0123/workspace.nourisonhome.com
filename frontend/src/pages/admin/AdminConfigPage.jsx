import { useState } from 'react';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/admin';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

function ColorDot({ color }) {
  return <span className="w-4 h-4 rounded-full inline-block flex-shrink-0" style={{ backgroundColor: color }} />;
}

function CrudPage({ title, queryKey, api, fields, renderRow }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey, queryFn: api.list });
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({});

  const createMut = useMutation({
    mutationFn: api.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey }); toast.success('Created'); setShowForm(false); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => api.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey }); toast.success('Updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: api.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey }); toast.success('Deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setForm(Object.fromEntries(fields.map(f => [f.key, f.default ?? ''])));
    setShowForm(true);
  };

  const openEdit = (item) => {
    setForm(Object.fromEntries(fields.map(f => [f.key, item[f.key] ?? f.default ?? ''])));
    setEditItem(item);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...form });
    } else {
      createMut.mutate(form);
    }
  };

  const rows = data || [];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-gray-800">{title}</h2>
        <button onClick={openCreate} className="btn-primary text-xs py-1.5">
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-400 text-center">None created yet.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                {fields.filter(f => !f.hidden).map(f => (
                  <th key={f.key} className="table-th">{f.label}</th>
                ))}
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(item => (
                <tr key={item.id} className="hover:bg-gray-50">
                  {renderRow ? renderRow(item) : fields.filter(f => !f.hidden).map(f => (
                    <td key={f.key} className="table-td">
                      {f.type === 'color' ? (
                        <div className="flex items-center gap-2">
                          <ColorDot color={item[f.key]} />
                          <span className="text-xs font-mono text-gray-500">{item[f.key]}</span>
                        </div>
                      ) : f.type === 'boolean' ? (
                        <span className={`badge ${item[f.key] ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-500'}`}>
                          {item[f.key] ? 'Yes' : 'No'}
                        </span>
                      ) : (
                        <span>{item[f.key]}</span>
                      )}
                    </td>
                  ))}
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(item)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteMut.mutate(item.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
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

      <Modal
        isOpen={showForm || !!editItem}
        onClose={() => { setShowForm(false); setEditItem(null); }}
        title={editItem ? `Edit ${title}` : `New ${title}`}
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          {fields.filter(f => !f.readonly).map(f => (
            <div key={f.key}>
              <label className="label">{f.label}</label>
              {f.type === 'boolean' ? (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!form[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.checked }))}
                    className="h-4 w-4 rounded text-blue-600"
                  />
                  <span className="text-sm text-gray-600">{f.label}</span>
                </div>
              ) : f.type === 'color' ? (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form[f.key] || '#6b7280'}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    className="h-9 w-14 rounded border border-gray-300 p-0.5 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={form[f.key] || ''}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder="#6b7280"
                    className="input flex-1"
                  />
                </div>
              ) : (
                <input
                  type={f.type || 'text'}
                  required={f.required}
                  value={form[f.key] ?? ''}
                  onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  className="input"
                />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">
              {editItem ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminStatusesPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Ticket Statuses</h1>
      <CrudPage
        title="Status"
        queryKey={queryKeys.admin.statuses()}
        api={adminApi.statuses}
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'color', label: 'Color', type: 'color', default: '#6b7280' },
          { key: 'is_resolved', label: 'Marks as Resolved', type: 'boolean', default: false },
          { key: 'sort_order', label: 'Sort Order', type: 'number', default: 0 },
        ]}
      />
    </div>
  );
}

export function AdminUrgencyPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Urgency Levels</h1>
      <CrudPage
        title="Urgency Level"
        queryKey={queryKeys.admin.urgency()}
        api={adminApi.urgency}
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'color', label: 'Color', type: 'color', default: '#6b7280' },
          { key: 'sort_order', label: 'Sort Order', type: 'number', default: 0 },
        ]}
      />
    </div>
  );
}

export function AdminLabelsPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Labels</h1>
      <CrudPage
        title="Label"
        queryKey={queryKeys.admin.labels()}
        api={adminApi.labels}
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'color', label: 'Color', type: 'color', default: '#6b7280' },
        ]}
      />
    </div>
  );
}

export function AdminDepartmentsPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Departments</h1>
      <CrudPage
        title="Department"
        queryKey={queryKeys.admin.departments()}
        api={adminApi.departments}
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'description', label: 'Description' },
        ]}
      />
    </div>
  );
}

export function AdminFieldsPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Custom Ticket Fields</h1>
      <CrudPage
        title="Field"
        queryKey={queryKeys.admin.fields()}
        api={adminApi.fields}
        fields={[
          { key: 'name', label: 'Display Name', required: true },
          { key: 'field_key', label: 'Field Key (snake_case)', required: true },
          { key: 'field_type', label: 'Type', required: true },
          { key: 'is_required', label: 'Required', type: 'boolean', default: false },
          { key: 'sort_order', label: 'Sort Order', type: 'number', default: 0 },
        ]}
      />
    </div>
  );
}
