import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2, GitBranch, ToggleLeft, ToggleRight, X, ChevronRight } from 'lucide-react';
import { automationsApi } from '../../api/automations';
import { adminApi } from '../../api/admin';
import { agentsApi } from '../../api/agents';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

// ─── Condition Configuration ──────────────────────────────────────────────────
const CONDITION_FIELDS = [
  { value: 'subject', label: 'Subject', operators: ['contains', 'not_contains', 'equals', 'not_equals'] },
  { value: 'description', label: 'Description', operators: ['contains', 'not_contains'] },
  { value: 'requester_email', label: 'Requester Email', operators: ['contains', 'equals', 'not_equals'] },
  { value: 'urgency_id', label: 'Urgency', operators: ['equals', 'not_equals'], valueType: 'urgency' },
  { value: 'department_id', label: 'Department', operators: ['equals', 'not_equals', 'is_set', 'is_not_set'], valueType: 'department' },
  { value: 'status_id', label: 'Status', operators: ['equals', 'not_equals'], valueType: 'status' },
  { value: 'assigned_agent_id', label: 'Assigned Agent', operators: ['equals', 'not_equals', 'is_set', 'is_not_set'], valueType: 'agent' },
];

const OPERATORS = {
  contains: 'contains',
  not_contains: 'does not contain',
  equals: 'equals',
  not_equals: 'does not equal',
  is_set: 'is set',
  is_not_set: 'is not set',
};

// ─── Action Configuration ─────────────────────────────────────────────────────
const ACTION_TYPES = [
  { value: 'assign_agent', label: 'Assign to Agent', valueType: 'agent' },
  { value: 'assign_department', label: 'Assign to Department', valueType: 'department' },
  { value: 'set_status', label: 'Set Status', valueType: 'status' },
  { value: 'set_urgency', label: 'Set Urgency', valueType: 'urgency' },
  { value: 'add_label', label: 'Add Label', valueType: 'label' },
  { value: 'send_reply', label: 'Send Auto-Reply', valueType: 'text' },
];

const defaultCondition = { field: '', operator: 'contains', value: '' };
const defaultAction = { action_type: '', action_value: {} };
const defaultForm = {
  name: '',
  description: '',
  trigger_event: 'ticket_created',
  condition_match: 'all',
  conditions: [],
  actions: [],
};

