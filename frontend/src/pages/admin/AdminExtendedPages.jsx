/**
 * AdminExtendedPages.jsx
 * Stub pages for all missing DeskPro-parity admin sections.
 * Each page follows the same design system as existing admin pages.
 * Wire up API calls as backend endpoints are added.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Edit2, Trash2, Users, Shield, AlertTriangle,
  Clock, Shuffle, GitBranch, FileText, List, Star,
  Layers, AlertCircle, Lightbulb, CheckCircle2, Mail,
  ScrollText, Calendar, Moon, ChevronRight, Info,
  RefreshCw, ToggleLeft, ToggleRight, X,
  AppWindow, PanelTop, Hash, BarChart, Webhook, Key, Lock, Puzzle, Link2,
  Bug, Sparkles, Wrench, Upload, Paperclip, Image as ImageIcon, FileIcon
} from 'lucide-react';
import { Modal } from '../../components/shared/Modal';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import { adminApi } from '../../api/admin';
import { agentsApi } from '../../api/agents';
import { useAuth } from '../../auth/AuthProvider';
import { queryKeys } from '../../utils/queryKeys';
import { settingsApi } from '../../api/settings';
import { escalationsApi } from '../../api/escalations';
import toast from 'react-hot-toast';

// ─── Confirm hook ─────────────────────────────────────────────────────────────

function useConfirmAction() {
  const [state, setState] = useState({ open: false, title: '', message: '', onConfirm: null });
  const confirm = (title, message, onConfirm) => setState({ open: true, title, message, onConfirm });
  const close = () => setState(s => ({ ...s, open: false }));
  const dialog = (
    <ConfirmDialog
      isOpen={state.open}
      onClose={close}
      onConfirm={() => { close(); state.onConfirm?.(); }}
      title={state.title}
      message={state.message}
      confirmLabel="Delete"
      variant="danger"
    />
  );
  return { confirm, dialog };
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

function PageHeader({ icon: Icon, title, description, action }) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-blue-50 dark:bg-blue-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{title}</h1>
          {description && <p className="text-sm text-gray-500 mt-0.5">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function ComingSoonBanner({ feature }) {
  return (
    <div className="rounded-xl border border-blue-100 dark:border-blue-900 bg-blue-50 dark:bg-blue-900/20 p-6 text-center">
      <Info className="w-8 h-8 text-blue-400 mx-auto mb-3" />
      <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
        {feature} configuration will be available here once the backend endpoint is connected.
      </p>
      <p className="text-xs text-blue-500 mt-1">The UI is ready — add the API route in backend/src/routes to activate.</p>
    </div>
  );
}

function EmptyCard({ icon: Icon, title, subtitle, onAdd, addLabel = 'Add New' }) {
  return (
    <div className="card p-12 text-center">
      <Icon className="w-10 h-10 text-gray-300 mx-auto mb-3" />
      <p className="text-sm font-medium text-gray-500">{title}</p>
      {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
      {onAdd && (
        <button onClick={onAdd} className="btn-primary mt-4 text-sm">
          <Plus className="w-4 h-4" /> {addLabel}
        </button>
      )}
    </div>
  );
}

// ─── 1. Teams ─────────────────────────────────────────────────────────────────

export function AdminTeamsPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const defaultForm = { name: '', description: '', department_id: '' };
  const [form, setForm] = useState(defaultForm);

  const { agent: currentAgent } = useAuth();
  const isSuperAdmin = currentAgent?.role === 'super_admin';

  const { data: allTeams = [], isLoading } = useQuery({
    queryKey: ['admin', 'teams'],
    queryFn: adminApi.teams.list,
  });

  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });

  // Find current agent's department from the agents list
  const currentAgentFull = agents?.find(a => a.id === currentAgent?.id);
  const currentDeptId = currentAgentFull?.department_id;

  // Supervisors/admins only see teams in their own department; super_admin sees all
  const teams = isSuperAdmin ? allTeams : allTeams.filter(t => t.department_id === currentDeptId);

  const createMut = useMutation({
    mutationFn: (data) => adminApi.teams.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'teams'] }); toast.success('Team created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => adminApi.teams.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'teams'] }); toast.success('Team updated'); setEditItem(null); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => adminApi.teams.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'teams'] }); toast.success('Team deleted'); },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    const handler = () => { setForm({ ...defaultForm, department_id: isSuperAdmin ? '' : (currentDeptId || '') }); setShowForm(true); };
    window.addEventListener('open-add-team', handler);
    return () => window.removeEventListener('open-add-team', handler);
  }, [isSuperAdmin, currentDeptId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = { ...form, department_id: form.department_id ? parseInt(form.department_id) : null };
    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...payload });
    } else {
      createMut.mutate(payload);
    }
  };

  const openEdit = (t) => {
    setForm({ name: t.name, description: t.description || '', department_id: t.department_id || '' });
    setEditItem(t);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">

      {isLoading ? <PageLoader /> : teams.length === 0 ? (
        <EmptyCard
          icon={Users}
          title="No teams configured"
          subtitle="Create teams to route tickets to specific agent groups (e.g. L1 Support, L2 Escalation, Network)"
          onAdd={() => setShowForm(true)}
          addLabel="Create First Team"
        />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Team Name</th>
                <th className="table-th">Department</th>
                <th className="table-th">Members</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {teams.map(t => (
                <tr key={t.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td">
                    <p className="font-medium text-gray-900 dark:text-gray-100">{t.name}</p>
                    {t.description && <p className="text-xs text-gray-400 mt-0.5">{t.description}</p>}
                  </td>
                  <td className="table-td text-sm text-gray-500">{t.department_name || '—'}</td>
                  <td className="table-td text-sm text-gray-500">{t.member_count ?? 0} agents</td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(t)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {isSuperAdmin && (
                        <button onClick={() => confirmAction('Delete Team', 'Are you sure you want to delete this team? This action cannot be undone.', () => deleteMut.mutate(t.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Team' : 'New Team'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Team Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. L1 Support, Network Team" />
          </div>
          <div>
            <label className="label">Department</label>
            <select className="input" value={form.department_id} onChange={e => setForm(p => ({ ...p, department_id: e.target.value }))} disabled={!isSuperAdmin}>
              <option value="">— No department —</option>
              {(isSuperAdmin ? departments : departments.filter(d => d.id === currentDeptId)).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
}

// ─── 2. Permission Groups ─────────────────────────────────────────────────────

export function AdminPermissionGroupsPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const defaultForm = { name: '', description: '', can_manage_tickets: true, can_manage_users: false, can_view_reports: false, can_manage_kb: false, can_admin: false };
  const [form, setForm] = useState(defaultForm);

  const PERMS = [
    { key: 'can_manage_tickets', label: 'Manage all tickets (view, assign, resolve)' },
    { key: 'can_manage_users', label: 'Manage users & organizations' },
    { key: 'can_view_reports', label: 'View reports & analytics' },
    { key: 'can_manage_kb', label: 'Manage knowledge base articles' },
    { key: 'can_admin', label: 'Full admin access (all settings)' },
  ];

  const PERM_LABELS = { can_manage_tickets: 'Manage tickets', can_manage_users: 'Manage users', can_view_reports: 'View reports', can_manage_kb: 'Manage KB', can_admin: 'Full admin' };

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['admin', 'permission-groups'],
    queryFn: adminApi.permissionGroups.list,
  });

  const createMut = useMutation({
    mutationFn: (data) => adminApi.permissionGroups.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'permission-groups'] }); toast.success('Group created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => adminApi.permissionGroups.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'permission-groups'] }); toast.success('Group updated'); setEditItem(null); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => adminApi.permissionGroups.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'permission-groups'] }); toast.success('Group deleted'); },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    const handler = () => { setForm(defaultForm); setShowForm(true); };
    window.addEventListener('open-add-permission-group', handler);
    return () => window.removeEventListener('open-add-permission-group', handler);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...form });
    } else {
      createMut.mutate(form);
    }
  };

  const openEdit = (g) => {
    setForm({ name: g.name, description: g.description || '', can_manage_tickets: g.can_manage_tickets, can_manage_users: g.can_manage_users, can_view_reports: g.can_view_reports, can_manage_kb: g.can_manage_kb, can_admin: g.can_admin });
    setEditItem(g);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">

      {isLoading ? <PageLoader /> : groups.length === 0 ? (
        <EmptyCard icon={Shield} title="No permission groups" subtitle="Create groups to control agent access levels" onAdd={() => setShowForm(true)} addLabel="Create First Group" />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Group Name</th>
                <th className="table-th">Permissions</th>
                <th className="table-th w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {groups.map(g => (
                <tr key={g.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td font-medium text-gray-900 dark:text-gray-100">{g.name}</td>
                  <td className="table-td">
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(PERM_LABELS).filter(([key]) => g[key]).map(([key, label]) => (
                        <span key={key} className="text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">{label}</span>
                      ))}
                    </div>
                  </td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(g)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => confirmAction('Delete Group', 'Are you sure you want to delete this permission group?', () => deleteMut.mutate(g.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Permission Group' : 'New Permission Group'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Group Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Supervisor, Read-Only Agent" />
          </div>
          <div>
            <label className="label">Permissions</label>
            <div className="space-y-2 mt-1">
              {PERMS.map(p => (
                <label key={p.key} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input type="checkbox" checked={!!form[p.key]} onChange={e => setForm(prev => ({ ...prev, [p.key]: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
                  {p.label}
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
      {confirmDialog}
    </div>
  );
}

// ─── 3. Escalations ───────────────────────────────────────────────────────────

const ESCALATION_TRIGGERS = [
  { value: 'sla_response_breach', label: 'SLA First Response Breached', hasDuration: false },
  { value: 'sla_resolution_breach', label: 'SLA Resolution Breached', hasDuration: false },
  { value: 'sla_response_warning', label: 'SLA Response Warning (80%)', hasDuration: false },
  { value: 'sla_resolution_warning', label: 'SLA Resolution Warning (80%)', hasDuration: false },
  { value: 'no_agent_assigned', label: 'Unassigned for...', hasDuration: true },
  { value: 'no_reply_from_agent', label: 'No agent reply for...', hasDuration: true },
];

const defaultEscForm = {
  name: '',
  trigger_type: 'sla_response_breach',
  duration_value: '',
  duration_unit: 'hours',
  escalate_to_agent_id: '',
  escalate_to_department_id: '',
  send_email: true,
  notify_email: '',
};

function durationToMinutes(value, unit) {
  const v = parseFloat(value);
  if (!v || v <= 0) return null;
  return unit === 'hours' ? Math.round(v * 60) : Math.round(v);
}

function minutesToDuration(minutes) {
  if (!minutes) return { value: '', unit: 'hours' };
  if (minutes >= 60 && minutes % 60 === 0) return { value: String(minutes / 60), unit: 'hours' };
  return { value: String(minutes), unit: 'minutes' };
}

export function AdminEscalationsPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultEscForm);

  const { data: rules = [], isLoading } = useQuery({
    queryKey: queryKeys.escalations.list(),
    queryFn: escalationsApi.list,
  });
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });

  const createMut = useMutation({
    mutationFn: escalationsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.escalations.all }); toast.success('Escalation rule created'); setShowForm(false); setForm(defaultEscForm); },
    onError: (e) => toast.error(e.response?.data?.message || e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => escalationsApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.escalations.all }); toast.success('Escalation rule updated'); setEditItem(null); setForm(defaultEscForm); },
    onError: (e) => toast.error(e.response?.data?.message || e.message),
  });

  const deleteMut = useMutation({
    mutationFn: escalationsApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.escalations.all }); toast.success('Escalation rule deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: escalationsApi.toggle,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.escalations.all }),
    onError: (e) => toast.error(e.message),
  });

  const openEdit = (rule) => {
    const dur = minutesToDuration(rule.trigger_duration_minutes);
    setForm({
      name: rule.name,
      trigger_type: rule.trigger_type,
      duration_value: dur.value,
      duration_unit: dur.unit,
      escalate_to_agent_id: rule.escalate_to_agent_id || '',
      escalate_to_department_id: rule.escalate_to_department_id || '',
      send_email: rule.send_email,
      notify_email: rule.notify_email || '',
    });
    setEditItem(rule);
  };

  const triggerDef = ESCALATION_TRIGGERS.find(t => t.value === form.trigger_type);
  const needsDuration = triggerDef?.hasDuration;

  const handleSubmit = (e) => {
    e.preventDefault();
    const data = {
      name: form.name,
      trigger_type: form.trigger_type,
      trigger_duration_minutes: needsDuration ? durationToMinutes(form.duration_value, form.duration_unit) : null,
      escalate_to_agent_id: form.escalate_to_agent_id || null,
      escalate_to_department_id: form.escalate_to_department_id || null,
      send_email: form.send_email,
      notify_email: form.notify_email || null,
    };
    if (needsDuration && !data.trigger_duration_minutes) {
      toast.error('Please enter a duration');
      return;
    }
    if (editItem) updateMut.mutate({ id: editItem.id, ...data });
    else createMut.mutate(data);
  };

  const formatDuration = (minutes) => {
    if (!minutes) return '';
    if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}h`;
    return `${minutes}m`;
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={AlertTriangle}
        title="Escalation Rules"
        description="Automatically escalate tickets when SLAs are breached or tickets go too long without attention"
        action={
          <button onClick={() => { setForm(defaultEscForm); setShowForm(true); }} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Escalation
          </button>
        }
      />

      {isLoading ? <PageLoader /> : rules.length === 0 ? (
        <EmptyCard
          icon={AlertTriangle}
          title="No escalation rules configured"
          subtitle="Create rules to auto-reassign or notify when SLAs breach (e.g. reassign to L2 if Critical ticket unresolved after 1h)"
          onAdd={() => { setForm(defaultEscForm); setShowForm(true); }}
          addLabel="Create First Rule"
        />
      ) : (
        <div className="space-y-3">
          {rules.map(rule => {
            const trig = ESCALATION_TRIGGERS.find(t => t.value === rule.trigger_type);
            return (
              <div key={rule.id} className={`card p-4 border-l-4 ${rule.is_active ? 'border-l-orange-500' : 'border-l-gray-300 dark:border-l-gray-600 opacity-60'}`}>
                <div className="flex items-start gap-4">
                  <button
                    onClick={() => toggleMut.mutate(rule.id)}
                    className={`mt-0.5 flex-shrink-0 ${rule.is_active ? 'text-orange-600' : 'text-gray-300'} hover:opacity-80`}
                    title={rule.is_active ? 'Disable' : 'Enable'}
                  >
                    {rule.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-gray-900 dark:text-gray-100">{rule.name}</h3>
                      {!rule.is_active && <span className="badge bg-gray-100 text-gray-400 text-xs">disabled</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-500 flex-wrap">
                      <span className="bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 px-2 py-0.5 rounded">
                        {trig?.label || rule.trigger_type}
                        {trig?.hasDuration && rule.trigger_duration_minutes ? ` ${formatDuration(rule.trigger_duration_minutes)}` : ''}
                      </span>
                      <ChevronRight className="w-3 h-3" />
                      <span className="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded">
                        {rule.escalate_to_agent_name ? `Agent: ${rule.escalate_to_agent_name}` : ''}
                        {rule.escalate_to_agent_name && rule.escalate_to_department_name ? ' + ' : ''}
                        {rule.escalate_to_department_name ? `Dept: ${rule.escalate_to_department_name}` : ''}
                        {!rule.escalate_to_agent_name && !rule.escalate_to_department_name ? 'Notify only' : ''}
                      </span>
                      {rule.send_email && rule.notify_email && (
                        <span className="text-gray-400">
                          <Mail className="w-3 h-3 inline mr-0.5" />{rule.notify_email}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => openEdit(rule)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => confirmAction('Delete Escalation', 'Are you sure you want to delete this escalation rule?', () => deleteMut.mutate(rule.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? `Edit: ${editItem.name}` : 'New Escalation Rule'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Rule Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Critical SLA Breach → L2" />
          </div>
          <div>
            <label className="label">Trigger *</label>
            <select className="input" value={form.trigger_type} onChange={e => setForm(p => ({ ...p, trigger_type: e.target.value }))}>
              {ESCALATION_TRIGGERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          {needsDuration && (
            <div>
              <label className="label">Duration *</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="1"
                  min="1"
                  className="input flex-1"
                  value={form.duration_value}
                  onChange={e => setForm(p => ({ ...p, duration_value: e.target.value }))}
                  placeholder="e.g. 2"
                  required
                />
                <select
                  className="input w-28"
                  value={form.duration_unit}
                  onChange={e => setForm(p => ({ ...p, duration_unit: e.target.value }))}
                >
                  <option value="hours">Hours</option>
                  <option value="minutes">Minutes</option>
                </select>
              </div>
            </div>
          )}
          <div>
            <label className="label">Escalate to Agent (optional)</label>
            <select className="input" value={form.escalate_to_agent_id} onChange={e => setForm(p => ({ ...p, escalate_to_agent_id: e.target.value }))}>
              <option value="">No reassignment</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Escalate to Department (optional)</label>
            <select className="input" value={form.escalate_to_department_id} onChange={e => setForm(p => ({ ...p, escalate_to_department_id: e.target.value }))}>
              <option value="">No change</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" checked={form.send_email} onChange={e => setForm(p => ({ ...p, send_email: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
            Send notification email
          </label>
          {form.send_email && (
            <div>
              <label className="label">Notify Email</label>
              <input className="input" type="email" value={form.notify_email} onChange={e => setForm(p => ({ ...p, notify_email: e.target.value }))} placeholder="manager@company.com" />
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
}

// ─── 4. Business Hours ────────────────────────────────────────────────────────

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function AdminBusinessHoursPage() {
  const [schedule, setSchedule] = useState(
    DAYS.reduce((acc, d) => ({ ...acc, [d]: { enabled: d !== 'Saturday' && d !== 'Sunday', start: '08:00', end: '17:00' } }), {})
  );
  const [saved, setSaved] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    toast.success('Business hours saved');
    setSaved(true);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <PageHeader
        icon={Clock}
        title="Business Hours"
        description="Define working hours so SLA timers only count during business time"
      />

      <form onSubmit={handleSave} className="card p-6">
        <div className="space-y-3">
          {DAYS.map(day => (
            <div key={day} className="flex items-center gap-4">
              <label className="flex items-center gap-2 w-36 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule[day].enabled}
                  onChange={e => setSchedule(p => ({ ...p, [day]: { ...p[day], enabled: e.target.checked } }))}
                  className="h-4 w-4 rounded text-blue-600"
                />
                <span className={`font-medium ${schedule[day].enabled ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400'}`}>{day}</span>
              </label>
              {schedule[day].enabled ? (
                <>
                  <input
                    type="time"
                    value={schedule[day].start}
                    onChange={e => setSchedule(p => ({ ...p, [day]: { ...p[day], start: e.target.value } }))}
                    className="input w-32 text-sm"
                  />
                  <span className="text-gray-400 text-sm">to</span>
                  <input
                    type="time"
                    value={schedule[day].end}
                    onChange={e => setSchedule(p => ({ ...p, [day]: { ...p[day], end: e.target.value } }))}
                    className="input w-32 text-sm"
                  />
                </>
              ) : (
                <span className="text-sm text-gray-400 italic">Closed</span>
              )}
            </div>
          ))}
        </div>
        <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700 flex justify-end">
          <button type="submit" className="btn-primary">Save Business Hours</button>
        </div>
      </form>
    </div>
  );
}

// ─── 5. Vacation / Holiday Sets ───────────────────────────────────────────────

export function AdminVacationSetsPage() {
  const [showForm, setShowForm] = useState(false);
  const [holidays, setHolidays] = useState([
    { id: 1, name: "New Year's Day", date: '2025-01-01' },
    { id: 2, name: 'Memorial Day', date: '2025-05-26' },
    { id: 3, name: 'Independence Day', date: '2025-07-04' },
    { id: 4, name: 'Labor Day', date: '2025-09-01' },
    { id: 5, name: 'Thanksgiving', date: '2025-11-27' },
    { id: 6, name: 'Christmas Day', date: '2025-12-25' },
  ]);
  const [form, setForm] = useState({ name: '', date: '' });

  const handleAdd = (e) => {
    e.preventDefault();
    setHolidays(p => [...p, { id: Date.now(), ...form }]);
    toast.success('Holiday added');
    setShowForm(false);
    setForm({ name: '', date: '' });
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <PageHeader
        icon={Moon}
        title="Vacation & Holiday Sets"
        description="Define holidays so SLA timers pause on those days"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> Add Holiday
          </button>
        }
      />

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th className="table-th">Holiday Name</th>
              <th className="table-th">Date</th>
              <th className="table-th w-16"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {holidays.map(h => (
              <tr key={h.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                <td className="table-td font-medium text-gray-900 dark:text-gray-100">{h.name}</td>
                <td className="table-td text-sm text-gray-500">{h.date}</td>
                <td className="table-td">
                  <button onClick={() => setHolidays(p => p.filter(x => x.id !== h.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="Add Holiday" size="sm">
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="label">Holiday Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Christmas Day" />
          </div>
          <div>
            <label className="label">Date *</label>
            <input type="date" className="input" required value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 6. Round Robin ───────────────────────────────────────────────────────────

export function AdminRoundRobinPage() {
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const [enabled, setEnabled] = useState(false);
  const [form, setForm] = useState({ mode: 'all_agents', max_tickets: 10, skip_offline: true });

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <PageHeader
        icon={Shuffle}
        title="Round Robin Assignment"
        description="Automatically distribute new tickets evenly across agents so no one is overloaded"
      />

      <div className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Enable Round Robin</p>
            <p className="text-xs text-gray-400">When enabled, unassigned tickets are auto-assigned on creation</p>
          </div>
          <button
            type="button"
            onClick={() => setEnabled(v => !v)}
            className={`text-2xl transition-colors ${enabled ? 'text-green-500' : 'text-red-500'}`}
          >
            {enabled ? <ToggleRight /> : <ToggleLeft />}
          </button>
        </div>

        {enabled && (
          <>
            <div>
              <label className="label">Assignment Mode</label>
              <div className="space-y-2">
                {[
                  ['all_agents', 'All active agents', 'Rotate across every online agent'],
                  ['by_team', 'By team', 'Rotate within the ticket\'s department team'],
                  ['by_workload', 'Balanced by workload', 'Assign to agent with fewest open tickets'],
                ].map(([val, label, desc]) => (
                  <label key={val} className={`flex items-start gap-2 p-3 rounded-lg border cursor-pointer text-sm transition-colors ${form.mode === val ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'}`}>
                    <input type="radio" name="mode" value={val} checked={form.mode === val} onChange={() => setForm(p => ({ ...p, mode: val }))} className="mt-0.5" />
                    <div>
                      <p className={`font-medium ${form.mode === val ? 'text-blue-700' : 'text-gray-700 dark:text-gray-300'}`}>{label}</p>
                      <p className="text-xs text-gray-400">{desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Max tickets per agent (cap)</label>
              <input type="number" min="1" max="100" className="input w-32" value={form.max_tickets} onChange={e => setForm(p => ({ ...p, max_tickets: parseInt(e.target.value) }))} />
              <p className="text-xs text-gray-400 mt-1">Skip agents who already have this many open tickets</p>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={form.skip_offline} onChange={e => setForm(p => ({ ...p, skip_offline: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
              Skip agents who are offline
            </label>
          </>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex justify-end">
          <button onClick={() => toast.success('Round Robin settings saved')} className="btn-primary">Save Settings</button>
        </div>
      </div>
    </div>
  );
}

// ─── 7. Routing Rules ─────────────────────────────────────────────────────────

export function AdminRoutingPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const defaultForm = { name: '', criteria_type: 'sender_email', criteria_value: '', target_department_id: '', target_agent_id: '' };
  const [form, setForm] = useState(defaultForm);

  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });
  const { data: rules = [], isLoading } = useQuery({ queryKey: ['admin', 'routing-rules'], queryFn: adminApi.routingRules.list });

  const CRITERIA = [
    { value: 'sender_email', label: 'Sender email address', placeholder: 'e.g. christopher.lampkin@nourison.com' },
    { value: 'sender_domain', label: 'Sender email domain', placeholder: 'e.g. vendor.com' },
    { value: 'receiving_email', label: 'Receiving email address', placeholder: 'e.g. helpdesk@nourison.com' },
    { value: 'keyword', label: 'Subject contains keyword', placeholder: 'e.g. password reset' },
  ];

  const criteriaLabel = (type) => CRITERIA.find(c => c.value === type)?.label || type;
  const criteriaPlaceholder = (type) => CRITERIA.find(c => c.value === type)?.placeholder || '';

  const createMut = useMutation({
    mutationFn: (data) => adminApi.routingRules.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'routing-rules'] }); toast.success('Rule created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.response?.data?.message || e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => adminApi.routingRules.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'routing-rules'] }); toast.success('Rule updated'); setEditItem(null); setForm(defaultForm); },
    onError: (e) => toast.error(e.response?.data?.message || e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => adminApi.routingRules.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'routing-rules'] }); toast.success('Rule deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: (rule) => adminApi.routingRules.update(rule.id, { ...rule, is_active: !rule.is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'routing-rules'] }),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = { ...form, target_department_id: form.target_department_id || null, target_agent_id: form.target_agent_id || null };
    if (editItem) { updateMut.mutate({ id: editItem.id, ...payload }); }
    else { createMut.mutate(payload); }
  };

  const openEdit = (rule) => {
    setForm({
      name: rule.name, criteria_type: rule.criteria_type, criteria_value: rule.criteria_value || '',
      target_department_id: rule.target_department_id || '', target_agent_id: rule.target_agent_id || '',
    });
    setEditItem(rule);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <PageHeader
        icon={GitBranch}
        title="Routing Rules"
        description="Route incoming tickets to the right department and agent based on sender, email, or keyword"
        action={
          <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Rule
          </button>
        }
      />

      <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-700 dark:text-amber-300">
        <strong>Tip:</strong> Routing Rules run before Automations on every incoming email. Rules are evaluated top-to-bottom — the first matching rule wins.
      </div>

      {isLoading ? <PageLoader /> : rules.length === 0 ? (
        <EmptyCard icon={GitBranch} title="No routing rules" subtitle="Create your first rule to auto-route tickets by sender, domain, or keyword" onAdd={() => setShowForm(true)} addLabel="Create First Rule" />
      ) : (
        <div className="space-y-3">
          {rules.map(rule => (
            <div key={rule.id} className={`card p-4 border-l-4 ${rule.is_active ? 'border-l-green-500' : 'border-l-gray-300 dark:border-l-gray-600 opacity-60'}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{rule.name}</p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-gray-500 flex-wrap">
                    <span className="bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">IF {criteriaLabel(rule.criteria_type)}: <strong>{rule.criteria_value}</strong></span>
                    <ChevronRight className="w-3 h-3" />
                    <span className="bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-2 py-0.5 rounded">
                      THEN {rule.department_name ? `Dept: ${rule.department_name}` : ''}{rule.department_name && rule.agent_name ? ' + ' : ''}{rule.agent_name ? `Agent: ${rule.agent_name}` : ''}
                      {!rule.department_name && !rule.agent_name && 'No action'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => toggleMut.mutate(rule)} className={rule.is_active ? 'text-green-500' : 'text-red-500'}>
                    {rule.is_active ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                  </button>
                  <button onClick={() => openEdit(rule)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => confirmAction('Delete Rule', 'Are you sure you want to delete this routing rule?', () => deleteMut.mutate(rule.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Rule' : 'New Routing Rule'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Rule Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Chris Lampkin → IT Support" />
          </div>
          <div>
            <label className="label">Match Criteria</label>
            <select className="input" value={form.criteria_type} onChange={e => setForm(p => ({ ...p, criteria_type: e.target.value }))}>
              {CRITERIA.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Criteria Value *</label>
            <input className="input" required value={form.criteria_value} onChange={e => setForm(p => ({ ...p, criteria_value: e.target.value }))} placeholder={criteriaPlaceholder(form.criteria_type)} />
          </div>
          <div>
            <label className="label">Assign to Department</label>
            <select className="input" value={form.target_department_id} onChange={e => setForm(p => ({ ...p, target_department_id: e.target.value }))}>
              <option value="">No change</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Assign to Agent</label>
            <select className="input" value={form.target_agent_id} onChange={e => setForm(p => ({ ...p, target_agent_id: e.target.value }))}>
              <option value="">No change</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Update' : 'Create Rule'}</button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
}

// ─── 8. Ticket Templates ──────────────────────────────────────────────────────

export function AdminTicketTemplatesPage() {
  const [showForm, setShowForm] = useState(false);
  const [templates, setTemplates] = useState([
    { id: 1, name: 'Password Reset', subject: 'Password Reset Request', description: 'User is unable to access their account due to password issues.', department: 'IT Support', urgency: 'Medium' },
    { id: 2, name: 'New Equipment Request', subject: 'Equipment Request - {name}', description: 'Request for new hardware or peripherals.', department: 'IT Support', urgency: 'Low' },
    { id: 3, name: 'VPN Access Issue', subject: 'VPN Not Connecting', description: 'User unable to connect to VPN.', department: 'Network', urgency: 'High' },
  ]);
  const [form, setForm] = useState({ name: '', subject: '', description: '', department: '', urgency: '' });
  const { data: departments = [] } = useQuery({ queryKey: queryKeys.admin.departments(), queryFn: adminApi.departments.list });
  const { data: urgencies = [] } = useQuery({ queryKey: queryKeys.admin.urgency(), queryFn: adminApi.urgency.list });

  const handleCreate = (e) => {
    e.preventDefault();
    setTemplates(p => [...p, { id: Date.now(), ...form }]);
    toast.success('Template created');
    setShowForm(false);
    setForm({ name: '', subject: '', description: '', department: '', urgency: '' });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={FileText}
        title="Ticket Templates"
        description="Pre-filled ticket templates for common request types — agents can create tickets from these with one click"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Template
          </button>
        }
      />

      <div className="grid gap-3">
        {templates.map(t => (
          <div key={t.id} className="card p-4 flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 dark:text-gray-100">{t.name}</p>
              <p className="text-sm text-gray-500 mt-0.5">{t.subject}</p>
              <p className="text-xs text-gray-400 mt-1 line-clamp-1">{t.description}</p>
              <div className="flex gap-2 mt-2">
                {t.department && <span className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">{t.department}</span>}
                {t.urgency && <span className="text-xs bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded">{t.urgency}</span>}
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
              <button onClick={() => setTemplates(p => p.filter(x => x.id !== t.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Ticket Template" size="sm">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="label">Template Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Password Reset" />
          </div>
          <div>
            <label className="label">Default Subject *</label>
            <input className="input" required value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))} placeholder="e.g. Password Reset Request" />
          </div>
          <div>
            <label className="label">Default Description</label>
            <textarea className="input" rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Pre-filled ticket body..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Department</label>
              <select className="input" value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))}>
                <option value="">— None —</option>
                {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Urgency</label>
              <select className="input" value={form.urgency} onChange={e => setForm(p => ({ ...p, urgency: e.target.value }))}>
                <option value="">— None —</option>
                {urgencies.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 9. Ticket Lists (Saved Views) ────────────────────────────────────────────

export function AdminTicketListsPage() {
  const [showForm, setShowForm] = useState(false);
  const [lists, setLists] = useState([
    { id: 1, name: 'Critical Unassigned', shared: true, filters: 'Urgency: Critical, Unassigned' },
    { id: 2, name: 'SLA Warning', shared: true, filters: 'SLA Warning flag = true' },
    { id: 3, name: 'My Open Tickets', shared: false, filters: 'Assigned to me, Status: Open' },
  ]);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={List}
        title="Saved Ticket Lists"
        description="Save filtered ticket views that appear in the sidebar for quick access by agents"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New List
          </button>
        }
      />

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th className="table-th">List Name</th>
              <th className="table-th">Filters</th>
              <th className="table-th w-24">Shared</th>
              <th className="table-th w-20"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {lists.map(l => (
              <tr key={l.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                <td className="table-td font-medium text-gray-900 dark:text-gray-100">{l.name}</td>
                <td className="table-td text-xs text-gray-500">{l.filters}</td>
                <td className="table-td">
                  <span className={`badge ${l.shared ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-500'}`}>
                    {l.shared ? 'Shared' : 'Private'}
                  </span>
                </td>
                <td className="table-td">
                  <div className="flex items-center gap-1">
                    <button className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setLists(p => p.filter(x => x.id !== l.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Saved List" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); toast.success('List saved'); setShowForm(false); }} className="space-y-3">
          <div>
            <label className="label">List Name *</label>
            <input className="input" required placeholder="e.g. Critical Unassigned" />
          </div>
          <p className="text-xs text-gray-400">Filter builder will be wired to the ticket filter API — add conditions here.</p>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" defaultChecked className="h-4 w-4 rounded text-blue-600" />
            Share with all agents
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 10. CSAT / Satisfaction ──────────────────────────────────────────────────

export function AdminSatisfactionPage() {
  const [form, setForm] = useState({
    enabled: true,
    send_after_hours: 1,
    question: 'How satisfied were you with the support you received?',
    include_comment: true,
    send_to: 'requester',
  });

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <PageHeader
        icon={Star}
        title="Customer Satisfaction (CSAT)"
        description="Automatically survey users after tickets are resolved to measure agent performance"
      />

      <form onSubmit={(e) => { e.preventDefault(); toast.success('CSAT settings saved'); }} className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Enable CSAT Surveys</p>
            <p className="text-xs text-gray-400">Send satisfaction survey when tickets are resolved</p>
          </div>
          <button type="button" onClick={() => setForm(p => ({ ...p, enabled: !p.enabled }))} className={`text-2xl ${form.enabled ? 'text-green-500' : 'text-red-500'}`}>
            {form.enabled ? <ToggleRight /> : <ToggleLeft />}
          </button>
        </div>

        {form.enabled && (
          <>
            <div>
              <label className="label">Send survey after (hours after resolution)</label>
              <input type="number" min="0" max="72" className="input w-32" value={form.send_after_hours} onChange={e => setForm(p => ({ ...p, send_after_hours: parseInt(e.target.value) }))} />
            </div>
            <div>
              <label className="label">Survey Question</label>
              <input className="input" value={form.question} onChange={e => setForm(p => ({ ...p, question: e.target.value }))} />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={form.include_comment} onChange={e => setForm(p => ({ ...p, include_comment: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
              Include optional comment field
            </label>

            <div className="p-4 bg-gray-50 dark:bg-gray-750 rounded-lg">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Survey Preview</p>
              <p className="text-sm text-gray-700 dark:text-gray-300">{form.question}</p>
              <div className="flex gap-3 mt-3">
                {['😞', '😐', '🙂', '😊', '😄'].map((e, i) => (
                  <button key={i} type="button" className="text-2xl hover:scale-110 transition-transform">{e}</button>
                ))}
              </div>
              {form.include_comment && (
                <textarea className="input mt-3 text-sm" rows={2} placeholder="Any additional comments? (optional)" disabled />
              )}
            </div>
          </>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex justify-end">
          <button type="submit" className="btn-primary">Save Settings</button>
        </div>
      </form>
    </div>
  );
}

// ─── 11. Snippet Categories ───────────────────────────────────────────────────

export function AdminSnippetCategoriesPage() {
  const [showForm, setShowForm] = useState(false);
  const [categories, setCategories] = useState([
    { id: 1, name: 'Greetings', count: 3 },
    { id: 2, name: 'Password Resets', count: 2 },
    { id: 3, name: 'Closings', count: 4 },
  ]);
  const [form, setForm] = useState({ name: '' });

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <PageHeader
        icon={Layers}
        title="Snippet Categories"
        description="Organise canned reply snippets into categories so agents can find them quickly"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Category
          </button>
        }
      />

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th className="table-th">Category Name</th>
              <th className="table-th w-32">Snippets</th>
              <th className="table-th w-20"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {categories.map(c => (
              <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                <td className="table-td font-medium text-gray-900 dark:text-gray-100">{c.name}</td>
                <td className="table-td text-sm text-gray-500">{c.count} snippets</td>
                <td className="table-td">
                  <div className="flex items-center gap-1">
                    <button className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setCategories(p => p.filter(x => x.id !== c.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Snippet Category" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); setCategories(p => [...p, { id: Date.now(), name: form.name, count: 0 }]); toast.success('Category created'); setShowForm(false); setForm({ name: '' }); }} className="space-y-3">
          <div>
            <label className="label">Category Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm({ name: e.target.value })} placeholder="e.g. Greetings, Troubleshooting Steps" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 12. Problems & Incidents ─────────────────────────────────────────────────

export function AdminProblemsPage() {
  const [showForm, setShowForm] = useState(false);
  const [problems, setProblems] = useState([
    { id: 1, name: 'Email Server Outage - March 2025', status: 'resolved', linked: 12 },
    { id: 2, name: 'VPN Intermittent Disconnects', status: 'open', linked: 7 },
  ]);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={AlertCircle}
        title="Problems & Incidents"
        description="Group related tickets under a root cause problem — resolve the problem to close all linked tickets at once"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Problem
          </button>
        }
      />

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th className="table-th">Problem Name</th>
              <th className="table-th w-28">Status</th>
              <th className="table-th w-32">Linked Tickets</th>
              <th className="table-th w-20"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {problems.map(p => (
              <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                <td className="table-td font-medium text-gray-900 dark:text-gray-100">{p.name}</td>
                <td className="table-td">
                  <span className={`badge ${p.status === 'open' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                    {p.status}
                  </span>
                </td>
                <td className="table-td text-sm text-gray-500">{p.linked} tickets</td>
                <td className="table-td">
                  <div className="flex items-center gap-1">
                    <button className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setProblems(pp => pp.filter(x => x.id !== p.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Problem Record" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); toast.success('Problem created'); setShowForm(false); }} className="space-y-3">
          <div>
            <label className="label">Problem Name *</label>
            <input className="input" required placeholder="e.g. Exchange Server - Mail Delivery Failures" />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={3} placeholder="Root cause description..." />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 13. Ticket Deflection ────────────────────────────────────────────────────

export function AdminDeflectionPage() {
  const [form, setForm] = useState({ enabled: true, min_confidence: 70, show_results: 3, prompt_message: 'Did any of these articles answer your question?' });

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <PageHeader
        icon={Lightbulb}
        title="Ticket Deflection"
        description="Show relevant KB articles to users before they submit a ticket — reduces ticket volume automatically"
      />

      <form onSubmit={(e) => { e.preventDefault(); toast.success('Deflection settings saved'); }} className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Enable Deflection</p>
            <p className="text-xs text-gray-400">Suggest KB articles when users are typing a new ticket subject</p>
          </div>
          <button type="button" onClick={() => setForm(p => ({ ...p, enabled: !p.enabled }))} className={`text-2xl ${form.enabled ? 'text-green-500' : 'text-red-500'}`}>
            {form.enabled ? <ToggleRight /> : <ToggleLeft />}
          </button>
        </div>

        {form.enabled && (
          <>
            <div>
              <label className="label">Minimum confidence score (%)</label>
              <input type="range" min="50" max="95" className="w-full" value={form.min_confidence} onChange={e => setForm(p => ({ ...p, min_confidence: parseInt(e.target.value) }))} />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>50% (more results)</span>
                <span className="font-medium text-blue-600">{form.min_confidence}%</span>
                <span>95% (precise only)</span>
              </div>
            </div>
            <div>
              <label className="label">Max results to show</label>
              <input type="number" min="1" max="5" className="input w-20" value={form.show_results} onChange={e => setForm(p => ({ ...p, show_results: parseInt(e.target.value) }))} />
            </div>
            <div>
              <label className="label">Prompt message shown to user</label>
              <input className="input" value={form.prompt_message} onChange={e => setForm(p => ({ ...p, prompt_message: e.target.value }))} />
            </div>
          </>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex justify-end">
          <button type="submit" className="btn-primary">Save Settings</button>
        </div>
      </form>
    </div>
  );
}

// ─── 14. Approval Workflows ───────────────────────────────────────────────────

export function AdminApprovalsPage() {
  const [showForm, setShowForm] = useState(false);
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={CheckCircle2}
        title="Approval Workflows"
        description="Require manager approval before certain ticket types can be actioned (e.g. software installs, access requests)"
        action={
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Workflow
          </button>
        }
      />

      <EmptyCard
        icon={CheckCircle2}
        title="No approval workflows configured"
        subtitle="Create workflows to require approvals for sensitive actions (software installs, admin access grants, purchases)"
        onAdd={() => setShowForm(true)}
        addLabel="Create First Workflow"
      />

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Approval Workflow" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); toast.success('Workflow saved'); setShowForm(false); }} className="space-y-3">
          <div>
            <label className="label">Workflow Name *</label>
            <input className="input" required placeholder="e.g. Software Install Approval" />
          </div>
          <div>
            <label className="label">Trigger (which ticket type triggers approval)</label>
            <input className="input" placeholder="e.g. Label = Software Request" />
          </div>
          <div>
            <label className="label">Approver</label>
            <select className="input">
              <option value="">Select approver...</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 15. Email Channels ───────────────────────────────────────────────────────

export function AdminEmailChannelsPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const defaultForm = { name: '', description: '', email: '', imap_server: '', port: 993, encryption: 'SSL/TLS', imap_username: '', imap_password: '', auth_method: 'oauth2', default_department_id: '' };
  const [form, setForm] = useState(defaultForm);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [testingAuth, setTestingAuth] = useState(false);
  const [authResult, setAuthResult] = useState(null);

  // Listen for open-add-email event from Topbar
  useEffect(() => {
    const handler = () => { setEditItem(null); setForm(defaultForm); setTestResult(null); setAuthResult(null); setShowForm(true); };
    window.addEventListener('open-add-email', handler);
    return () => window.removeEventListener('open-add-email', handler);
  }, []);

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['admin', 'email-channels'],
    queryFn: adminApi.emailChannels.list,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['admin', 'departments'],
    queryFn: adminApi.departments.list,
  });

  const createMut = useMutation({
    mutationFn: (data) => adminApi.emailChannels.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'email-channels'] }); toast.success('Email account added'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => adminApi.emailChannels.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'email-channels'] }); toast.success('Email account updated'); setEditItem(null); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => adminApi.emailChannels.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'email-channels'] }); toast.success('Email account deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...form });
    } else {
      createMut.mutate(form);
    }
  };

  const openEdit = (a) => {
    setForm({
      name: a.name, description: a.description || '', email: a.email,
      imap_server: a.imap_server || '', port: a.port || 993, encryption: a.encryption || 'SSL/TLS',
      imap_username: a.imap_username || '', imap_password: a.has_credentials ? '••••••••' : '',
      auth_method: a.has_credentials ? 'password' : 'oauth2',
      default_department_id: a.default_department_id || '',
      delete_after_import: !!a.delete_after_import,
    });
    setEditItem(a);
    setTestResult(null);
    setAuthResult(null);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <PageHeader
        icon={Mail}
        title="Email Channels"
        description="Manage inbound email accounts that create tickets automatically when messages are received"
      />

      {isLoading ? <PageLoader /> : accounts.length === 0 ? (
        <EmptyCard icon={Mail} title="No email channels" subtitle="Add an email account to start receiving tickets via email" onAdd={() => setShowForm(true)} addLabel="Add Email Account" />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Account Name</th>
                <th className="table-th">Email Address</th>
                <th className="table-th">Department</th>
                <th className="table-th w-28">Status</th>
                <th className="table-th w-32">Connection</th>
                <th className="table-th w-28">Tickets Today</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {accounts.map(a => (
                <tr key={a.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td">
                        <p className="font-medium text-gray-900 dark:text-gray-100">{a.name}</p>
                        {a.description && <p className="text-xs text-gray-400">{a.description}</p>}
                      </td>
                  <td className="table-td text-sm text-gray-500 font-mono">{a.email}</td>
                  <td className="table-td text-sm text-gray-500">{a.department_name || '—'}</td>
                  <td className="table-td">
                    <span className={`badge ${a.status === 'active' ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400'}`}>{a.status}</span>
                  </td>
                  <td className="table-td">
                    <span className={`badge text-xs ${
                      a.connection_status === 'connected' ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                      a.connection_status === 'error' ? 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400' :
                      a.connection_status === 'connecting' ? 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                      'bg-gray-50 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                    }`}>{a.connection_status || 'disconnected'}</span>
                    {a.connection_status === 'error' && a.last_error && (
                      <p className="text-xs text-red-400 mt-0.5 truncate max-w-[140px]" title={a.last_error}>{a.last_error}</p>
                    )}
                  </td>
                  <td className="table-td text-sm text-gray-500">{a.tickets_today ?? 0}</td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(a)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => confirmAction('Delete Email Account', 'Are you sure you want to delete this email account?', () => deleteMut.mutate(a.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit Email Account' : 'Add Email Account'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Account Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. IT Helpdesk" />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="e.g. Main helpdesk inbox for IT support" />
          </div>
          <div>
            <label className="label">Email Address *</label>
            <input type="email" className="input" required value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="helpdesk@nourison.com" />
          </div>
          <div>
            <label className="label">Assign to Department</label>
            <select className="input" value={form.default_department_id} onChange={e => setForm(p => ({ ...p, default_department_id: e.target.value ? parseInt(e.target.value) : '' }))}>
              <option value="">None — no auto-assignment</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <p className="text-xs text-gray-400 mt-1">Emails received here will automatically be assigned to this department</p>
          </div>
          <div>
            <label className="label">Authentication Method</label>
            <select className="input" value={form.auth_method} onChange={e => setForm(p => ({ ...p, auth_method: e.target.value }))}>
              <option value="oauth2">OAuth2 (Office 365 — Graph API)</option>
              <option value="password">Password / App Password (IMAP)</option>
            </select>
            <p className="text-xs text-gray-400 mt-1">{form.auth_method === 'oauth2' ? 'Uses Azure AD app registration with Mail.Read permission — no password needed' : 'Basic authentication with IMAP server'}</p>
          </div>
          <div>
            <label className="label">{form.auth_method === 'oauth2' ? 'Mailbox Email' : 'IMAP Username'}</label>
            <input className="input" value={form.imap_username} onChange={e => setForm(p => ({ ...p, imap_username: e.target.value }))} placeholder="helpdesk@nourison.com" />
            <p className="text-xs text-gray-400 mt-1">{form.auth_method === 'oauth2' ? 'The Office 365 mailbox to monitor via Graph API' : 'Usually the full email address'}</p>
          </div>
          {form.auth_method === 'password' && (
            <>
              <div>
                <label className="label">IMAP Server</label>
                <input className="input" value={form.imap_server} onChange={e => setForm(p => ({ ...p, imap_server: e.target.value }))} placeholder="outlook.office365.com" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Port</label>
                  <input type="number" className="input" value={form.port} onChange={e => setForm(p => ({ ...p, port: parseInt(e.target.value) || 993 }))} />
                </div>
                <div>
                  <label className="label">Encryption</label>
                  <select className="input" value={form.encryption} onChange={e => setForm(p => ({ ...p, encryption: e.target.value }))}><option>SSL/TLS</option><option>STARTTLS</option></select>
                </div>
              </div>
              <div>
                <label className="label">IMAP Password / App Password</label>
                <input type="password" className="input" value={form.imap_password} onChange={e => setForm(p => ({ ...p, imap_password: e.target.value }))} placeholder={editItem?.has_credentials ? 'Leave blank to keep current' : 'Enter app password'} />
              </div>
            </>
          )}
          <div>
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={!!form.delete_after_import} onChange={e => setForm(p => ({ ...p, delete_after_import: e.target.checked }))} className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
              <span className="text-sm text-gray-700 dark:text-gray-300">Delete emails from mailbox after import</span>
            </label>
            <p className="text-xs text-gray-400 mt-1 ml-7">When enabled, emails are permanently deleted from the server mailbox after being processed into tickets</p>
          </div>
          <div className="space-y-2">
            {form.auth_method === 'password' && form.imap_server && (
              <>
                <button
                  type="button"
                  disabled={testing}
                  onClick={async () => {
                    setTesting(true);
                    setTestResult(null);
                    try {
                      const result = await adminApi.emailChannels.test({ imap_server: form.imap_server, port: form.port, encryption: form.encryption });
                      setTestResult(result);
                    } catch (err) {
                      setTestResult({ ok: false, error: err.message });
                    } finally {
                      setTesting(false);
                    }
                  }}
                  className="btn-secondary text-sm w-full"
                >
                  {testing ? 'Testing...' : 'Test IMAP Connection'}
                </button>
                {testResult && (
                  <p className={`text-xs mt-1 ${testResult.ok ? 'text-green-500' : 'text-red-500'}`}>
                    {testResult.ok ? testResult.message : testResult.error}
                  </p>
                )}
              </>
            )}
            {form.imap_username && (form.auth_method === 'oauth2' || (form.auth_method === 'password' && form.imap_password && form.imap_password !== '••••••••')) && (
              <button
                type="button"
                disabled={testingAuth}
                onClick={async () => {
                  setTestingAuth(true);
                  setAuthResult(null);
                  try {
                    const result = await adminApi.emailChannels.testAuth({
                      imap_server: form.imap_server, port: form.port, encryption: form.encryption,
                      imap_username: form.imap_username, imap_password: form.imap_password,
                      auth_method: form.auth_method,
                    });
                    setAuthResult(result);
                  } catch (err) {
                    setAuthResult({ ok: false, error: err.message });
                  } finally {
                    setTestingAuth(false);
                  }
                }}
                className="btn-secondary text-sm w-full"
              >
                {testingAuth ? 'Authenticating...' : (form.auth_method === 'oauth2' ? 'Test Graph API Authentication' : 'Test IMAP Authentication')}
              </button>
            )}
            {authResult && (
              <p className={`text-xs ${authResult.ok ? 'text-green-500' : 'text-red-500'}`}>
                {authResult.ok ? authResult.message : authResult.error}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); setTestResult(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Add Account'}</button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
}

// ─── Email Notifications ─────────────────────────────────────────────────────

export function AdminEmailNotificationsPage() {
  const qc = useQueryClient();
  const { data: channels = [], isLoading } = useQuery({
    queryKey: ['admin', 'email-notifications'],
    queryFn: adminApi.emailNotifications.list,
  });
  const { data: allAgents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });

  const updateMut = useMutation({
    mutationFn: ({ channelId, agentIds }) => adminApi.emailNotifications.update(channelId, agentIds),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'email-notifications'] }); toast.success('Notification settings saved'); },
    onError: (e) => toast.error(e.response?.data?.message || e.message),
  });

  const toggleAgent = (channel, agentId) => {
    const current = (channel.subscribers || []).map(s => s.agent_id);
    const next = current.includes(agentId)
      ? current.filter(id => id !== agentId)
      : [...current, agentId];
    updateMut.mutate({ channelId: channel.channel_id, agentIds: next });
  };

  const getDeptAgents = (deptId) => {
    if (!deptId) return allAgents;
    return allAgents.filter(a => a.department_id === deptId);
  };

  const subscribedIds = (channel) => new Set((channel.subscribers || []).map(s => s.agent_id));

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <PageHeader
        icon={Mail}
        title="Email Notifications"
        description="Configure which agents receive notifications when tickets arrive from each email channel"
      />

      <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-xs text-blue-700 dark:text-blue-300">
        <strong>How it works:</strong> When a new ticket is created from an incoming email, only the selected agents for that email channel will receive an in-app notification. Agents are filtered by the channel's default department.
      </div>

      {isLoading ? <PageLoader /> : channels.length === 0 ? (
        <EmptyCard icon={Mail} title="No email channels configured" subtitle="Set up email channels first in Email Channels settings" />
      ) : (
        <div className="space-y-4">
          {channels.map(channel => {
            const deptAgents = getDeptAgents(channel.default_department_id);
            const subs = subscribedIds(channel);
            return (
              <div key={channel.channel_id} className="card p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-gray-100">{channel.channel_name}</h3>
                    <p className="text-sm text-gray-500">{channel.email}</p>
                  </div>
                  <div className="text-right">
                    {channel.department_name && (
                      <span className="badge text-xs bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">{channel.department_name}</span>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{subs.size} agent{subs.size !== 1 ? 's' : ''} subscribed</p>
                  </div>
                </div>

                {deptAgents.length === 0 ? (
                  <p className="text-sm text-gray-400 italic">No agents in this department. Assign a department to this email channel first.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {deptAgents.map(agent => {
                      const isActive = subs.has(agent.id);
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() => toggleAgent(channel, agent.id)}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors text-left ${
                            isActive
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                              : 'border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-blue-300'
                          }`}
                        >
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 ${
                            isActive ? 'bg-blue-500 text-white' : 'bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400'
                          }`}>
                            {agent.display_name?.charAt(0)?.toUpperCase()}
                          </div>
                          <span className="truncate">{agent.display_name}</span>
                          {isActive && <CheckCircle2 className="w-4 h-4 ml-auto text-blue-500 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!channel.default_department_id && deptAgents.length > 0 && (
                  <p className="text-xs text-amber-500 mt-2">No department assigned — showing all agents. Assign a default department to this channel to filter by department.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── 16. Audit Log ────────────────────────────────────────────────────────────

export function AdminAuditLogPage() {
  const { data: agents = [] } = useQuery({ queryKey: queryKeys.agents.list(), queryFn: agentsApi.list });
  const [filter, setFilter] = useState({ agent_id: '', search: '' });
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'audit-log', filter.agent_id, filter.search, page],
    queryFn: () => adminApi.auditLog.list({ agent_id: filter.agent_id || undefined, search: filter.search || undefined, page, limit: 50 }),
  });

  const logs = data?.data || [];
  const meta = data?.meta;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <PageHeader
        icon={ScrollText}
        title="Admin Audit Log"
        description="Full history of all admin configuration changes — who changed what and when"
      />

      <div className="flex gap-3 mb-4">
        <select className="input w-48 text-sm" value={filter.agent_id} onChange={e => { setFilter(p => ({ ...p, agent_id: e.target.value })); setPage(1); }}>
          <option value="">All Agents</option>
          {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
        </select>
        <input className="input flex-1 text-sm" placeholder="Search actions..." value={filter.search} onChange={e => { setFilter(p => ({ ...p, search: e.target.value })); setPage(1); }} />
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Loading…</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No audit log entries yet. Changes to admin settings will appear here.</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Timestamp</th>
                <th className="table-th">Agent</th>
                <th className="table-th">Action</th>
                <th className="table-th">Target</th>
                <th className="table-th w-32">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {logs.map(l => (
                <tr key={l.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td text-xs text-gray-400 font-mono whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="table-td text-sm font-medium text-gray-900 dark:text-gray-100">{l.agent_name || '—'}</td>
                  <td className="table-td text-sm text-blue-600">{l.action} {l.entity_type}</td>
                  <td className="table-td text-xs text-gray-500">{l.target_label || '—'}</td>
                  <td className="table-td text-xs text-gray-400 font-mono">{l.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {meta?.totalPages > 1 && (
        <div className="flex items-center justify-between mt-3">
          <p className="text-xs text-gray-400">Page {meta.page} of {meta.totalPages} ({meta.total} entries)</p>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-secondary py-1 px-3 text-xs disabled:opacity-40">Prev</button>
            <button disabled={page >= meta.totalPages} onClick={() => setPage(p => p + 1)} className="btn-secondary py-1 px-3 text-xs disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 17. Apps ─────────────────────────────────────────────────────────────────

export function AdminAppsPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={AppWindow}
        title="Apps"
        description="Install and manage third-party apps that extend helpdesk functionality"
      />
      <ComingSoonBanner feature="Apps marketplace" />
    </div>
  );
}

// ─── 18. Widgets ──────────────────────────────────────────────────────────────

export function AdminWidgetsPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={PanelTop}
        title="Widgets"
        description="Configure embeddable help widgets for your websites and applications"
      />
      <ComingSoonBanner feature="Widget" />
    </div>
  );
}

// ─── 19. Slack & Teams ────────────────────────────────────────────────────────

export function AdminSlackTeamsPage() {
  const queryClient = useQueryClient();
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', 'teams'],
    queryFn: () => settingsApi.getGroup('teams'),
  });

  const [form, setForm] = useState({});

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: (data) => settingsApi.updateGroup('teams', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'teams'] });
      toast.success('Teams settings saved');
    },
    onError: (err) => toast.error(err.response?.data?.error || 'Failed to save'),
  });

  const handleSave = () => saveMutation.mutate(form);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await settingsApi.testTeams();
      setTestResult({ ok: true, message: 'Test notification sent to Teams!' });
    } catch (err) {
      setTestResult({ ok: false, message: err.response?.data?.error || 'Failed to send test notification' });
    } finally {
      setTesting(false);
    }
  };

  const handleToggle = (key) => {
    setForm(f => ({ ...f, [key]: f[key] === 'true' ? 'false' : 'true' }));
  };

  const webhookUrl = `${window.location.origin}/api/teams/webhook`;

  const copyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) return <PageLoader />;

  const isEnabled = form.enabled === 'true';

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <PageHeader
        icon={Hash}
        title="Microsoft Teams Integration"
        description="Send ticket notifications to Teams and create tickets from Teams messages"
      />

      {/* Global Enable/Disable */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Teams Integration</h3>
            <p className="text-xs text-gray-500 mt-0.5">Enable or disable all Teams functionality</p>
          </div>
          <button onClick={() => handleToggle('enabled')} className="focus:outline-none">
            {isEnabled
              ? <ToggleRight className="w-8 h-8 text-green-500" />
              : <ToggleLeft className="w-8 h-8 text-red-500" />}
          </button>
        </div>
      </div>

      {/* Outbound Notifications */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-blue-500" />
            Outbound Notifications
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">Post Adaptive Cards to a Teams channel when events occur</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            Incoming Webhook URL
          </label>
          <input
            type="text"
            value={form.incoming_webhook_url || ''}
            onChange={e => setForm(f => ({ ...f, incoming_webhook_url: e.target.value }))}
            placeholder="https://outlook.office.com/webhook/..."
            className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <p className="text-xs text-gray-400 mt-1">
            Create an Incoming Webhook in your Teams channel: Channel Settings &rarr; Connectors &rarr; Incoming Webhook
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
            Notification Events
          </label>
          <div className="space-y-2">
            {[
              { key: 'events_ticket_created', label: 'New ticket created' },
              { key: 'events_ticket_assigned', label: 'Ticket assigned to agent' },
              { key: 'events_status_changed', label: 'Ticket status changed' },
              { key: 'events_urgency_escalated', label: 'Urgency escalated' },
              { key: 'events_sla_breach', label: 'SLA breach detected' },
            ].map(evt => (
              <label key={evt.key} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form[evt.key] === 'true'}
                  onChange={() => handleToggle(evt.key)}
                  className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                {evt.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Inbound — Ticket Creation from Teams */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Mail className="w-4 h-4 text-green-500" />
            Inbound — Create Tickets from Teams
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">Users @mention a bot in Teams to create helpdesk tickets</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            Outgoing Webhook URL (use this in Teams)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300"
            />
            <button
              onClick={copyWebhookUrl}
              className="px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Create an Outgoing Webhook in Teams: Channel &rarr; Manage Channel &rarr; Outgoing Webhooks &rarr; Create
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            HMAC Secret (from Teams Outgoing Webhook)
          </label>
          <input
            type="password"
            value={form.outgoing_webhook_secret || ''}
            onChange={e => setForm(f => ({ ...f, outgoing_webhook_secret: e.target.value }))}
            placeholder="Paste the HMAC secret from Teams"
            className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
        </button>
        <button
          onClick={handleTest}
          disabled={testing || !form.incoming_webhook_url}
          className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50 transition-colors"
        >
          {testing ? 'Sending...' : 'Send Test Notification'}
        </button>
      </div>

      {/* Test Result */}
      {testResult && (
        <div className={`p-3 rounded-lg text-sm ${testResult.ok ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'}`}>
          {testResult.ok ? <CheckCircle2 className="w-4 h-4 inline mr-1" /> : <AlertCircle className="w-4 h-4 inline mr-1" />}
          {testResult.message}
        </div>
      )}

      {/* Setup Instructions */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <h4 className="text-sm font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-2 mb-2">
          <Info className="w-4 h-4" />
          Setup Instructions
        </h4>
        <div className="text-xs text-blue-700 dark:text-blue-400 space-y-2">
          <p><strong>Outbound (Notifications):</strong> In Teams, go to your channel &rarr; Connectors &rarr; Incoming Webhook &rarr; Create. Copy the webhook URL and paste it above.</p>
          <p><strong>Inbound (Ticket Creation):</strong> In Teams, go to your channel &rarr; Manage Channel &rarr; Outgoing Webhooks &rarr; Create. Set the callback URL to the webhook URL shown above. Copy the HMAC secret and paste it above.</p>
        </div>
      </div>
    </div>
  );
}

// ─── 20. Google Analytics ─────────────────────────────────────────────────────

export function AdminGoogleAnalyticsPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={BarChart}
        title="Google Analytics"
        description="Track help center usage and ticket form interactions with Google Analytics"
      />
      <ComingSoonBanner feature="Google Analytics" />
    </div>
  );
}

// ─── 21. Inbound Webhooks ─────────────────────────────────────────────────────

export function AdminInboundWebhooksPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={Webhook}
        title="Inbound Webhooks"
        description="Receive events from external systems to create tickets or trigger automations"
        action={
          <button className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Webhook
          </button>
        }
      />
      <EmptyCard
        icon={Webhook}
        title="No inbound webhooks configured"
        subtitle="Create webhooks to allow external services to push data into your helpdesk"
      />
    </div>
  );
}

