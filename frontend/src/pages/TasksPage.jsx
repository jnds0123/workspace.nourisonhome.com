import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Square, Trash2, Link, Pencil, Paperclip, MessageSquare, X, Upload, FileText, ChevronLeft, ChevronRight, Ticket, ArrowRightLeft } from 'lucide-react';
import { tasksApi } from '../api/tasks';
import { ticketsApi } from '../api/tickets';
import { queryKeys } from '../utils/queryKeys';
import { Modal } from '../components/shared/Modal';
import { PageLoader } from '../components/shared/LoadingSpinner';
import { useAgents } from '../hooks/useAgents';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const TASK_PAGE_SIZE = 10;

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString();
}

function formatDateTime(d) {
  if (!d) return '';
  const dt = new Date(d);
  return dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ── Drop Zone Component ──
function DropZone({ taskId, onUploaded }) {
  const qc = useQueryClient();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [focused, setFocused] = useState(false);
  const fileRef = useRef();
  const dropRef = useRef();

  const handleFiles = useCallback(async (files) => {
    if (!files.length) return;
    setUploading(true);
    try {
      await tasksApi.uploadAttachments(taskId, Array.from(files));
      qc.invalidateQueries({ queryKey: ['task-attachments', taskId] });
      toast.success(`${files.length} file(s) uploaded`);
      if (onUploaded) onUploaded();
    } catch (e) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }, [taskId, qc, onUploaded]);

  // Paste handler
  useEffect(() => {
    const handler = (e) => {
      if (!e.clipboardData?.files?.length) return;
      e.preventDefault();
      handleFiles(e.clipboardData.files);
    };
    const el = dropRef.current;
    if (el) el.addEventListener('paste', handler);
    return () => { if (el) el.removeEventListener('paste', handler); };
  }, [handleFiles]);

  const onDragOver = (e) => { e.preventDefault(); setDragging(true); };
  const onDragLeave = () => setDragging(false);
  const onDrop = (e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); };

  return (
    <div
      ref={dropRef}
      tabIndex={0}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={() => fileRef.current?.click()}
      className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors outline-none ${
        dragging || focused
          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
          : 'border-gray-300 dark:border-gray-600 hover:border-gray-400'
      }`}
    >
      <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
      {uploading ? (
        <p className="text-sm text-gray-500">Uploading...</p>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <Upload className={`w-5 h-5 ${focused ? 'text-blue-500' : 'text-gray-400'}`} />
          <p className={`text-sm ${focused ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500'}`}>
            {focused ? 'Ctrl + V to paste from clipboard' : 'Drop files here, click to browse, or paste from clipboard'}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Task Detail / Edit Modal ──
function TaskDetailModal({ task, isOpen, onClose, agents }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [noteText, setNoteText] = useState('');
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [bridgeDeptId, setBridgeDeptId] = useState('');

  const { data: departments = [] } = useQuery({ queryKey: ['lookups', 'departments'], queryFn: ticketsApi.getDepartments });

  useEffect(() => {
    if (task) {
      setForm({
        title: task.title || '',
        description: task.description || '',
        assigned_to_agent_id: task.assigned_to_agent_id || '',
        due_date: task.due_date ? task.due_date.slice(0, 10) : '',
        ticket_id: task.ticket_id || '',
      });
      setEditing(false);
      setNoteText('');
    }
  }, [task]);

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['task-notes', task?.id],
    queryFn: () => tasksApi.listNotes(task.id),
    enabled: !!task,
  });

  const { data: attachments = [], isLoading: attsLoading } = useQuery({
    queryKey: ['task-attachments', task?.id],
    queryFn: () => tasksApi.listAttachments(task.id),
    enabled: !!task,
  });

  const updateMut = useMutation({
    mutationFn: (data) => tasksApi.update(task.id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success('Task updated');
      setEditing(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const addNoteMut = useMutation({
    mutationFn: (body) => tasksApi.createNote(task.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['task-notes', task.id] });
      setNoteText('');
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteNoteMut = useMutation({
    mutationFn: tasksApi.deleteNote,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task-notes', task?.id] }),
    onError: (e) => toast.error(e.message),
  });

  const deleteAttMut = useMutation({
    mutationFn: tasksApi.deleteAttachment,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['task-attachments', task?.id] }); toast.success('File removed'); },
    onError: (e) => toast.error(e.message),
  });

  const convertToTicketMut = useMutation({
    mutationFn: (data) => tasksApi.convertToTicket(task.id, data),
    onSuccess: (ticket) => {
      toast.success(`Converted to Ticket #${ticket.ticket_number}`);
      setShowConvertModal(false);
      onClose();
      navigate(`/tickets/${ticket.id}`);
    },
    onError: (e) => toast.error(e.message),
  });

  const transferMut = useMutation({
    mutationFn: (data) => tasksApi.transfer(task.id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success('Task transferred');
      setShowTransferModal(false);
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  if (!task) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit Task' : task.title} size="2xl">
      <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
        {/* Edit Form / Detail View */}
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); updateMut.mutate(form); }} className="space-y-3">
            <div>
              <label className="label">Title *</label>
              <input className="input" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
            </div>
            <div>
              <label className="label">Description</label>
              {form.description && form.description.includes('<') ? (
                <div className="text-xs text-gray-400 italic py-1">HTML content (not editable here — visible in detail view)</div>
              ) : (
                <textarea className="input" rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Assign To</label>
                <select className="input" value={form.assigned_to_agent_id} onChange={e => setForm(p => ({ ...p, assigned_to_agent_id: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Due Date</label>
                <input type="date" className="input" value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="label">Ticket ID (optional)</label>
              <input type="number" className="input" placeholder="e.g. 42" value={form.ticket_id} onChange={e => setForm(p => ({ ...p, ticket_id: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary" disabled={updateMut.isPending}>Save</button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex gap-4 text-xs text-gray-500">
                <span>Assigned: {task.assigned_to_name || 'Unassigned'}</span>
                <span>Due: {formatDate(task.due_date)}</span>
                {task.ticket_number && <span>Ticket: {task.ticket_number}</span>}
              </div>
              <button onClick={() => setEditing(true)} className="btn-secondary flex items-center gap-1.5 text-xs flex-shrink-0">
                <Pencil className="w-3 h-3" /> Edit
              </button>
            </div>
            {task.description && (
              task.description.includes('<') ? (
                <iframe
                  srcDoc={`<style>html,body{background:#fff!important;color:#1a1a1a!important;margin:12px 16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px}a{color:#2563eb}img[src^="cid:"]{display:none}img{max-width:100%;height:auto}</style>${task.description}`}
                  sandbox="allow-same-origin"
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700"
                  style={{ minHeight: '150px', maxHeight: '500px', background: '#fff' }}
                  onLoad={e => { const h = e.target.contentDocument?.body?.scrollHeight; if (h) e.target.style.height = Math.min(h + 32, 500) + 'px'; }}
                />
              ) : (
                <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{task.description}</p>
              )
            )}
            <p className="text-xs text-gray-400">Created {formatDateTime(task.created_at)} by {task.created_by_name}</p>
          </div>
        )}

        {/* Attachments Section */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-1.5">
            <Paperclip className="w-4 h-4" /> Attachments ({attachments.length})
          </h4>
          <DropZone taskId={task.id} />
          {attsLoading ? (
            <p className="text-xs text-gray-400 mt-2">Loading...</p>
          ) : attachments.length > 0 && (
            <div className="mt-2 space-y-1">
              {attachments.map(att => (
                <div key={att.id} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-750 rounded text-sm group">
                  <FileText className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <a href={`/uploads/${att.filename}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline truncate flex-1">
                    {att.original_filename}
                  </a>
                  <span className="text-xs text-gray-400 flex-shrink-0">{formatFileSize(att.size_bytes)}</span>
                  <span className="text-xs text-gray-400 flex-shrink-0">{formatDateTime(att.created_at)}</span>
                  <button onClick={() => deleteAttMut.mutate(att.id)} className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 flex-shrink-0">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notes Section */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" /> Notes ({notes.length})
          </h4>
          <div className="flex gap-2">
            <textarea
              className="input flex-1"
              rows={2}
              placeholder="Add a note..."
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && noteText.trim()) {
                  addNoteMut.mutate(noteText.trim());
                }
              }}
            />
            <button
              onClick={() => { if (noteText.trim()) addNoteMut.mutate(noteText.trim()); }}
              disabled={!noteText.trim() || addNoteMut.isPending}
              className="btn-primary self-end"
            >
              Add
            </button>
          </div>
          {notesLoading ? (
            <p className="text-xs text-gray-400 mt-2">Loading...</p>
          ) : notes.length > 0 && (
            <div className="mt-3 space-y-2">
              {notes.map(note => (
                <div key={note.id} className="p-3 bg-gray-50 dark:bg-gray-750 rounded group">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{note.agent_name}</span>
                      <span className="text-xs text-gray-400">{formatDateTime(note.created_at)}</span>
                    </div>
                    <button onClick={() => deleteNoteMut.mutate(note.id)} className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{note.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bridge Actions */}
        <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
          <p className="text-xs font-semibold text-gray-500 mb-2">Actions</p>
          <div className="flex gap-2">
            <button
              onClick={() => { setBridgeDeptId(task.department_id || ''); setShowConvertModal(true); }}
              className="btn-secondary text-xs py-1.5 px-2.5 flex items-center gap-1.5 flex-1"
            >
              <Ticket className="w-3.5 h-3.5" /> Convert to Ticket
            </button>
            <button
              onClick={() => { setBridgeDeptId(''); setShowTransferModal(true); }}
              className="btn-secondary text-xs py-1.5 px-2.5 flex items-center gap-1.5 flex-1"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer
            </button>
          </div>
        </div>
      </div>

      {/* Convert to Ticket Modal */}
      {showConvertModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={() => setShowConvertModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-sm p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Convert Task to Ticket</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              This will create a new ticket from this task. The task will be linked to the new ticket.
            </p>
            <div>
              <label className="label">Department</label>
              <select className="input text-gray-900 dark:text-gray-100" value={bridgeDeptId} onChange={e => setBridgeDeptId(e.target.value)}>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}{d.id === task.department_id ? ' (current)' : ''}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button onClick={() => setShowConvertModal(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => convertToTicketMut.mutate({ department_id: bridgeDeptId || undefined })}
                disabled={convertToTicketMut.isPending}
                className="btn-primary flex items-center gap-1.5"
              >
                <Ticket className="w-4 h-4" /> {convertToTicketMut.isPending ? 'Converting...' : 'Convert'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Department Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={() => setShowTransferModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-sm p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Transfer Task to Department</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Transfer this task to another department. The assigned agent will be cleared.
            </p>
            <div>
              <label className="label">Target Department</label>
              <select className="input text-gray-900 dark:text-gray-100" value={bridgeDeptId} onChange={e => setBridgeDeptId(e.target.value)}>
                <option value="">Select department...</option>
                {departments.filter(d => d.id !== task.department_id).map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button onClick={() => setShowTransferModal(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => transferMut.mutate({ department_id: parseInt(bridgeDeptId) })}
                disabled={transferMut.isPending || !bridgeDeptId}
                className="btn-primary flex items-center gap-1.5"
              >
                <ArrowRightLeft className="w-4 h-4" /> {transferMut.isPending ? 'Transferring...' : 'Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function TasksPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [filter, setFilter] = useState('incomplete');
  const [taskPage, setTaskPage] = useState(1);
  const [taskShowAll, setTaskShowAll] = useState(false);
  const { data: agents = [] } = useAgents();

  const [form, setForm] = useState({
    title: '',
    description: '',
    assigned_to_agent_id: '',
    due_date: '',
    ticket_id: '',
  });

  const params = filter === 'incomplete' ? { completed: 'false' }
               : filter === 'complete' ? { completed: 'true' }
               : {};

  const { data: allTasks = [], isLoading } = useQuery({
    queryKey: queryKeys.tasks.list(params),
    queryFn: () => tasksApi.list(params),
  });

  const taskTotalPages = Math.ceil(allTasks.length / TASK_PAGE_SIZE);
  const tasks = taskShowAll
    ? allTasks
    : allTasks.slice((taskPage - 1) * TASK_PAGE_SIZE, taskPage * TASK_PAGE_SIZE);

  const createMut = useMutation({
    mutationFn: tasksApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success('Task created');
      setShowCreate(false);
      setForm({ title: '', description: '', assigned_to_agent_id: '', due_date: '', ticket_id: '' });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, is_completed }) => tasksApi.update(id, { is_completed }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.tasks.all }),
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: tasksApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.tasks.all }); toast.success('Deleted'); },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    const handler = () => setShowCreate(true);
    window.addEventListener('open-add-task', handler);
    return () => window.removeEventListener('open-add-task', handler);
  }, []);

  return (
    <div className="p-6">
      {/* Filter tabs */}
      <div className="flex gap-1 mb-4">
        {[['incomplete', 'Active'], ['complete', 'Completed'], ['all', 'All']].map(([val, label]) => (
          <button
            key={val}
            onClick={() => { setFilter(val); setTaskPage(1); setTaskShowAll(false); }}
            className={`px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
              filter === val
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : tasks.length === 0 ? (
          <div className="p-12 text-center">
            <CheckSquare className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-400">No tasks found</p>
          </div>
        ) : (
          <>
            <div className={taskShowAll ? 'max-h-[70vh] overflow-y-auto' : ''}>
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="table-th w-8"></th>
                    <th className="table-th">Title</th>
                    <th className="table-th">Assigned To</th>
                    <th className="table-th">Due Date</th>
                    <th className="table-th">Ticket</th>
                    <th className="table-th w-20"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {tasks.map(task => (
                    <tr key={task.id} className={`hover:bg-gray-50 dark:hover:bg-gray-750 ${task.is_completed ? 'opacity-60' : ''}`}>
                      <td className="table-td">
                        <button
                          onClick={() => toggleMut.mutate({ id: task.id, is_completed: !task.is_completed })}
                          className="text-gray-400 hover:text-blue-600"
                        >
                          {task.is_completed
                            ? <CheckSquare className="w-4 h-4 text-green-500" />
                            : <Square className="w-4 h-4" />
                          }
                        </button>
                      </td>
                      <td className="table-td">
                        <button
                          onClick={() => setSelectedTask(task)}
                          className="text-left w-full"
                        >
                          <p className={`text-sm font-medium text-gray-900 dark:text-gray-100 hover:text-blue-600 ${task.is_completed ? 'line-through text-gray-400' : ''}`}>
                            {task.title}
                          </p>
                          {(task.requester_name || task.requester_email) ? (
                            <p className="text-xs text-gray-400 mt-0.5 truncate max-w-xs">
                              {task.requester_name}{task.requester_name && task.requester_email ? ' · ' : ''}{task.requester_email}
                            </p>
                          ) : task.description && !task.description.includes('<') ? (
                            <p className="text-xs text-gray-400 mt-0.5 truncate max-w-xs">{task.description}</p>
                          ) : null}
                        </button>
                      </td>
                      <td className="table-td text-sm text-gray-600 dark:text-gray-300">
                        {task.assigned_to_name || <span className="text-gray-300">Unassigned</span>}
                      </td>
                      <td className="table-td">
                        {task.due_date ? (
                          <span className={`text-sm ${new Date(task.due_date) < new Date() && !task.is_completed ? 'text-red-600 font-medium' : 'text-gray-600 dark:text-gray-300'}`}>
                            {formatDate(task.due_date)}
                          </span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="table-td">
                        {task.ticket_number ? (
                          <button
                            onClick={() => navigate(`/tickets/${task.ticket_id}`)}
                            className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                          >
                            <Link className="w-3 h-3" />
                            {task.ticket_number}
                          </button>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="table-td">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setSelectedTask(task)}
                            className="btn-ghost p-1.5 text-gray-300 hover:text-blue-600"
                            title="View / Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteMut.mutate(task.id)}
                            className="btn-ghost p-1.5 text-gray-300 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {allTasks.length > TASK_PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  {taskShowAll
                    ? `Showing all ${allTasks.length} tasks`
                    : `Page ${taskPage} of ${taskTotalPages} (${allTasks.length} total)`}
                </p>
                <div className="flex items-center gap-1">
                  {taskShowAll ? (
                    <button
                      onClick={() => { setTaskShowAll(false); setTaskPage(1); }}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      Paginate
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={taskPage <= 1}
                        onClick={() => setTaskPage(p => p - 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {Array.from({ length: taskTotalPages }, (_, i) => i + 1).map(p => (
                        <button
                          key={p}
                          onClick={() => setTaskPage(p)}
                          className={`py-1.5 px-3 text-xs rounded-lg transition-colors ${
                            p === taskPage ? 'bg-blue-600 text-white' : 'btn-secondary'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                      <button
                        disabled={taskPage >= taskTotalPages}
                        onClick={() => setTaskPage(p => p + 1)}
                        className="btn-secondary py-1.5 px-3 disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => { setTaskShowAll(true); setTaskPage(1); }}
                        className="btn-secondary py-1.5 px-3 text-xs ml-2"
                      >
                        Show All
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="New Task" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3">
          <div>
            <label className="label">Title *</label>
            <input
              className="input"
              required
              value={form.title}
              onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
              placeholder="Task description..."
            />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea
              className="input"
              rows={2}
              value={form.description}
              onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div>
            <label className="label">Assign To</label>
            <select className="input" value={form.assigned_to_agent_id} onChange={e => setForm(p => ({ ...p, assigned_to_agent_id: e.target.value }))}>
              <option value="">Unassigned</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Due Date</label>
            <input type="date" className="input" value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} />
          </div>
          <div>
            <label className="label">Ticket ID (optional)</label>
            <input type="number" className="input" placeholder="e.g. 42" value={form.ticket_id} onChange={e => setForm(p => ({ ...p, ticket_id: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMut.isPending}>Create</button>
          </div>
        </form>
      </Modal>

      {/* Detail / Edit Modal */}
      <TaskDetailModal
        task={selectedTask}
        isOpen={!!selectedTask}
        onClose={() => setSelectedTask(null)}
        agents={agents}
      />
    </div>
  );
}
