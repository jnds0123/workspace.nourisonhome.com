import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus, Settings, X, GripVertical, Calendar, Users, LayoutGrid, List, MoreHorizontal, ChevronRight, Flag, Circle, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { projectsApi } from '../api/projects';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

// ── Constants ────────────────────────────────────────────────────────────────

const PRIORITY_COLORS = {
  urgent: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#3b82f6',
  none: '#6b7280',
};

const PRIORITY_OPTIONS = ['none', 'low', 'medium', 'high', 'urgent'];

const STATUS_ICONS = {
  todo: Circle,
  in_progress: Clock,
  in_review: AlertCircle,
  done: CheckCircle2,
};

const STATUS_OPTIONS = ['todo', 'in_progress', 'in_review', 'done'];

const STATUS_STYLES = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  on_hold: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  completed: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  archived: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
};

const PRESET_COLORS = [
  '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#06b6d4',
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString();
}

function formatDateTime(d) {
  if (!d) return '';
  const dt = new Date(d);
  return dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatLabel(s) {
  return (s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date() && new Date(dateStr).toDateString() !== new Date().toDateString();
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

// ── Avatar Component ─────────────────────────────────────────────────────────

function Avatar({ name, size = 'sm' }) {
  const sizeClasses = size === 'sm' ? 'w-6 h-6 text-[10px]' : size === 'md' ? 'w-8 h-8 text-xs' : 'w-5 h-5 text-[9px]';
  return (
    <div
      className={`${sizeClasses} rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-medium flex-shrink-0`}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}

// ── Sortable Task Card (for Board view) ──────────────────────────────────────

function SortableTaskCard({ task, onClick }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `task-${task.id}`,
    data: { type: 'task', task },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const StatusIcon = STATUS_ICONS[task.status] || Circle;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3 cursor-pointer hover:shadow-sm hover:border-blue-200 dark:hover:border-blue-800 transition-all group"
      onClick={() => onClick(task)}
    >
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="mt-0.5 text-gray-300 hover:text-gray-500 dark:text-gray-600 dark:hover:text-gray-400 opacity-0 group-hover:opacity-100 cursor-grab"
          onClick={e => e.stopPropagation()}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {task.priority && task.priority !== 'none' && (
              <div
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.none }}
                title={formatLabel(task.priority)}
              />
            )}
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
              {task.title}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {task.assignee_name && (
              <Avatar name={task.assignee_name} size="xs" />
            )}
            {task.due_date && (
              <span className={`text-[11px] flex items-center gap-0.5 ${isOverdue(task.due_date) && task.status !== 'done' ? 'text-red-500 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
                <Calendar className="w-3 h-3" />
                {formatDate(task.due_date)}
              </span>
            )}
            {task.labels && task.labels.length > 0 && task.labels.slice(0, 2).map((label, i) => (
              <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Board Column ─────────────────────────────────────────────────────────────

function BoardColumn({ section, tasks, onTaskClick, onQuickAdd }) {
  const [quickAddTitle, setQuickAddTitle] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const taskIds = tasks.map(t => `task-${t.id}`);

  const handleQuickAdd = () => {
    if (!quickAddTitle.trim()) return;
    onQuickAdd(section.id, quickAddTitle.trim());
    setQuickAddTitle('');
    setShowQuickAdd(false);
  };

  return (
    <div className="flex-shrink-0 w-72 bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3 flex flex-col max-h-full">
      {/* Column header */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">{section.name}</h3>
          <span className="text-xs text-gray-400 bg-gray-200 dark:bg-gray-700 rounded-full px-1.5 py-0.5">
            {tasks.length}
          </span>
        </div>
        <button
          onClick={() => setShowQuickAdd(true)}
          className="text-gray-400 hover:text-blue-500 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Task cards */}
      <div className="flex-1 overflow-y-auto space-y-2 min-h-[40px]">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map(task => (
            <SortableTaskCard key={task.id} task={task} onClick={onTaskClick} />
          ))}
        </SortableContext>
      </div>

      {/* Quick add */}
      {showQuickAdd ? (
        <div className="mt-2">
          <input
            autoFocus
            className="input text-sm w-full"
            placeholder="Task title..."
            value={quickAddTitle}
            onChange={e => setQuickAddTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') handleQuickAdd();
              if (e.key === 'Escape') { setShowQuickAdd(false); setQuickAddTitle(''); }
            }}
            onBlur={() => { if (!quickAddTitle.trim()) setShowQuickAdd(false); }}
          />
          <div className="flex gap-1 mt-1">
            <button onClick={handleQuickAdd} className="btn-primary text-xs py-1 px-2 flex-1">Add</button>
            <button onClick={() => { setShowQuickAdd(false); setQuickAddTitle(''); }} className="btn-secondary text-xs py-1 px-2">Cancel</button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowQuickAdd(true)}
          className="mt-2 w-full text-left text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 px-2 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Add task
        </button>
      )}
    </div>
  );
}

// ── Task Detail Drawer ───────────────────────────────────────────────────────

function TaskDetailDrawer({ task, sections, agents, onClose, onUpdate, onDelete, projectId }) {
  const [form, setForm] = useState({});
  const [editing, setEditing] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (task) {
      setForm({
        title: task.title || '',
        description: task.description || '',
        status: task.status || 'todo',
        priority: task.priority || 'none',
        assignee_agent_id: task.assignee_agent_id || task.assigned_to_agent_id || '',
        due_date: task.due_date ? task.due_date.slice(0, 10) : '',
        section_id: task.section_id || '',
        labels: task.labels || [],
      });
      setEditing(false);
      setCommentText('');
      fetchComments();
    }
  }, [task]);

  const fetchComments = async () => {
    if (!task) return;
    try {
      setLoadingComments(true);
      const data = await projectsApi.listComments(task.id);
      setComments(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    } finally {
      setLoadingComments(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await projectsApi.updateTask(task.id, form);
      toast.success('Task updated');
      setEditing(false);
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to update task');
    } finally {
      setSaving(false);
    }
  };

  const handleFieldChange = async (field, value) => {
    const updated = { ...form, [field]: value };
    setForm(updated);
    try {
      await projectsApi.updateTask(task.id, { [field]: value });
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to update');
    }
  };

  const handleAddComment = async () => {
    if (!commentText.trim()) return;
    try {
      await projectsApi.createComment(task.id, commentText.trim());
      setCommentText('');
      fetchComments();
    } catch (e) {
      toast.error(e.message || 'Failed to add comment');
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await projectsApi.deleteComment(commentId);
      fetchComments();
    } catch (e) {
      toast.error(e.message || 'Failed to delete comment');
    }
  };

  const handleDelete = async () => {
    try {
      await projectsApi.deleteTask(task.id);
      toast.success('Task deleted');
      onDelete();
      onClose();
    } catch (e) {
      toast.error(e.message || 'Failed to delete task');
    }
  };

  if (!task) return null;

  const StatusIcon = STATUS_ICONS[form.status] || Circle;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30" />
      <div
        className="relative w-full max-w-lg bg-white dark:bg-gray-800 shadow-2xl overflow-y-auto animate-slide-in-right"
        onClick={e => e.stopPropagation()}
      >
        {/* Drawer header */}
        <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-5 py-3 flex items-center justify-between z-10">
          <div className="flex items-center gap-2 min-w-0">
            <StatusIcon className="w-4 h-4 flex-shrink-0" style={{ color: PRIORITY_COLORS[form.priority] || PRIORITY_COLORS.none }} />
            {editing ? (
              <input
                className="input text-sm font-semibold flex-1"
                value={form.title}
                onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
              />
            ) : (
              <h2
                className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate cursor-pointer hover:text-blue-600"
                onClick={() => setEditing(true)}
              >
                {form.title}
              </h2>
            )}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {editing && (
              <button onClick={handleSave} disabled={saving} className="btn-primary text-xs py-1 px-2">
                {saving ? 'Saving...' : 'Save'}
              </button>
            )}
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Fields */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Status</label>
              <select
                className="input text-sm"
                value={form.status}
                onChange={e => handleFieldChange('status', e.target.value)}
              >
                {STATUS_OPTIONS.map(s => (
                  <option key={s} value={s}>{formatLabel(s)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Priority</label>
              <select
                className="input text-sm"
                value={form.priority}
                onChange={e => handleFieldChange('priority', e.target.value)}
              >
                {PRIORITY_OPTIONS.map(p => (
                  <option key={p} value={p}>{formatLabel(p)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Assignee</label>
              <select
                className="input text-sm"
                value={form.assignee_agent_id}
                onChange={e => handleFieldChange('assignee_agent_id', e.target.value)}
              >
                <option value="">Unassigned</option>
                {agents.map(a => (
                  <option key={a.id} value={a.id}>{a.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Due Date</label>
              <input
                type="date"
                className="input text-sm"
                value={form.due_date}
                onChange={e => handleFieldChange('due_date', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Section</label>
              <select
                className="input text-sm"
                value={form.section_id}
                onChange={e => {
                  const newSectionId = e.target.value;
                  setForm(p => ({ ...p, section_id: newSectionId }));
                  projectsApi.moveTask(task.id, { section_id: newSectionId }).then(() => onUpdate()).catch(err => toast.error(err.message));
                }}
              >
                {sections.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Labels</label>
              <input
                className="input text-sm"
                placeholder="comma-separated"
                value={(form.labels || []).join(', ')}
                onChange={e => {
                  const labels = e.target.value.split(',').map(l => l.trim()).filter(Boolean);
                  setForm(p => ({ ...p, labels }));
                }}
                onBlur={() => handleFieldChange('labels', form.labels)}
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Description</label>
            {editing ? (
              <textarea
                className="input text-sm"
                rows={4}
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Add a description..."
              />
            ) : (
              <div
                className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap min-h-[40px] cursor-pointer rounded-lg p-2 hover:bg-gray-50 dark:hover:bg-gray-750"
                onClick={() => setEditing(true)}
              >
                {form.description || <span className="text-gray-400 italic">Click to add description...</span>}
              </div>
            )}
          </div>

          {/* Delete task */}
          <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={handleDelete}
              className="text-xs text-red-500 hover:text-red-700 hover:underline"
            >
              Delete this task
            </button>
          </div>

          {/* Comments */}
          <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
            <h4 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Comments ({comments.length})
            </h4>

            <div className="flex gap-2 mb-3">
              <input
                className="input text-sm flex-1"
                placeholder="Write a comment..."
                value={commentText}
                onChange={e => setCommentText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && commentText.trim()) handleAddComment(); }}
              />
              <button
                onClick={handleAddComment}
                disabled={!commentText.trim()}
                className="btn-primary text-xs py-1.5 px-3"
              >
                Send
              </button>
            </div>

            {loadingComments ? (
              <p className="text-xs text-gray-400">Loading...</p>
            ) : comments.length > 0 ? (
              <div className="space-y-2">
                {comments.map(c => (
                  <div key={c.id} className="p-3 bg-gray-50 dark:bg-gray-750 rounded-lg group">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <Avatar name={c.agent_name || c.author_name} size="xs" />
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{c.agent_name || c.author_name}</span>
                        <span className="text-xs text-gray-400">{formatDateTime(c.created_at)}</span>
                      </div>
                      <button
                        onClick={() => handleDeleteComment(c.id)}
                        className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400">No comments yet</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Project Settings Modal ───────────────────────────────────────────────────

function ProjectSettingsModal({ project, sections, members, agents, onClose, onUpdate, onDeleteProject }) {
  const [tab, setTab] = useState('general');
  const [form, setForm] = useState({
    name: project.name || '',
    description: project.description || '',
    color: project.color || '#3b82f6',
    status: project.status || 'active',
    visibility: project.visibility || 'team',
  });
  const [saving, setSaving] = useState(false);
  const [newMemberId, setNewMemberId] = useState('');
  const [newSectionName, setNewSectionName] = useState('');

  const handleSaveGeneral = async () => {
    try {
      setSaving(true);
      await projectsApi.update(project.id, form);
      toast.success('Project updated');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to update project');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async () => {
    if (!newMemberId) return;
    try {
      await projectsApi.addMember(project.id, { agent_id: parseInt(newMemberId), role: 'member' });
      toast.success('Member added');
      setNewMemberId('');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to add member');
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      await projectsApi.removeMember(project.id, memberId);
      toast.success('Member removed');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to remove member');
    }
  };

  const handleUpdateMemberRole = async (memberId, role) => {
    try {
      await projectsApi.updateMember(project.id, memberId, { role });
      toast.success('Role updated');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to update role');
    }
  };

  const handleAddSection = async () => {
    if (!newSectionName.trim()) return;
    try {
      await projectsApi.createSection(project.id, { name: newSectionName.trim() });
      toast.success('Section added');
      setNewSectionName('');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to add section');
    }
  };

  const handleRenameSection = async (sectionId, name) => {
    try {
      await projectsApi.updateSection(sectionId, { name });
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to rename section');
    }
  };

  const handleDeleteSection = async (sectionId) => {
    try {
      await projectsApi.deleteSection(sectionId);
      toast.success('Section deleted');
      onUpdate();
    } catch (e) {
      toast.error(e.message || 'Failed to delete section');
    }
  };

  const handleDeleteProject = async () => {
    try {
      await projectsApi.update(project.id, { status: 'archived' });
      toast.success('Project archived');
      onDeleteProject();
    } catch (e) {
      toast.error(e.message || 'Failed to archive project');
    }
  };

  const tabClass = (t) => `px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
    tab === t ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
  }`;

  const existingMemberIds = members.map(m => m.agent_id || m.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Project Settings</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 pt-4">
          <button className={tabClass('general')} onClick={() => setTab('general')}>General</button>
          <button className={tabClass('members')} onClick={() => setTab('members')}>Members</button>
          <button className={tabClass('sections')} onClick={() => setTab('sections')}>Sections</button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {tab === 'general' && (
            <div className="space-y-4">
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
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
                        form.color === c ? 'ring-2 ring-offset-2 ring-blue-500 dark:ring-offset-gray-800 scale-110' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}>
                    <option value="active">Active</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="label">Visibility</label>
                  <select className="input" value={form.visibility} onChange={e => setForm(p => ({ ...p, visibility: e.target.value }))}>
                    <option value="team">Team</option>
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={handleDeleteProject}
                  className="text-sm text-red-500 hover:text-red-700 hover:underline"
                >
                  Archive this project
                </button>
                <button onClick={handleSaveGeneral} disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <select className="input flex-1" value={newMemberId} onChange={e => setNewMemberId(e.target.value)}>
                  <option value="">Select agent...</option>
                  {agents.filter(a => !existingMemberIds.includes(a.id)).map(a => (
                    <option key={a.id} value={a.id}>{a.display_name}</option>
                  ))}
                </select>
                <button onClick={handleAddMember} disabled={!newMemberId} className="btn-primary text-sm">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {members.map(m => (
                  <div key={m.id || m.agent_id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-750 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Avatar name={m.display_name || m.agent_name} size="sm" />
                      <span className="text-sm text-gray-900 dark:text-gray-100">{m.display_name || m.agent_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        className="input text-xs py-1 px-2"
                        value={m.role || 'member'}
                        onChange={e => handleUpdateMemberRole(m.id || m.agent_id, e.target.value)}
                      >
                        <option value="owner">Owner</option>
                        <option value="admin">Admin</option>
                        <option value="member">Member</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <button
                        onClick={() => handleRemoveMember(m.id || m.agent_id)}
                        className="text-gray-300 hover:text-red-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {members.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-4">No members yet</p>
                )}
              </div>
            </div>
          )}

          {tab === 'sections' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  className="input flex-1 text-sm"
                  placeholder="New section name..."
                  value={newSectionName}
                  onChange={e => setNewSectionName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddSection(); }}
                />
                <button onClick={handleAddSection} disabled={!newSectionName.trim()} className="btn-primary text-sm">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {sections.map(s => (
                  <SectionRow
                    key={s.id}
                    section={s}
                    onRename={handleRenameSection}
                    onDelete={handleDeleteSection}
                  />
                ))}
                {sections.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-4">No sections yet</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionRow({ section, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(section.name);

  const handleSave = () => {
    if (name.trim() && name !== section.name) {
      onRename(section.id, name.trim());
    }
    setEditing(false);
  };

  return (
    <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-750 rounded-lg group">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <GripVertical className="w-4 h-4 text-gray-300 dark:text-gray-600 flex-shrink-0" />
        {editing ? (
          <input
            autoFocus
            className="input text-sm flex-1"
            value={name}
            onChange={e => setName(e.target.value)}
            onBlur={handleSave}
            onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') { setName(section.name); setEditing(false); } }}
          />
        ) : (
          <span
            className="text-sm text-gray-900 dark:text-gray-100 truncate cursor-pointer hover:text-blue-600"
            onClick={() => setEditing(true)}
          >
            {section.name}
          </span>
        )}
      </div>
      <button
        onClick={() => onDelete(section.id)}
        className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 flex-shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// ── List View ────────────────────────────────────────────────────────────────

function ListView({ tasks, sections, agents, onTaskClick }) {
  const [sortField, setSortField] = useState('title');
  const [sortDir, setSortDir] = useState('asc');

  const sectionMap = {};
  sections.forEach(s => { sectionMap[s.id] = s.name; });

  const agentMap = {};
  agents.forEach(a => { agentMap[a.id] = a.display_name; });

  const sorted = [...tasks].sort((a, b) => {
    let aVal = a[sortField] || '';
    let bVal = b[sortField] || '';
    if (sortField === 'section_id') { aVal = sectionMap[aVal] || ''; bVal = sectionMap[bVal] || ''; }
    if (sortField === 'assignee_agent_id') { aVal = agentMap[aVal] || ''; bVal = agentMap[bVal] || ''; }
    const cmp = String(aVal).localeCompare(String(bVal));
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const thClass = 'table-th cursor-pointer select-none hover:text-blue-600';

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className={thClass} onClick={() => toggleSort('title')}>
                Title {sortField === 'title' && <ChevronRight className={`w-3 h-3 inline ml-1 transition-transform ${sortDir === 'desc' ? 'rotate-90' : '-rotate-90'}`} />}
              </th>
              <th className={thClass} onClick={() => toggleSort('status')}>Status</th>
              <th className={thClass} onClick={() => toggleSort('priority')}>Priority</th>
              <th className={thClass} onClick={() => toggleSort('assignee_agent_id')}>Assignee</th>
              <th className={thClass} onClick={() => toggleSort('due_date')}>Due Date</th>
              <th className={thClass} onClick={() => toggleSort('section_id')}>Section</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {sorted.map(task => {
              const StatusIcon = STATUS_ICONS[task.status] || Circle;
              return (
                <tr
                  key={task.id}
                  onClick={() => onTaskClick(task)}
                  className="hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer"
                >
                  <td className="table-td">
                    <div className="flex items-center gap-2">
                      {task.priority && task.priority !== 'none' && (
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: PRIORITY_COLORS[task.priority] }} />
                      )}
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{task.title}</span>
                    </div>
                  </td>
                  <td className="table-td">
                    <span className="text-xs flex items-center gap-1 text-gray-600 dark:text-gray-300">
                      <StatusIcon className="w-3.5 h-3.5" />
                      {formatLabel(task.status)}
                    </span>
                  </td>
                  <td className="table-td">
                    <span className="text-xs text-gray-600 dark:text-gray-300">{formatLabel(task.priority)}</span>
                  </td>
                  <td className="table-td">
                    {task.assignee_name ? (
                      <div className="flex items-center gap-1.5">
                        <Avatar name={task.assignee_name} size="xs" />
                        <span className="text-sm text-gray-600 dark:text-gray-300">{task.assignee_name}</span>
                      </div>
                    ) : (
                      <span className="text-gray-300 dark:text-gray-600 text-sm">Unassigned</span>
                    )}
                  </td>
                  <td className="table-td">
                    {task.due_date ? (
                      <span className={`text-sm ${isOverdue(task.due_date) && task.status !== 'done' ? 'text-red-500 font-medium' : 'text-gray-600 dark:text-gray-300'}`}>
                        {formatDate(task.due_date)}
                      </span>
                    ) : (
                      <span className="text-gray-300 dark:text-gray-600">--</span>
                    )}
                  </td>
                  <td className="table-td text-sm text-gray-600 dark:text-gray-300">
                    {sectionMap[task.section_id] || '--'}
                  </td>
                </tr>
              );
            })}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-8 text-sm text-gray-400">No tasks yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Main Page Component ──────────────────────────────────────────────────────

export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { agent } = useAuth();

  const [project, setProject] = useState(null);
  const [sections, setSections] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('board');
  const [selectedTask, setSelectedTask] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const fetchAll = useCallback(async () => {
    try {
      const [proj, secs, tks, mems] = await Promise.all([
        projectsApi.get(id),
        projectsApi.listSections(id),
        projectsApi.listTasks(id),
        projectsApi.listMembers(id),
      ]);
      setProject(proj);
      setProjectName(proj.name || '');
      setSections(Array.isArray(secs) ? secs : secs.sections || []);
      setTasks(Array.isArray(tks) ? tks : tks.tasks || []);
      setMembers(Array.isArray(mems) ? mems : mems.members || []);
    } catch (e) {
      toast.error(e.message || 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchAll();
    apiClient.get('/agents').then(r => {
      setAgents(Array.isArray(r.data) ? r.data : r.data.agents || []);
    }).catch(() => {});
  }, [fetchAll]);

  const handleNameSave = async () => {
    setEditingName(false);
    if (projectName.trim() && projectName !== project.name) {
      try {
        await projectsApi.update(id, { name: projectName.trim() });
        setProject(p => ({ ...p, name: projectName.trim() }));
      } catch (e) {
        toast.error(e.message || 'Failed to rename');
        setProjectName(project.name);
      }
    }
  };

  const handleQuickAddTask = async (sectionId, title) => {
    try {
      await projectsApi.createTask(id, { title, section_id: sectionId });
      fetchAll();
    } catch (e) {
      toast.error(e.message || 'Failed to create task');
    }
  };

  const handleAddSection = async () => {
    if (!newSectionName.trim()) return;
    try {
      await projectsApi.createSection(id, { name: newSectionName.trim() });
      setNewSectionName('');
      setShowAddSection(false);
      fetchAll();
    } catch (e) {
      toast.error(e.message || 'Failed to add section');
    }
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!active || !over || active.id === over.id) return;

    const taskId = String(active.id).replace('task-', '');
    const activeTask = tasks.find(t => String(t.id) === taskId);
    if (!activeTask) return;

    // Determine target section from the over item
    let targetSectionId = null;
    const overTaskId = String(over.id).replace('task-', '');
    const overTask = tasks.find(t => String(t.id) === overTaskId);

    if (overTask) {
      targetSectionId = overTask.section_id;
    } else {
      // Over a section droppable
      const sec = sections.find(s => String(s.id) === String(over.id));
      if (sec) targetSectionId = sec.id;
    }

    if (targetSectionId && targetSectionId !== activeTask.section_id) {
      try {
        await projectsApi.moveTask(parseInt(taskId), { section_id: targetSectionId });
        fetchAll();
      } catch (e) {
        toast.error(e.message || 'Failed to move task');
      }
    }
  };

  const handleAddMemberQuick = async () => {
    // Open settings to members tab
    setShowSettings(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-500 dark:text-gray-400">Project not found</p>
        <button onClick={() => navigate('/projects')} className="btn-primary mt-4">Back to Projects</button>
      </div>
    );
  }

  // Group tasks by section for board view
  const tasksBySection = {};
  sections.forEach(s => { tasksBySection[s.id] = []; });
  tasks.forEach(t => {
    if (tasksBySection[t.section_id]) {
      tasksBySection[t.section_id].push(t);
    }
  });

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Colored dot */}
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: project.color || '#3b82f6' }} />

            {/* Editable name */}
            {editingName ? (
              <input
                autoFocus
                className="input text-lg font-bold"
                value={projectName}
                onChange={e => setProjectName(e.target.value)}
                onBlur={handleNameSave}
                onKeyDown={e => { if (e.key === 'Enter') handleNameSave(); if (e.key === 'Escape') { setProjectName(project.name); setEditingName(false); } }}
              />
            ) : (
              <h1
                className="text-lg font-bold text-gray-900 dark:text-gray-100 truncate cursor-pointer hover:text-blue-600"
                onClick={() => setEditingName(true)}
              >
                {project.name}
              </h1>
            )}

            {/* Status badge */}
            {project.status && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${STATUS_STYLES[project.status] || STATUS_STYLES.active}`}>
                {formatLabel(project.status)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            {/* Member avatars */}
            <div className="flex items-center -space-x-1.5">
              {members.slice(0, 5).map((m, i) => (
                <Avatar key={m.id || m.agent_id || i} name={m.display_name || m.agent_name} size="sm" />
              ))}
              {members.length > 5 && (
                <div className="w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center text-[10px] font-medium">
                  +{members.length - 5}
                </div>
              )}
            </div>

            {/* Add Member */}
            <button
              onClick={handleAddMemberQuick}
              className="btn-secondary text-xs py-1.5 px-2.5 flex items-center gap-1"
              title="Add Member"
            >
              <Users className="w-3.5 h-3.5" />
            </button>

            {/* Settings */}
            <button
              onClick={() => setShowSettings(true)}
              className="btn-secondary text-xs py-1.5 px-2.5"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center gap-1 mt-3">
          <button
            onClick={() => setViewMode('board')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
              viewMode === 'board'
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Board
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
            }`}
          >
            <List className="w-3.5 h-3.5" /> List
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {viewMode === 'board' ? (
          <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
            <div className="flex gap-4 p-6 h-full overflow-x-auto">
              {sections.map(section => (
                <BoardColumn
                  key={section.id}
                  section={section}
                  tasks={tasksBySection[section.id] || []}
                  onTaskClick={setSelectedTask}
                  onQuickAdd={handleQuickAddTask}
                />
              ))}

              {/* Add Section */}
              <div className="flex-shrink-0 w-72">
                {showAddSection ? (
                  <div className="bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3">
                    <input
                      autoFocus
                      className="input text-sm w-full mb-2"
                      placeholder="Section name..."
                      value={newSectionName}
                      onChange={e => setNewSectionName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleAddSection();
                        if (e.key === 'Escape') { setShowAddSection(false); setNewSectionName(''); }
                      }}
                    />
                    <div className="flex gap-1">
                      <button onClick={handleAddSection} className="btn-primary text-xs py-1 px-2 flex-1">Add</button>
                      <button onClick={() => { setShowAddSection(false); setNewSectionName(''); }} className="btn-secondary text-xs py-1 px-2">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowAddSection(true)}
                    className="w-full text-left text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 px-4 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 border-2 border-dashed border-gray-200 dark:border-gray-700 transition-colors flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Add Section
                  </button>
                )}
              </div>
            </div>
          </DndContext>
        ) : (
          <div className="p-6 overflow-y-auto h-full">
            <ListView
              tasks={tasks}
              sections={sections}
              agents={agents}
              onTaskClick={setSelectedTask}
            />
          </div>
        )}
      </div>

      {/* Task Detail Drawer */}
      {selectedTask && (
        <TaskDetailDrawer
          task={selectedTask}
          sections={sections}
          agents={agents}
          projectId={id}
          onClose={() => setSelectedTask(null)}
          onUpdate={() => { fetchAll(); }}
          onDelete={() => { fetchAll(); setSelectedTask(null); }}
        />
      )}

      {/* Project Settings Modal */}
      {showSettings && (
        <ProjectSettingsModal
          project={project}
          sections={sections}
          members={members}
          agents={agents}
          onClose={() => setShowSettings(false)}
          onUpdate={() => { fetchAll(); }}
          onDeleteProject={() => { setShowSettings(false); navigate('/projects'); }}
        />
      )}
    </div>
  );
}