// ─── 22. API Keys ─────────────────────────────────────────────────────────────

export function AdminApiKeysPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={Key}
        title="API Keys"
        description="Manage API keys for programmatic access to the helpdesk API"
        action={
          <button className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> Generate Key
          </button>
        }
      />
      <EmptyCard
        icon={Key}
        title="No API keys"
        subtitle="Generate API keys for external systems or scripts that need to access the helpdesk"
        addLabel="Generate First Key"
      />
    </div>
  );
}

// ─── 23. OAuth ────────────────────────────────────────────────────────────────

export function AdminOAuthPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={Lock}
        title="OAuth"
        description="Manage OAuth applications and authorize third-party services"
      />
      <ComingSoonBanner feature="OAuth management" />
    </div>
  );
}

// ─── 24. SCIM Tokens ──────────────────────────────────────────────────────────

export function AdminScimTokensPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={Puzzle}
        title="SCIM Tokens"
        description="Configure SCIM provisioning tokens for automated user sync from identity providers"
        action={
          <button className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Token
          </button>
        }
      />
      <EmptyCard
        icon={Puzzle}
        title="No SCIM tokens"
        subtitle="Generate SCIM tokens to enable automated agent provisioning from Azure AD, Okta, or other IdPs"
        addLabel="Generate Token"
      />
    </div>
  );
}