// ─── ConditionRow ─────────────────────────────────────────────────────────────
function ConditionRow({ cond, index, onChange, onRemove, statuses, urgencies, agents, departments }) {
  const fieldDef = CONDITION_FIELDS.find(f => f.value === cond.field);
  const operators = fieldDef?.operators || ['contains', 'not_contains', 'equals', 'not_equals'];
  const needsValue = !['is_set', 'is_not_set'].includes(cond.operator);

  const getValueOptions = () => {
    if (!fieldDef?.valueType) return null;
    if (fieldDef.valueType === 'status') return statuses;
    if (fieldDef.valueType === 'urgency') return urgencies;
    if (fieldDef.valueType === 'agent') return agents;
    if (fieldDef.valueType === 'department') return departments;
    return null;
  };

  const options = getValueOptions();

  return (
    <div className="flex items-start gap-2 p-2 bg-gray-50 dark:bg-gray-750 rounded-lg border border-gray-200 dark:border-gray-600">
      <span className="text-xs text-gray-400 mt-2.5 w-5 flex-shrink-0">{index + 1}.</span>

      {/* Field */}
      <select
        className="input text-sm w-40 flex-shrink-0"
        value={cond.field}
        onChange={e => onChange(index, { ...cond, field: e.target.value, operator: 'contains', value: '' })}
      >
        <option value="">Field...</option>
        {CONDITION_FIELDS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>

      {/* Operator */}
      {cond.field && (
        <select
          className="input text-sm w-40 flex-shrink-0"
          value={cond.operator}
          onChange={e => onChange(index, { ...cond, operator: e.target.value })}
        >
          {operators.map(op => <option key={op} value={op}>{OPERATORS[op]}</option>)}
        </select>
      )}

      {/* Value */}
      {cond.field && needsValue && (
        options ? (
          <select
            className="input text-sm flex-1"
            value={cond.value}
            onChange={e => onChange(index, { ...cond, value: e.target.value })}
          >
            <option value="">Select...</option>
            {options.map(o => <option key={o.id} value={String(o.id)}>{o.name || o.display_name}</option>)}
          </select>
        ) : (
          <input
            className="input text-sm flex-1"
            placeholder="Value..."
            value={cond.value}
            onChange={e => onChange(index, { ...cond, value: e.target.value })}
          />
        )
      )}

      <button type="button" onClick={() => onRemove(index)} className="btn-ghost p-1.5 text-gray-300 hover:text-red-600 mt-0.5 flex-shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// ─── ActionRow ────────────────────────────────────────────────────────────────
function ActionRow({ action, index, onChange, onRemove, statuses, urgencies, agents, departments, labels }) {
  const actionDef = ACTION_TYPES.find(a => a.value === action.action_type);
  const valueType = actionDef?.valueType;

  const getOptions = () => {
    if (valueType === 'status') return statuses;
    if (valueType === 'urgency') return urgencies;
    if (valueType === 'agent') return agents;
    if (valueType === 'department') return departments;
    if (valueType === 'label') return labels;
    return null;
  };

  const options = getOptions();

  return (
    <div className="flex items-start gap-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
      <span className="text-xs text-gray-400 mt-2.5 w-5 flex-shrink-0">{index + 1}.</span>

      <select
        className="input text-sm w-48 flex-shrink-0"
        value={action.action_type}
        onChange={e => onChange(index, { ...action, action_type: e.target.value, action_value: {} })}
      >
        <option value="">Action...</option>
        {ACTION_TYPES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
      </select>

      {action.action_type && (
        options ? (
          <select
            className="input text-sm flex-1"
            value={action.action_value?.id || ''}
            onChange={e => {
              const opt = options.find(o => String(o.id) === e.target.value);
              onChange(index, { ...action, action_value: { id: parseInt(e.target.value), name: opt?.name || opt?.display_name || '' } });
            }}
          >
            <option value="">Select...</option>
            {options.map(o => <option key={o.id} value={o.id}>{o.name || o.display_name}</option>)}
          </select>
        ) : (
          <textarea
            className="input text-sm flex-1"
            rows={2}
            placeholder="Message text..."
            value={action.action_value?.text || ''}
            onChange={e => onChange(index, { ...action, action_value: { text: e.target.value } })}
          />
        )
      )}

      <button type="button" onClick={() => onRemove(index)} className="btn-ghost p-1.5 text-gray-300 hover:text-red-600 mt-0.5 flex-shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export function AdminAutomationsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const { data: rules = [], isLoading } = useQuery({
    queryKey: queryKeys.automations.list(),
    queryFn: automationsApi.list,
  });
  const { data: statuses = [] } = useQuery({ queryKey: queryKeys.admin.statuses(), queryFn: adminApi.statuses.list });
  const { data: urgencies = [] } = useQuery({ queryKey: queryKeys.admin.urgency(), queryFn: adminApi.urgency.list });
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });
  const { data: labels = [] } = useQuery({ queryKey: queryKeys.admin.labels(), queryFn: adminApi.labels.list });

  const createMut = useMutation({
    mutationFn: automationsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.automations.all }); toast.success('Rule created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => automationsApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.automations.all }); toast.success('Rule updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: automationsApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.automations.all }); toast.success('Rule deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: automationsApi.toggle,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.automations.all }),
    onError: (e) => toast.error(e.message),
  });

  const openEdit = async (rule) => {
    const full = await automationsApi.get(rule.id);
    setForm({
      name: full.name,
      description: full.description || '',
      trigger_event: full.trigger_event,
      condition_match: full.condition_match,
      conditions: full.conditions || [],
      actions: full.actions || [],
    });
    setEditItem(full);
  };

  const addCondition = () => setForm(p => ({ ...p, conditions: [...p.conditions, { ...defaultCondition }] }));
  const updateCondition = (i, c) => setForm(p => { const a = [...p.conditions]; a[i] = c; return { ...p, conditions: a }; });
  const removeCondition = (i) => setForm(p => ({ ...p, conditions: p.conditions.filter((_, idx) => idx !== i) }));

  const addAction = () => setForm(p => ({ ...p, actions: [...p.actions, { ...defaultAction }] }));
  const updateAction = (i, a) => setForm(p => { const arr = [...p.actions]; arr[i] = a; return { ...p, actions: arr }; });
  const removeAction = (i) => setForm(p => ({ ...p, actions: p.actions.filter((_, idx) => idx !== i) }));

  const handleSubmit = (e) => {
    e.preventDefault();
    const validActions = form.actions.filter(a => a.action_type);
    if (!validActions.length) { toast.error('Add at least one action'); return; }
    const data = {
      ...form,
      conditions: form.conditions.filter(c => c.field),
      actions: validActions,
    };
    if (editItem) updateMut.mutate({ id: editItem.id, ...data });
    else createMut.mutate(data);
  };

  const sharedProps = { statuses, urgencies, agents, departments, labels };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Business Rules / Automations</h1>
          <p className="text-sm text-gray-500">Auto-route and process tickets based on conditions</p>
        </div>
        <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
          <Plus className="w-4 h-4" /> New Rule
        </button>
      </div>

      {/* Rules list */}
      <div className="space-y-3">
        {isLoading ? <PageLoader /> : rules.length === 0 ? (
          <div className="card p-12 text-center">
            <GitBranch className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-500">No automation rules yet</p>
            <p className="text-xs text-gray-400 mt-1">Create rules to auto-assign, label, or respond to tickets based on conditions</p>
            <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary mt-4 text-sm">
              <Plus className="w-4 h-4" /> Create First Rule
            </button>
          </div>
        ) : rules.map(rule => (
          <div key={rule.id} className={`card p-4 border-l-4 ${rule.is_active ? 'border-l-blue-500' : 'border-l-gray-300 dark:border-l-gray-600'}`}>
            <div className="flex items-start gap-4">
              <button
                onClick={() => toggleMut.mutate(rule.id)}
                className={`mt-0.5 flex-shrink-0 ${rule.is_active ? 'text-blue-600' : 'text-gray-300'} hover:opacity-80`}
                title={rule.is_active ? 'Disable rule' : 'Enable rule'}
              >
                {rule.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-gray-900 dark:text-gray-100">{rule.name}</h3>
                  {!rule.is_active && <span className="badge bg-gray-100 dark:bg-gray-600 text-gray-400 dark:text-gray-300 text-xs">disabled</span>}
                </div>
                {rule.description && <p className="text-xs text-gray-400 mt-0.5">{rule.description}</p>}
                <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                  <span className="bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">
                    Trigger: {rule.trigger_event === 'ticket_created' ? 'Ticket Created' : 'Ticket Updated'}
                  </span>
                  <span>{rule.condition_count} condition{rule.condition_count !== 1 ? 's' : ''}</span>
                  <ChevronRight className="w-3 h-3" />
                  <span className="text-blue-600">{rule.action_count} action{rule.action_count !== 1 ? 's' : ''}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => openEdit(rule)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => deleteMut.mutate(rule.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Rule Editor Modal */}
      <Modal
        isOpen={showForm || !!editItem}
        onClose={() => { setShowForm(false); setEditItem(null); }}
        title={editItem ? `Edit Rule: ${editItem.name}` : 'New Automation Rule'}
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Basic info */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Rule Name *</label>
              <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Auto-assign Password Resets" />
            </div>
            <div>
              <label className="label">Description</label>
              <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            </div>
          </div>

          {/* Trigger */}
          <div>
            <label className="label">Trigger Event *</label>
            <div className="flex gap-3">
              {[['ticket_created', 'When ticket is created'], ['ticket_updated', 'When ticket is updated']].map(([val, label]) => (
                <label key={val} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${form.trigger_event === val ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                  <input type="radio" name="trigger" value={val} checked={form.trigger_event === val} onChange={() => setForm(p => ({ ...p, trigger_event: val }))} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {/* Conditions */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <label className="label mb-0">Conditions</label>
                <select
                  className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600"
                  value={form.condition_match}
                  onChange={e => setForm(p => ({ ...p, condition_match: e.target.value }))}
                >
                  <option value="all">Match ALL</option>
                  <option value="any">Match ANY</option>
                </select>
              </div>
              <button type="button" onClick={addCondition} className="btn-ghost text-xs text-blue-600">
                <Plus className="w-3.5 h-3.5" /> Add Condition
              </button>
            </div>
            {form.conditions.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3 border border-dashed rounded-lg">
                No conditions — rule applies to all tickets
              </p>
            ) : (
              <div className="space-y-2">
                {form.conditions.map((cond, i) => (
                  <ConditionRow
                    key={i}
                    cond={cond}
                    index={i}
                    onChange={updateCondition}
                    onRemove={removeCondition}
                    {...sharedProps}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Actions (Then...)</label>
              <button type="button" onClick={addAction} className="btn-ghost text-xs text-blue-600">
                <Plus className="w-3.5 h-3.5" /> Add Action
              </button>
            </div>
            {form.actions.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3 border border-dashed rounded-lg">
                Add at least one action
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
                    {...sharedProps}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save Rule' : 'Create Rule'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
