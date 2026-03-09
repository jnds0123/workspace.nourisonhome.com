import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2, Zap, GripVertical, X } from 'lucide-react';
import { macrosApi } from '../../api/macros';
import { adminApi } from '../../api/admin';
import { agentsApi } from '../../api/agents';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

const ACTION_TYPES = [
  { value: 'set_status', label: 'Set Status', valueType: 'status' },
  { value: 'set_urgency', label: 'Set Urgency', valueType: 'urgency' },
  { value: 'assign_agent', label: 'Assign Agent', valueType: 'agent' },
  { value: 'assign_department', label: 'Assign Department', valueType: 'department' },
  { value: 'add_label', label: 'Add Label', valueType: 'label' },
  { value: 'remove_label', label: 'Remove Label', valueType: 'label' },
  { value: 'send_reply', label: 'Send Reply', valueType: 'text' },
  { value: 'add_note', label: 'Add Internal Note', valueType: 'text' },
];

const defaultForm = { name: '', description: '', is_shared: true, actions: [] };

function ActionRow({ action, index, onChange, onRemove, statuses, urgencies, agents, departments, labels }) {
  const actionDef = ACTION_TYPES.find(a => a.value === action.action_type);

  const renderValueInput = () => {
    const options = actionDef?.valueType === 'status' ? statuses
      : actionDef?.valueType === 'urgency' ? urgencies
      : actionDef?.valueType === 'agent' ? agents
      : actionDef?.valueType === 'department' ? departments
      : actionDef?.valueType === 'label' ? labels
      : null;

    if (options) {
      return (
        <select
          className="input flex-1 text-sm"
          value={action.action_value?.id || ''}
          onChange={e => {
            const opt = options.find(o => String(o.id) === e.target.value);
            onChange(index, { ...action, action_value: { id: parseInt(e.target.value), name: opt?.name || opt?.display_name || '' } });
          }}
        >
          <option value="">Select...</option>
          {options.map(o => (
            <option key={o.id} value={o.id}>{o.name || o.display_name}</option>
          ))}
        </select>
      );
    }

    return (
      <textarea
        className="input flex-1 text-sm"
        rows={2}
        placeholder="Enter text..."
        value={action.action_value?.text || ''}
        onChange={e => onChange(index, { ...action, action_value: { text: e.target.value } })}
      />
    );
  };

  return (
    <div className="flex items-start gap-2 p-2 bg-gray-50 dark:bg-gray-750 rounded-lg">
      <GripVertical className="w-4 h-4 text-gray-300 mt-2 flex-shrink-0" />
      <span className="text-xs text-gray-400 mt-2.5 w-5 flex-shrink-0">{index + 1}.</span>
      <select
        className="input text-sm w-48 flex-shrink-0"
        value={action.action_type}
        onChange={e => onChange(index, { ...action, action_type: e.target.value, action_value: {} })}
      >
        <option value="">Select action...</option>
        {ACTION_TYPES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
      </select>
      {action.action_type && renderValueInput()}
      <button type="button" onClick={() => onRemove(index)} className="btn-ghost p-1.5 text-gray-300 hover:text-red-600 mt-0.5 flex-shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function AdminMacrosPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const { data: macros = [], isLoading } = useQuery({
    queryKey: queryKeys.macros.list(),
    queryFn: macrosApi.list,
  });
  const { data: statuses = [] } = useQuery({ queryKey: queryKeys.admin.statuses(), queryFn: adminApi.statuses.list });
  const { data: urgencies = [] } = useQuery({ queryKey: queryKeys.admin.urgency(), queryFn: adminApi.urgency.list });
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });
  const { data: labels = [] } = useQuery({ queryKey: queryKeys.admin.labels(), queryFn: adminApi.labels.list });

  const createMut = useMutation({
    mutationFn: macrosApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.macros.all }); toast.success('Macro created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => macrosApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.macros.all }); toast.success('Macro updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: macrosApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.macros.all }); toast.success('Macro deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const openEdit = async (macro) => {
    const full = await macrosApi.get(macro.id);
    setForm({ name: full.name, description: full.description || '', is_shared: full.is_shared, actions: full.actions || [] });
    setEditItem(full);
  };

  const addAction = () => {
    setForm(p => ({ ...p, actions: [...p.actions, { action_type: '', action_value: {} }] }));
  };

  const updateAction = (index, updated) => {
    setForm(p => { const a = [...p.actions]; a[index] = updated; return { ...p, actions: a }; });
  };

  const removeAction = (index) => {
    setForm(p => ({ ...p, actions: p.actions.filter((_, i) => i !== index) }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validActions = form.actions.filter(a => a.action_type);
    if (!validActions.length) { toast.error('Add at least one action'); return; }
    const data = { ...form, actions: validActions };
    if (editItem) updateMut.mutate({ id: editItem.id, ...data });
    else createMut.mutate(data);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Macros</h1>
          <p className="text-sm text-gray-500">Apply multiple ticket actions at once from the ticket detail view</p>
        </div>
        <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
          <Plus className="w-4 h-4" /> New Macro
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : macros.length === 0 ? (
          <div className="p-12 text-center">
            <Zap className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-400">No macros yet</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Name</th>
                <th className="table-th">Actions</th>
                <th className="table-th">Shared</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {macros.map(m => (
                <tr key={m.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td">
                    <p className="font-medium text-gray-900 dark:text-gray-100">{m.name}</p>
                    {m.description && <p className="text-xs text-gray-400 mt-0.5">{m.description}</p>}
                  </td>
                  <td className="table-td">
                    <span className="text-sm text-gray-600 dark:text-gray-300">{m.action_count} action{m.action_count !== 1 ? 's' : ''}</span>
                  </td>
                  <td className="table-td">
                    <span className={`badge ${m.is_shared ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-500'}`}>
                      {m.is_shared ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(m)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteMut.mutate(m.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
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

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Macro' : 'New Macro'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Name *</label>
              <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div>
              <label className="label">Description</label>
              <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input type="checkbox" checked={form.is_shared} onChange={e => setForm(p => ({ ...p, is_shared: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
            Shared with all agents
          </label>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Actions</label>
              <button type="button" onClick={addAction} className="btn-ghost text-xs text-blue-600 hover:text-blue-700">
                <Plus className="w-3.5 h-3.5" /> Add Action
              </button>
            </div>
            {form.actions.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4 border border-dashed border-gray-200 rounded-lg">
                No actions yet. Click "Add Action" to start.
              </p>
            ) : (
              <div className="space-y-2">
                {form.actions.map((action, i) => (
                  <ActionRow
                    key={i}
                    action={action}
                    index={i}
                    onChange={updateAction}
                    onRemove={removeAction}
                    statuses={statuses}
                    urgencies={urgencies}
                    agents={agents}
                    departments={departments}
                    labels={labels}
                  />
                ))}
              </div>
            )}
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