// ─── 25. Zapier ───────────────────────────────────────────────────────────────

export function AdminZapierPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={Link2}
        title="Zapier"
        description="Connect your helpdesk to thousands of apps using Zapier workflows"
      />
      <ComingSoonBanner feature="Zapier integration" />
    </div>
  );
}

// ─── 26. System Issue Tracker ─────────────────────────────────────────────────

const TYPE_CONFIG = {
  bug: { label: 'Bug', icon: Bug, color: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
  wishlist: { label: 'Wish List', icon: Sparkles, color: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
  feature: { label: 'Wish List', icon: Sparkles, color: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
  improvement: { label: 'Improvement', icon: Wrench, color: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
};

const PRIORITY_CONFIG = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  high: { label: 'High', color: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  medium: { label: 'Medium', color: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' },
  low: { label: 'Low', color: 'bg-gray-50 text-gray-600 dark:bg-gray-700 dark:text-gray-400' },
};

const STATUS_CONFIG = {
  open: { label: 'Open', color: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  in_progress: { label: 'In Progress', color: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' },
  resolved: { label: 'Resolved', color: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
  closed: { label: 'Closed', color: 'bg-gray-50 text-gray-500 dark:bg-gray-700 dark:text-gray-400' },
  deferred: { label: 'Deferred', color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' },
};

export function AdminSystemIssuesPage() {
  const qc = useQueryClient();
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmAction();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [filter, setFilter] = useState({ type: '', status: '', priority: '' });
  const defaultForm = { title: '', description: '', type: 'bug', priority: 'medium', status: 'open', assigned_to: '', resolution_notes: '' };
  const [form, setForm] = useState(defaultForm);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Listen for open-log-issue event from Topbar
  useEffect(() => {
    const handler = () => { setEditItem(null); setForm(defaultForm); setPendingFiles([]); setShowForm(true); };
    window.addEventListener('open-log-issue', handler);
    return () => window.removeEventListener('open-log-issue', handler);
  }, []);

  const { data: issues = [], isLoading } = useQuery({
    queryKey: ['admin', 'system-issues'],
    queryFn: adminApi.systemIssues.list,
  });

  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: agentsApi.list,
  });

  const createMut = useMutation({
    mutationFn: (data) => adminApi.systemIssues.create(data),
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => adminApi.systemIssues.update(id, data),
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => adminApi.systemIssues.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'system-issues'] }); toast.success('Issue deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const deleteAttMut = useMutation({
    mutationFn: (attId) => adminApi.systemIssues.deleteAttachment(attId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'system-issues'] }); toast.success('Attachment deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...form, assigned_to: form.assigned_to || null };
    try {
      let issueId;
      if (editItem) {
        await adminApi.systemIssues.update(editItem.id, payload);
        issueId = editItem.id;
      } else {
        const created = await adminApi.systemIssues.create(payload);
        issueId = created.id;
      }
      if (pendingFiles.length > 0) {
        setUploading(true);
        await adminApi.systemIssues.uploadAttachments(issueId, pendingFiles);
      }
      qc.invalidateQueries({ queryKey: ['admin', 'system-issues'] });
      toast.success(editItem ? 'Issue updated' : 'Issue created');
      setShowForm(false); setEditItem(null); setForm(defaultForm); setPendingFiles([]);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const addFiles = useCallback((fileList) => {
    const newFiles = Array.from(fileList);
    setPendingFiles(prev => [...prev, ...newFiles]);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }, [addFiles]);

  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) { e.preventDefault(); addFiles(files); }
  }, [addFiles]);

  const removePendingFile = (idx) => setPendingFiles(prev => prev.filter((_, i) => i !== idx));

  const openEdit = (issue) => {
    setForm({
      title: issue.title, description: issue.description || '', type: issue.type,
      priority: issue.priority, status: issue.status, assigned_to: issue.assigned_to || '',
      resolution_notes: issue.resolution_notes || '',
    });
    setPendingFiles([]);
    setEditItem(issue);
  };

  const filtered = issues.filter(i =>
    (!filter.type || i.type === filter.type) &&
    (!filter.status || i.status === filter.status) &&
    (!filter.priority || i.priority === filter.priority)
  );

  const counts = {
    open: issues.filter(i => i.status === 'open').length,
    in_progress: issues.filter(i => i.status === 'in_progress').length,
    resolved: issues.filter(i => i.status === 'resolved').length,
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <PageHeader
        icon={Bug}
        title="Wish List & Bug Tracker"
        description="Log and track bugs, wish list items, and improvements for the helpdesk system"
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4 mb-5">
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-blue-600">{counts.open}</p>
          <p className="text-xs text-gray-500 mt-1">Open</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-yellow-600">{counts.in_progress}</p>
          <p className="text-xs text-gray-500 mt-1">In Progress</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-green-600">{counts.resolved}</p>
          <p className="text-xs text-gray-500 mt-1">Resolved</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <select className="input w-40 text-sm" value={filter.type} onChange={e => setFilter(p => ({ ...p, type: e.target.value }))}>
          <option value="">All Types</option>
          <option value="bug">Bug</option>
          <option value="wishlist">Wish List</option>
          <option value="improvement">Improvement</option>
        </select>
        <select className="input w-40 text-sm" value={filter.status} onChange={e => setFilter(p => ({ ...p, status: e.target.value }))}>
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
          <option value="deferred">Deferred</option>
        </select>
        <select className="input w-40 text-sm" value={filter.priority} onChange={e => setFilter(p => ({ ...p, priority: e.target.value }))}>
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {isLoading ? <PageLoader /> : filtered.length === 0 ? (
        <EmptyCard icon={Bug} title="No issues logged" subtitle="Start logging bugs and wish list items to track them here" onAdd={() => setShowForm(true)} addLabel="Log First Issue" />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th w-16">ID</th>
                <th className="table-th">Title</th>
                <th className="table-th w-28">Type</th>
                <th className="table-th w-24">Priority</th>
                <th className="table-th w-28">Status</th>
                <th className="table-th w-36">Assigned To</th>
                <th className="table-th w-16"></th>
                <th className="table-th w-28">Reported</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {filtered.map(issue => {
                const typeConf = TYPE_CONFIG[issue.type] || TYPE_CONFIG.bug;
                const prioConf = PRIORITY_CONFIG[issue.priority] || PRIORITY_CONFIG.medium;
                const statusConf = STATUS_CONFIG[issue.status] || STATUS_CONFIG.open;
                const TypeIcon = typeConf.icon;
                return (
                  <tr key={issue.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                    <td className="table-td text-xs text-gray-400 font-mono">#{issue.id}</td>
                    <td className="table-td">
                      <p className="font-medium text-gray-900 dark:text-gray-100 text-sm">{issue.title}</p>
                      {issue.description && <p className="text-xs text-gray-400 truncate max-w-[300px]">{issue.description}</p>}
                    </td>
                    <td className="table-td">
                      <span className={`badge text-xs inline-flex items-center gap-1 ${typeConf.color}`}>
                        <TypeIcon className="w-3 h-3" /> {typeConf.label}
                      </span>
                    </td>
                    <td className="table-td">
                      <span className={`badge text-xs ${prioConf.color}`}>{prioConf.label}</span>
                    </td>
                    <td className="table-td">
                      <span className={`badge text-xs ${statusConf.color}`}>{statusConf.label}</span>
                    </td>
                    <td className="table-td text-sm text-gray-500">{issue.assigned_to_name || '—'}</td>
                    <td className="table-td text-center">
                      {issue.attachments?.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-400"><Paperclip className="w-3 h-3" />{issue.attachments.length}</span>
                      )}
                    </td>
                    <td className="table-td text-xs text-gray-400">{new Date(issue.created_at).toLocaleDateString()}</td>
                    <td className="table-td">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(issue)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600"><Edit2 className="w-3.5 h-3.5" /></button>
                        <button onClick={() => confirmAction('Delete Issue', 'Are you sure you want to delete this issue?', () => deleteMut.mutate(issue.id))} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); setPendingFiles([]); }} title={editItem ? 'Edit Issue' : 'Log New Issue'} size="md">
        <form onSubmit={handleSubmit} className="space-y-3" onPaste={handlePaste}>
          <div>
            <label className="label">Title *</label>
            <input className="input" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="Brief description of the issue" />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input min-h-[80px]" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Steps to reproduce, expected behavior, etc." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Type</label>
              <select className="input" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
                <option value="bug">Bug</option>
                <option value="wishlist">Wish List</option>
                <option value="improvement">Improvement</option>
              </select>
            </div>
            <div>
              <label className="label">Priority</label>
              <select className="input" value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          {editItem && (
            <div>
              <label className="label">Status</label>
              <select className="input" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
                <option value="deferred">Deferred</option>
              </select>
            </div>
          )}
          <div>
            <label className="label">Assign To</label>
            <select className="input" value={form.assigned_to} onChange={e => setForm(p => ({ ...p, assigned_to: e.target.value }))}>
              <option value="">Unassigned</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
            </select>
          </div>
          {editItem && (form.status === 'resolved' || form.status === 'closed') && (
            <div>
              <label className="label">Resolution Notes</label>
              <textarea className="input min-h-[60px]" value={form.resolution_notes} onChange={e => setForm(p => ({ ...p, resolution_notes: e.target.value }))} placeholder="What was done to fix/resolve this" />
            </div>
          )}

          {/* Attachments */}
          <div>
            <label className="label">Attachments</label>
            <div
              className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${
                dragOver
                  ? 'border-blue-400 bg-blue-50 dark:bg-blue-900/20'
                  : 'border-gray-300 dark:border-gray-600 hover:border-blue-400 dark:hover:border-blue-500'
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-6 h-6 mx-auto text-gray-400 mb-1" />
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Drag & drop files, paste screenshots, or <span className="text-blue-500 underline">browse</span>
              </p>
              <p className="text-xs text-gray-400 mt-0.5">Max 25 MB per file</p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => { if (e.target.files.length) addFiles(e.target.files); e.target.value = ''; }}
              />
            </div>

            {/* Existing attachments (edit mode) */}
            {editItem?.attachments?.length > 0 && (
              <div className="mt-2 space-y-1">
                <p className="text-xs text-gray-400 font-medium">Saved attachments</p>
                {editItem.attachments.map(att => (
                  <div key={att.id} className="flex items-center gap-2 text-sm bg-gray-50 dark:bg-gray-700/50 rounded px-2 py-1">
                    {att.mimetype?.startsWith('image/') ? <ImageIcon className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" /> : <FileIcon className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
                    <a href={`/uploads/${att.filename}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline truncate flex-1">{att.original_filename}</a>
                    <span className="text-xs text-gray-400 flex-shrink-0">{(att.size_bytes / 1024).toFixed(0)} KB</span>
                    <button type="button" onClick={() => confirmAction('Delete Attachment', 'Are you sure you want to delete this attachment?', () => deleteAttMut.mutate(att.id))} className="text-gray-400 hover:text-red-500 flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}

            {/* Pending files (not yet uploaded) */}
            {pendingFiles.length > 0 && (
              <div className="mt-2 space-y-1">
                <p className="text-xs text-gray-400 font-medium">Files to upload</p>
                {pendingFiles.map((file, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-sm bg-blue-50 dark:bg-blue-900/20 rounded px-2 py-1">
                    {file.type?.startsWith('image/') ? <ImageIcon className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" /> : <FileIcon className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
                    <span className="truncate flex-1 text-gray-700 dark:text-gray-300">{file.name}</span>
                    <span className="text-xs text-gray-400 flex-shrink-0">{(file.size / 1024).toFixed(0)} KB</span>
                    <button type="button" onClick={() => removePendingFile(idx)} className="text-gray-400 hover:text-red-500 flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); setPendingFiles([]); }} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={uploading} className="btn-primary">
              {uploading ? 'Uploading...' : editItem ? 'Update' : 'Log Issue'}
            </button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
}
