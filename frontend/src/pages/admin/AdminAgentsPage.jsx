import { useState, useEffect } from 'react';
import { Edit2, Trash2, Ban, UserCheck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAgents, useCreateAgent, useUpdateAgent, useDeleteAgent } from '../../hooks/useAgents';
import { adminApi } from '../../api/admin';
import { useAuth } from '../../auth/AuthProvider';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import { Modal } from '../../components/shared/Modal';
import { PresenceDot } from '../../components/shared/PresenceDot';
import { formatRelative } from '../../utils/dateFormat';

const ROLE_LEVEL = { agent: 0, supervisor: 1, admin: 2, super_admin: 3 };

function AgentRow({ agent, teams, departments, isSuperAdmin, currentDeptId, currentRole, currentAgentId }) {
  const canManage = isSuperAdmin || ROLE_LEVEL[agent.role] < ROLE_LEVEL[currentRole];
  // Non-super_admin: lock department to their own, show only teams in that department
  const visibleDepartments = isSuperAdmin ? departments : departments?.filter(d => d.id === currentDeptId);
  const visibleTeams = isSuperAdmin ? teams : teams?.filter(t => t.department_id === currentDeptId);
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const agentTeamIds = (agent.teams || []).map(t => t.id);
  const [form, setForm] = useState({ display_name: agent.display_name, role: agent.role, is_active: agent.is_active, department_id: agent.department_id || '', team_ids: agentTeamIds, sip_extension: agent.sip_extension || '' });
  const updateAgent = useUpdateAgent(agent.id);
  const deleteAgent = useDeleteAgent();

  const toggleTeam = (id) => {
    setForm(f => ({
      ...f,
      team_ids: f.team_ids.includes(id) ? f.team_ids.filter(t => t !== id) : [...f.team_ids, id]
    }));
  };

  return (
    <>
      <tr className="hover:bg-gray-50">
        <td className="table-td">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 text-xs font-semibold">
                {agent.display_name?.[0]?.toUpperCase()}
              </div>
              <PresenceDot presence={agent.presence} size="sm" className="absolute -bottom-0.5 -right-0.5 ring-1 ring-white" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{agent.display_name}</p>
              <p className="text-xs text-gray-400">{agent.email}</p>
            </div>
          </div>
        </td>
        <td className="table-td text-sm text-gray-600 dark:text-gray-300">
          {agent.department_name || <span className="text-xs text-gray-400">—</span>}
        </td>
        <td className="table-td">
          <div className="flex flex-wrap gap-1">
            {(agent.teams || []).length > 0
              ? agent.teams.map(t => (
                  <span key={t.id} className="badge bg-indigo-50 text-indigo-700 text-xs">{t.name}</span>
                ))
              : <span className="text-xs text-gray-400">—</span>
            }
          </div>
        </td>
        <td className="table-td capitalize">
          <span className={`badge ${agent.role === 'super_admin' ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400' : agent.role === 'admin' ? 'bg-purple-50 text-purple-700' : agent.role === 'supervisor' ? 'bg-blue-50 text-blue-700' : 'bg-gray-50 text-gray-600'}`}>
            {agent.role === 'super_admin' ? 'Super Admin' : agent.role}
          </span>
        </td>
        <td className="table-td">
          <span className={`badge ${agent.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {agent.is_active ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td className="table-td text-xs text-gray-400">
          {agent.last_seen_at ? formatRelative(agent.last_seen_at) : 'Never'}
        </td>
        <td className="table-td">
          <div className="flex items-center gap-1">
            {canManage && (
              <div className="relative group">
                <button onClick={() => setShowEdit(true)} className="btn-ghost p-1.5 text-gray-400">
                  <Edit2 className="w-4 h-4" />
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-xs font-medium text-white bg-gray-800 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">Edit</span>
              </div>
            )}
            {canManage && (
              <div className="relative group">
                <button
                  onClick={() => updateAgent.mutate({ is_active: !agent.is_active })}
                  className={`btn-ghost p-1.5 ${agent.is_active ? 'text-orange-500 hover:text-orange-700' : 'text-green-500 hover:text-green-700'}`}
                >
                  {agent.is_active ? <Ban className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-xs font-medium text-white bg-gray-800 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">{agent.is_active ? 'Suspend' : 'Reactivate'}</span>
              </div>
            )}
            {isSuperAdmin && (
              <div className="relative group">
                <button onClick={() => setShowDelete(true)} className="btn-ghost p-1.5 text-red-500 hover:text-red-700">
                  <Trash2 className="w-4 h-4" />
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-xs font-medium text-white bg-gray-800 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">Delete</span>
              </div>
            )}
          </div>
        </td>
      </tr>

      <Modal isOpen={showEdit} onClose={() => setShowEdit(false)} title={`Edit Agent: ${agent.display_name}`} size="lg">
        <form onSubmit={async (e) => { e.preventDefault(); await updateAgent.mutateAsync(form); setShowEdit(false); }} className="space-y-4">
          <div>
            <label className="label">Display Name</label>
            <input type="text" value={form.display_name} onChange={e => setForm(f => ({ ...f, display_name: e.target.value }))} className="input" />
          </div>
          <div>
            <label className="label">Role</label>
            <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))} className="input">
              <option value="agent">Agent</option>
              <option value="supervisor">Supervisor</option>
              {isSuperAdmin && <option value="admin">Admin</option>}
              {isSuperAdmin && <option value="super_admin">Super Admin</option>}
            </select>
          </div>
          <div>
            <label className="label">Department</label>
            <select value={form.department_id} onChange={e => setForm(f => ({ ...f, department_id: e.target.value ? parseInt(e.target.value) : null }))} className="input" disabled={!isSuperAdmin}>
              <option value="">— No department —</option>
              {visibleDepartments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Teams</label>
            <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-2 space-y-1 max-h-40 overflow-y-auto">
              {visibleTeams?.length > 0 ? visibleTeams.map(t => (
                <label key={t.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.team_ids.includes(t.id)}
                    onChange={() => toggleTeam(t.id)}
                    className="h-4 w-4 rounded text-blue-600"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t.name}</span>
                  {isSuperAdmin && t.department_name && <span className="text-xs text-indigo-400 ml-auto">{t.department_name}</span>}
                </label>
              )) : <p className="text-xs text-gray-400 p-1">No teams available</p>}
            </div>
          </div>
          <div>
            <label className="label">SIP Extension (3CX)</label>
            <input type="text" value={form.sip_extension} onChange={e => setForm(f => ({ ...f, sip_extension: e.target.value }))} className="input" placeholder="e.g. 1001" />
            <p className="text-xs text-gray-400 mt-1">3CX extension number for browser softphone</p>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id={`is_active_${agent.id}`} checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
            <label htmlFor={`is_active_${agent.id}`} className="text-sm text-gray-700">Active</label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowEdit(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={updateAgent.isPending} className="btn-primary">
              {updateAgent.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {isSuperAdmin && (
        <Modal isOpen={showDelete} onClose={() => setShowDelete(false)} title="Delete Agent" size="lg">
          <div className="space-y-4">
            <p className="text-sm text-gray-600">Are you sure you want to delete <strong>{agent.display_name}</strong>? This action cannot be undone.</p>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowDelete(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={deleteAgent.isPending}
                onClick={async () => { await deleteAgent.mutateAsync(agent.id); setShowDelete(false); }}
                className="btn-primary bg-red-600 hover:bg-red-700"
              >
                {deleteAgent.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function AdminAgentsPage() {
  const { agent: currentAgent } = useAuth();
  const isSuperAdmin = currentAgent?.role === 'super_admin';
  const { data: agents, isLoading } = useAgents();
  const { data: teams } = useQuery({ queryKey: ['admin', 'teams'], queryFn: adminApi.teams.list });
  const { data: departments } = useQuery({ queryKey: ['admin', 'departments'], queryFn: adminApi.departments.list });
  const createAgent = useCreateAgent();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ email: '', display_name: '', role: 'agent', department_id: '', team_ids: [] });

  // Find current agent's full record (with teams) from the agents list
  const currentAgentFull = agents?.find(a => a.id === currentAgent?.id);
  const currentDeptId = currentAgentFull?.department_id;
  const currentTeamIds = (currentAgentFull?.teams || []).map(t => t.id);

  // Visibility rules:
  // - Current user always sees themselves in the list
  // - Super Admin: sees all agents
  // - Admin: sees agents in same department across all teams
  // - Supervisor/other: sees agents in same department AND overlapping teams
  const filteredAgents = agents?.filter(a => {
    // Hide the currently logged-in user from the list (except jmallari)
    if (a.id === currentAgent?.id && currentAgent?.email !== 'jmallari@nourison.com') return false;
    if (isSuperAdmin) return true;
    if (!currentDeptId || a.department_id !== currentDeptId) return false;
    if (currentAgent?.role === 'admin') return true;
    const agentTeamIds = (a.teams || []).map(t => t.id);
    return agentTeamIds.some(tid => currentTeamIds.includes(tid));
  });

  useEffect(() => {
    const handler = () => openCreate();
    window.addEventListener('open-add-agent', handler);
    return () => window.removeEventListener('open-add-agent', handler);
  }, [currentDeptId, isSuperAdmin]);

  // Scoped departments/teams for create form
  const createDepartments = isSuperAdmin ? departments : departments?.filter(d => d.id === currentDeptId);
  const createTeams = isSuperAdmin ? teams : teams?.filter(t => t.department_id === currentDeptId);

  const handleCreate = async (e) => {
    e.preventDefault();
    await createAgent.mutateAsync(form);
    setShowCreate(false);
    setForm({ email: '', display_name: '', role: 'agent', department_id: isSuperAdmin ? '' : (currentDeptId || ''), team_ids: [] });
  };

  // Default department_id for non-super_admin when opening create form
  const openCreate = () => {
    setForm(f => ({ ...f, department_id: isSuperAdmin ? '' : (currentDeptId || '') }));
    setShowCreate(true);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Agent</th>
                <th className="table-th w-36">Department</th>
                <th className="table-th w-40">Team</th>
                <th className="table-th w-28">Role</th>
                <th className="table-th w-24">Status</th>
                <th className="table-th w-32">Last Seen</th>
                <th className="table-th w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredAgents?.map(a => <AgentRow key={a.id} agent={a} teams={teams} departments={departments} isSuperAdmin={isSuperAdmin} currentDeptId={currentDeptId} currentRole={currentAgent?.role} currentAgentId={currentAgent?.id} />)}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Add Agent" size="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label">Display Name *</label>
            <input required type="text" value={form.display_name} onChange={e => setForm(f => ({ ...f, display_name: e.target.value }))} className="input" />
          </div>
          <div>
            <label className="label">Email *</label>
            <input required type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className="input" />
          </div>
          <div>
            <label className="label">Role</label>
            <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))} className="input">
              <option value="agent">Agent</option>
              <option value="supervisor">Supervisor</option>
              {isSuperAdmin && <option value="admin">Admin</option>}
              {isSuperAdmin && <option value="super_admin">Super Admin</option>}
            </select>
          </div>
          <div>
            <label className="label">Department</label>
            <select value={form.department_id} onChange={e => setForm(f => ({ ...f, department_id: e.target.value ? parseInt(e.target.value) : null }))} className="input" disabled={!isSuperAdmin}>
              <option value="">— No department —</option>
              {createDepartments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Teams</label>
            <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-2 space-y-1 max-h-40 overflow-y-auto">
              {createTeams?.length > 0 ? createTeams.map(t => (
                <label key={t.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(form.team_ids || []).includes(t.id)}
                    onChange={() => setForm(f => ({ ...f, team_ids: (f.team_ids || []).includes(t.id) ? f.team_ids.filter(id => id !== t.id) : [...(f.team_ids || []), t.id] }))}
                    className="h-4 w-4 rounded text-blue-600"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t.name}</span>
                  {isSuperAdmin && t.department_name && <span className="text-xs text-indigo-400 ml-auto">{t.department_name}</span>}
                </label>
              )) : <p className="text-xs text-gray-400 p-1">No teams available</p>}
            </div>
          </div>
          <p className="text-xs text-gray-400">The agent will be matched by email when they first sign in with Microsoft 365.</p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={createAgent.isPending} className="btn-primary">
              {createAgent.isPending ? 'Adding...' : 'Add Agent'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
