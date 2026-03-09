import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FolderKanban, Users, Calendar, Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { projectsApi } from '../api/projects';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'on_hold', label: 'On Hold' },
  { key: 'completed', label: 'Completed' },
  { key: 'archived', label: 'Archived' },
];

const PRESET_COLORS = [
  '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#06b6d4',
];

const STATUS_STYLES = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  on_hold: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  completed: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  archived: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
};

function formatDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString();
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

export function ProjectsPage() {
  const navigate = useNavigate();
  const { agent } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [agents, setAgents] = useState([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    color: PRESET_COLORS[0],
    owner_agent_id: '',
    department_id: '',
    start_date: '',
    due_date: '',
    visibility: 'team',
  });

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const params = statusFilter !== 'all' ? { status: statusFilter } : {};
      const data = await projectsApi.list(params);
      setProjects(Array.isArray(data) ? data : data.projects || []);
    } catch (e) {
      toast.error(e.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [statusFilter]);

  useEffect(() => {
    apiClient.get('/agents').then(r => {
      setAgents(Array.isArray(r.data) ? r.data : r.data.agents || []);
    }).catch(() => {});
  }, []);

  const resetForm = () => {
    setForm({
      name: '', description: '', color: PRESET_COLORS[0],
      owner_agent_id: '', department_id: '', start_date: '', due_date: '', visibility: 'team',
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      setCreating(true);
      const payload = { ...form };
      if (!payload.owner_agent_id) payload.owner_agent_id = agent?.id;
      if (!payload.department_id) delete payload.department_id;
      if (!payload.start_date) delete payload.start_date;
      if (!payload.due_date) delete payload.due_date;
      const newProject = await projectsApi.create(payload);
      toast.success('Project created');
      setShowCreate(false);
      resetForm();
      if (newProject?.id) {
        navigate(`/projects/${newProject.id}`);
      } else {
        fetchProjects();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Projects</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex gap-1 mb-6">
        {STATUS_TABS.map(tab => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
              statusFilter === tab.key
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Project Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      ) : projects.length === 0 ? (
        <div className="text-center py-20">
          <FolderKanban className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            No projects yet. Create your first project to get started.
          </p>
          <button onClick={() => setShowCreate(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4 inline mr-1" /> Create Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map(project => {
            const tasksDone = project.tasks_done ?? project.done_task_count ?? 0;
            const tasksTotal = project.tasks_total ?? project.task_count ?? 0;
            const progress = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : 0;
            const ownerName = project.owner_name || project.owner_display_name || '';

            return (
              <div
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                className="card cursor-pointer hover:shadow-lg transition-shadow flex overflow-hidden"
              >
                {/* Color bar on left */}
                <div
                  className="w-1.5 flex-shrink-0"
                  style={{ backgroundColor: project.color || '#3b82f6' }}
                />
                <div className="flex-1 p-4 min-w-0">
                  {/* Name + status */}
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                      {project.name}
                    </h3>
                    {project.status && (
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${STATUS_STYLES[project.status] || STATUS_STYLES.active}`}>
                        {(project.status || '').replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  {/* Description truncated */}
                  {project.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                      {project.description}
                    </p>
                  )}

                  {/* Task progress bar */}
                  {tasksTotal > 0 && (
                    <div className="mb-3">
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                        <span>{tasksDone}/{tasksTotal} tasks</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer: owner avatar, member count, due date */}
                  <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                    {ownerName && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center text-[10px] font-medium">
                          {getInitials(ownerName)}
                        </div>
                        <span className="truncate max-w-[80px]">{ownerName}</span>
                      </div>
                    )}
                    {(project.member_count > 0 || project.members_count > 0) && (
                      <div className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        <span>{project.member_count || project.members_count}</span>
                      </div>
                    )}
                    {project.due_date && (
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{formatDate(project.due_date)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => { setShowCreate(false); resetForm(); }}>
          <div
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">New Project</h2>
              <button onClick={() => { setShowCreate(false); resetForm(); }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">Name *</label>
                <input
                  className="input"
                  required
                  autoFocus
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Project name"
                />
              </div>

              <div>
                <label className="label">Description</label>
                <textarea
                  className="input"
                  rows={3}
                  value={form.description}
                  onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                  placeholder="Brief description..."
                />
              </div>

              <div>
                <label className="label">Color</label>
                <div className="flex gap-2 mt-1">
                  {PRESET_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm(p => ({ ...p, color: c }))}
                      className={`w-7 h-7 rounded-full transition-all ${
                        form.color === c
                          ? 'ring-2 ring-offset-2 ring-blue-500 dark:ring-offset-gray-800 scale-110'
                          : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Owner</label>
                  <select
                    className="input"
                    value={form.owner_agent_id}
                    onChange={e => setForm(p => ({ ...p, owner_agent_id: e.target.value }))}
                  >
                    <option value="">Self ({agent?.display_name})</option>
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.display_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Visibility</label>
                  <select
                    className="input"
                    value={form.visibility}
                    onChange={e => setForm(p => ({ ...p, visibility: e.target.value }))}
                  >
                    <option value="team">Team</option>
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Start Date</label>
                  <input
                    type="date"
                    className="input"
                    value={form.start_date}
                    onChange={e => setForm(p => ({ ...p, start_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label">Due Date</label>
                  <input
                    type="date"
                    className="input"
                    value={form.due_date}
                    onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="label">Department ID (optional)</label>
                <input
                  type="number"
                  className="input"
                  placeholder="e.g. 1"
                  value={form.department_id}
                  onChange={e => setForm(p => ({ ...p, department_id: e.target.value }))}
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowCreate(false); resetForm(); }} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
