import { useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Send, Lock, ArrowRight, Zap, MessageSquare, Clock, AlertTriangle, Search, Paperclip, X, FileIcon, Image as ImageIcon, Download, ExternalLink, CheckSquare, ArrowRightLeft } from 'lucide-react';
import { useTicket, useTicketMessages, useTicketAudit, useUpdateTicket, useCreateMessage } from '../hooks/useTickets';
import { useAgents } from '../hooks/useAgents';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../api/admin';
import { ticketsApi } from '../api/tickets';
import { macrosApi } from '../api/macros';
import { snippetsApi } from '../api/snippets';
import { slasApi } from '../api/slas';
import { queryKeys } from '../utils/queryKeys';
import { StatusBadge } from '../components/shared/StatusBadge';
import { PageLoader } from '../components/shared/LoadingSpinner';
import { Modal } from '../components/shared/Modal';
import { formatDateTime, formatRelative } from '../utils/dateFormat';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';
import clsx from 'clsx';

function AuditEntry({ entry, agents, statuses, urgencyLevels }) {
  const resolveName = (field, value) => {
    if (!value || value === 'null') return null;
    const id = Number(value);
    if (field === 'assigned_agent_id') return agents?.find(a => a.id === id)?.display_name || value;
    if (field === 'status_id') return statuses?.find(s => s.id === id)?.name || value;
    if (field === 'urgency_id') return urgencyLevels?.find(u => u.id === id)?.name || value;
    return value;
  };

  const friendlyField = {
    assigned_agent_id: 'assignment',
    status_id: 'status',
    urgency_id: 'urgency',
  };

  const buildDescription = () => {
    if (entry.action === 'created') return 'created this ticket';
    if (entry.action === 'replied') return 'replied';
    if (entry.action === 'internal_note') return 'left an internal note';
    if (entry.action === 'automation_fired') return 'automation triggered';
    if (entry.action === 'macro_applied') return 'applied a macro';
    if (entry.action !== 'updated') return entry.action;

    const field = entry.field_name;
    const oldVal = resolveName(field, entry.old_value);
    const newVal = resolveName(field, entry.new_value);
    const label = friendlyField[field] || field?.replace(/_/g, ' ');

    if (field === 'assigned_agent_id') {
      if (!oldVal && newVal) return `assigned to ${newVal}`;
      if (oldVal && !newVal) return `unassigned from ${oldVal}`;
      return `reassigned from ${oldVal} to ${newVal}`;
    }

    if (oldVal && newVal) return `changed ${label} from ${oldVal} to ${newVal}`;
    if (newVal) return `set ${label} to ${newVal}`;
    return `changed ${label}`;
  };

  return (
    <div className="flex items-start gap-3 py-2">
      <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 text-xs flex-shrink-0 mt-0.5">
        {entry.agent_name?.[0]?.toUpperCase() || 'S'}
      </div>
      <div>
        <p className="text-xs text-gray-600">
          <span className="font-medium">{entry.agent_name || 'System'}</span>{' '}
          {buildDescription()}
        </p>
        <p className="text-xs text-gray-400">{formatRelative(entry.created_at)}</p>
      </div>
    </div>
  );
}

function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function isImageMimetype(mimetype) {
  return mimetype?.startsWith('image/');
}

const OFFICE_EXTENSIONS = new Set([
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp',
]);

function getOpenUrl(att) {
  const fileUrl = `${window.location.origin}/uploads/${att.filename}`;
  const ext = (att.original_filename || '').match(/\.[^.]+$/)?.[0]?.toLowerCase() || '';
  if (OFFICE_EXTENSIONS.has(ext)) {
    return `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(fileUrl)}`;
  }
  return `/uploads/${att.filename}`;
}

function AttachmentItem({ att }) {
  const isImage = isImageMimetype(att.mimetype);
  const url = `/uploads/${att.filename}`;
  const openUrl = getOpenUrl(att);
  return (
    <div className="mt-2">
      {isImage ? (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          <img src={url} alt={att.original_filename} className="max-w-xs max-h-48 rounded-lg border border-gray-200 dark:border-gray-600 cursor-pointer hover:opacity-90 transition-opacity" />
          <span className="text-xs text-gray-400 mt-0.5 block">{att.original_filename} ({formatFileSize(att.size_bytes)})</span>
        </a>
      ) : (
        <div className="inline-flex items-center gap-2 px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
          <FileIcon className="w-4 h-4 text-gray-500 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">{att.original_filename}</p>
            <p className="text-xs text-gray-400">{formatFileSize(att.size_bytes)}</p>
          </div>
          <a
            href={openUrl}
            target="_blank"
            rel="noreferrer"
            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            title="Open"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
          </a>
          <a
            href={url}
            download={att.original_filename}
            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            title="Download"
          >
            <Download className="w-3.5 h-3.5 text-gray-400" />
          </a>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message, currentAgentId }) {
  const isOwn = message.author_agent_id === currentAgentId;
  const attachments = message.attachments || [];
  const isHtml = message.body && message.body.includes('<');
  return (
    <div className={clsx('flex gap-3', message.is_internal ? 'opacity-90' : '')}>
      <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-xs font-semibold flex-shrink-0 mt-1">
        {(message.author_agent_name || message.author_name || '?')[0]?.toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-xs font-semibold text-gray-700">
            {message.author_agent_name || message.author_name || message.author_email}
          </span>
          <span className="text-xs text-gray-400">{formatDateTime(message.created_at)}</span>
          {message.is_internal && (
            <span className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
              <Lock className="w-2.5 h-2.5" /> Internal
            </span>
          )}
        </div>
        {isHtml ? (
          <iframe
            srcDoc={`<style>html,body{background:#fff!important;color:#1a1a1a!important;margin:12px 16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px}a{color:#2563eb}img[src^="cid:"]{display:none}img{max-width:100%;height:auto}</style>${message.body}`}
            sandbox="allow-same-origin"
            className={clsx(
              'w-full rounded-xl border',
              message.is_internal
                ? 'border-amber-200'
                : 'border-gray-200'
            )}
            style={{ minHeight: '80px', background: '#fff' }}
            onLoad={(e) => {
              try {
                const doc = e.target.contentDocument;
                if (doc) {
                  e.target.style.height = (doc.body.scrollHeight + 24) + 'px';
                }
              } catch {}
            }}
          />
        ) : (
          <div className={clsx(
            'rounded-xl px-4 py-3 text-sm text-gray-800 whitespace-pre-wrap',
            message.is_internal
              ? 'bg-amber-50 border border-amber-200'
              : 'bg-gray-50 border border-gray-200'
          )}>
            {message.body}
          </div>
        )}
        {attachments.length > 0 && (
          <div className={clsx('space-y-1 mt-2')}>
            {attachments.map(att => <AttachmentItem key={att.id} att={att} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function SlaIndicator({ ticketId }) {
  const { data: sla } = useQuery({
    queryKey: queryKeys.slas.ticket(ticketId),
    queryFn: () => slasApi.getTicketSla(ticketId),
  });
  if (!sla) return null;

  const now = new Date();
  const responseDue = sla.first_response_due_at ? new Date(sla.first_response_due_at) : null;
  const resolutionDue = sla.resolution_due_at ? new Date(sla.resolution_due_at) : null;

  const formatDue = (due, done, breached) => {
    if (done) return <span className="text-green-600 text-xs">✓ Met</span>;
    if (!due) return null;
    if (breached || now > due) return <span className="text-red-600 text-xs font-medium flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Breached</span>;
    const mins = Math.round((due - now) / 60000);
    const hrs = Math.floor(mins / 60);
    const remaining = hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
    return <span className="text-orange-600 text-xs">{remaining} left</span>;
  };

  return (
    <div>
      <p className="label mb-2 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> SLA</p>
      <div className="text-xs space-y-1.5 bg-gray-50 dark:bg-gray-750 rounded-lg p-3">
        <p className="text-gray-400 text-xs mb-1">{sla.policy_name}</p>
        {responseDue && (
          <div className="flex justify-between items-center">
            <span className="text-gray-500">Response:</span>
            {formatDue(responseDue, sla.first_response_at, sla.first_response_breached)}
          </div>
        )}
        {resolutionDue && (
          <div className="flex justify-between items-center">
            <span className="text-gray-500">Resolution:</span>
            {formatDue(resolutionDue, sla.resolved_at, sla.resolution_breached)}
          </div>
        )}
      </div>
    </div>
  );
}

function SnippetPickerModal({ isOpen, onClose, onInsert }) {
  const [q, setQ] = useState('');
  const { data: snippets = [] } = useQuery({
    queryKey: queryKeys.snippets.list({ q }),
    queryFn: () => snippetsApi.list({ q }),
    enabled: isOpen,
  });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Insert Snippet" size="md">
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="input pl-9"
            placeholder="Search snippets..."
            value={q}
            onChange={e => setQ(e.target.value)}
            autoFocus
          />
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
          {snippets.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No snippets found</p>
          ) : snippets.map(s => (
            <button
              key={s.id}
              onClick={() => { onInsert(s.body); onClose(); }}
              className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition-colors"
            >
              <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{s.title}</p>
              {s.shortcode && <span className="text-xs text-blue-500">::{s.shortcode}</span>}
              <p className="text-xs text-gray-400 mt-0.5 truncate">{s.body}</p>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

export function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { agent } = useAuth();
  const qc = useQueryClient();
  const [replyBody, setReplyBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [showSnippets, setShowSnippets] = useState(false);
  const [showMacros, setShowMacros] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [bridgeDeptId, setBridgeDeptId] = useState('');
  const fileInputRef = useRef(null);

  const { data: ticket, isLoading } = useTicket(id);
  const { data: messages = [] } = useTicketMessages(id);
  const { data: audit = [] } = useTicketAudit(id);
  const { data: agents } = useAgents();
  const allAgents = agents; // audit entries need full list, but backend already filters by department
  const { data: statuses } = useQuery({ queryKey: ['lookups', 'statuses'], queryFn: ticketsApi.getStatuses });
  const { data: urgencyLevels } = useQuery({ queryKey: ['lookups', 'urgency'], queryFn: ticketsApi.getUrgencyLevels });
  const { data: labels } = useQuery({ queryKey: ['lookups', 'labels'], queryFn: ticketsApi.getLabels });
  const { data: macros = [] } = useQuery({ queryKey: queryKeys.macros.list(), queryFn: macrosApi.list });
  const { data: departments = [] } = useQuery({ queryKey: ['lookups', 'departments'], queryFn: ticketsApi.getDepartments });

  const updateTicket = useUpdateTicket(id);
  const createMessage = useCreateMessage(id);

  const applyMacroMut = useMutation({
    mutationFn: (macroId) => macrosApi.apply(macroId, id),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.detail(id) });
      qc.invalidateQueries({ queryKey: queryKeys.tickets.messages(id) });
      qc.invalidateQueries({ queryKey: queryKeys.tickets.audit(id) });
      toast.success(`Macro applied: ${data.applied.join(', ')}`);
      setShowMacros(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const convertToTaskMut = useMutation({
    mutationFn: (data) => ticketsApi.convertToTask(id, data),
    onSuccess: (task) => {
      toast.success(`Converted to Task #${task.id}`);
      setShowConvertModal(false);
      navigate('/tasks');
    },
    onError: (e) => toast.error(e.message),
  });

  const transferMut = useMutation({
    mutationFn: (data) => ticketsApi.transfer(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.detail(id) });
      qc.invalidateQueries({ queryKey: queryKeys.tickets.audit(id) });
      toast.success('Ticket transferred');
      setShowTransferModal(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const handlePropertyChange = async (key, value) => {
    await updateTicket.mutateAsync({ [key]: value === '' ? null : value });
  };

  const handleLabelToggle = async (labelId) => {
    const currentIds = ticket?.labels?.map(l => l.id) || [];
    const newIds = currentIds.includes(labelId)
      ? currentIds.filter(l => l !== labelId)
      : [...currentIds, labelId];
    await updateTicket.mutateAsync({ label_ids: newIds });
  };

  const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

  const addFiles = useCallback((files) => {
    const valid = [];
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} exceeds 50MB limit`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length) setAttachedFiles(prev => [...prev, ...valid]);
  }, []);

  const removeFile = (index) => setAttachedFiles(prev => prev.filter((_, i) => i !== index));

  const handleReply = async (e) => {
    e.preventDefault();
    if (!replyBody.trim() && attachedFiles.length === 0) return;
    await createMessage.mutateAsync({ body: replyBody, is_internal: isInternal, attachments: attachedFiles });
    setReplyBody('');
    setAttachedFiles([]);
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) addFiles(Array.from(e.dataTransfer.files));
  }, [addFiles]);

  const handleDragOver = useCallback((e) => { e.preventDefault(); setIsDragOver(true); }, []);
  const handleDragLeave = useCallback(() => setIsDragOver(false), []);

  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length) { addFiles(files); e.preventDefault(); }
  }, [addFiles]);

  if (isLoading) return <PageLoader />;
  if (!ticket) return <div className="p-6 text-gray-500">Ticket not found</div>;

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden">
      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header */}
        <div className="px-4 md:px-6 py-3 md:py-4 border-b border-gray-200 bg-white">
          <button onClick={() => navigate(-1)} className="btn-ghost -ml-1 mb-2">
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono text-gray-400">{ticket.ticket_number}</span>
                <StatusBadge name={ticket.status_name} color={ticket.status_color} />
                <StatusBadge name={ticket.urgency_name} color={ticket.urgency_color} />
              </div>
              <h1 className="text-lg font-bold text-gray-900">{ticket.subject}</h1>
              <p className="text-sm text-gray-500 mt-1">
                {ticket.requester_display_name || ticket.requester_name} ·{' '}
                {ticket.requester_user_email || ticket.requester_email} ·{' '}
                Created {formatRelative(ticket.created_at)}
              </p>
            </div>
          </div>
          {ticket.labels?.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {ticket.labels.map(l => (
                <StatusBadge key={l.id} name={l.name} color={l.color} size="sm" />
              ))}
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4">
          {ticket.description && (
            <div className="flex gap-3">
              <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-xs font-semibold flex-shrink-0 mt-1">
                {(ticket.requester_display_name || ticket.requester_name || '?')[0]?.toUpperCase()}
              </div>
              <div className="flex-1">
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                    {ticket.requester_display_name || ticket.requester_name || ticket.requester_email}
                  </span>
                  <span className="text-xs text-gray-400">{formatDateTime(ticket.created_at)}</span>
                  <span className="text-xs text-gray-300 dark:text-gray-500">Original description</span>
                </div>
                {ticket.description && ticket.description.includes('<') ? (
                  <iframe
                    srcDoc={`<style>html,body{background:#fff!important;color:#1a1a1a!important;margin:12px 16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px}a{color:#2563eb}img[src^="cid:"]{display:none}img{max-width:100%;height:auto}</style>${ticket.description.replace(/src="cid:[^"]*"/gi, 'src="" style="display:none"')}`}
                    sandbox="allow-same-origin"
                    className="w-full rounded-xl border border-blue-100 dark:border-blue-800"
                    style={{ minHeight: '120px', background: '#fff' }}
                    onLoad={(e) => {
                      try {
                        const doc = e.target.contentDocument;
                        if (doc) {
                          e.target.style.height = (doc.body.scrollHeight + 24) + 'px';
                        }
                      } catch {}
                    }}
                  />
                ) : (
                  <div className="rounded-xl px-4 py-3 text-sm text-gray-800 dark:text-gray-200 bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800 whitespace-pre-wrap">
                    {ticket.description}
                  </div>
                )}
                {ticket.attachments?.length > 0 && (
                  <div className="space-y-1 mt-2">
                    {ticket.attachments.map(att => <AttachmentItem key={att.id} att={att} />)}
                  </div>
                )}
              </div>
            </div>
          )}

          {messages.map(msg => (
            <MessageBubble key={msg.id} message={msg} currentAgentId={agent?.id} />
          ))}
        </div>

        {/* Reply box */}
        <div
          className={clsx('border-t border-gray-200 bg-white px-4 md:px-6 py-3 md:py-4 transition-colors', isDragOver && 'bg-blue-50 border-blue-300')}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => setIsInternal(false)}
              className={clsx('btn text-xs py-1 px-3', !isInternal ? 'btn-primary' : 'btn-secondary')}
            >
              <Send className="w-3 h-3" /> Reply
            </button>
            <button
              type="button"
              onClick={() => setIsInternal(true)}
              className={clsx('btn text-xs py-1 px-3', isInternal ? 'bg-amber-100 text-amber-700 border border-amber-300' : 'btn-secondary')}
            >
              <Lock className="w-3 h-3" /> Internal Note
            </button>
            <div className="flex gap-2 ml-auto">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-secondary text-xs py-1 px-3"
                title="Attach files (max 50MB each)"
              >
                <Paperclip className="w-3 h-3" /> Attach
              </button>
              <button
                type="button"
                onClick={() => setShowSnippets(true)}
                className="btn btn-secondary text-xs py-1 px-3"
                title="Insert canned response"
              >
                <MessageSquare className="w-3 h-3" /> Snippet
              </button>
              <button
                type="button"
                onClick={handleReply}
                disabled={(!replyBody.trim() && attachedFiles.length === 0) || createMessage.isPending}
                className="btn btn-primary text-xs py-1 px-3"
              >
                <Send className="w-3 h-3" /> {createMessage.isPending ? 'Sending...' : isInternal ? 'Add Note' : 'Send Reply'}
              </button>
            </div>
          </div>
          <form onSubmit={handleReply}>
            <input
              type="file"
              ref={fileInputRef}
              onChange={e => { addFiles(Array.from(e.target.files)); e.target.value = ''; }}
              multiple
              className="hidden"
            />
            <textarea
              rows={3}
              value={replyBody}
              onChange={e => setReplyBody(e.target.value)}
              onPaste={handlePaste}
              placeholder={isDragOver ? 'Drop files here...' : isInternal ? 'Write an internal note (not visible to users)...' : 'Write a reply... (paste or drop files here)'}
              className={clsx('input resize-none', isInternal && 'border-amber-300 focus:ring-amber-400', isDragOver && 'border-blue-400 border-dashed')}
            />

            {/* Attached files preview */}
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {attachedFiles.map((file, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg px-2.5 py-1.5 text-xs">
                    {file.type?.startsWith('image/') ? (
                      <ImageIcon className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                    ) : (
                      <FileIcon className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
                    )}
                    <span className="text-gray-700 dark:text-gray-300 max-w-[150px] truncate">{file.name}</span>
                    <span className="text-gray-400">{formatFileSize(file.size)}</span>
                    <button type="button" onClick={() => removeFile(i)} className="text-gray-400 hover:text-red-500 ml-0.5">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {attachedFiles.length > 0 && (
              <div className="mt-2">
                <span className="text-xs text-gray-400">
                  {attachedFiles.length} file{attachedFiles.length > 1 ? 's' : ''} attached
                </span>
              </div>
            )}
          </form>

          <SnippetPickerModal
            isOpen={showSnippets}
            onClose={() => setShowSnippets(false)}
            onInsert={(text) => setReplyBody(prev => prev + (prev ? '\n\n' : '') + text)}
          />
        </div>
      </div>

      {/* Properties sidebar */}
      <div className="w-full md:w-72 border-t md:border-t-0 md:border-l border-gray-200 bg-white dark:bg-gray-800 dark:border-gray-700 overflow-y-auto flex-shrink-0">
        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Properties</h3>
            {macros.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => setShowMacros(v => !v)}
                  className="btn btn-secondary text-xs py-1 px-2 flex items-center gap-1"
                  title="Apply Macro"
                >
                  <Zap className="w-3 h-3" /> Macro
                </button>
                {showMacros && (
                  <div className="absolute right-0 top-8 z-20 w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg py-1">
                    <p className="text-xs text-gray-400 px-3 py-1.5 border-b border-gray-100">Apply Macro</p>
                    {macros.map(m => (
                      <button
                        key={m.id}
                        onClick={() => applyMacroMut.mutate(m.id)}
                        disabled={applyMacroMut.isPending}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 dark:hover:bg-blue-900/20 text-gray-700 dark:text-gray-300"
                      >
                        <p className="font-medium">{m.name}</p>
                        {m.description && <p className="text-xs text-gray-400">{m.description}</p>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <SlaIndicator ticketId={id} />

          <PropertySelect
            label="Status"
            value={ticket.status_id}
            options={statuses?.map(s => ({ value: s.id, label: s.name, color: s.color })) || []}
            onChange={v => handlePropertyChange('status_id', v)}
          />

          <PropertySelect
            label="Urgency"
            value={ticket.urgency_id}
            options={urgencyLevels?.map(u => ({ value: u.id, label: u.name, color: u.color })) || []}
            onChange={v => handlePropertyChange('urgency_id', v)}
          />

          <PropertySelect
            label="Assigned To"
            value={ticket.assigned_agent_id || ''}
            options={[
              { value: '', label: 'Unassigned' },
              ...(agents?.filter(a => a.is_active).map(a => ({ value: a.id, label: a.display_name })) || []),
            ]}
            onChange={v => handlePropertyChange('assigned_agent_id', v)}
          />

          {/* Labels */}
          {labels && (
            <div>
              <p className="label mb-2">Labels</p>
              <div className="flex flex-wrap gap-1.5">
                {labels.map(l => {
                  const active = ticket.labels?.some(tl => tl.id === l.id);
                  return (
                    <button
                      key={l.id}
                      onClick={() => handleLabelToggle(l.id)}
                      className="badge cursor-pointer transition-all"
                      style={{
                        backgroundColor: active ? `${l.color}25` : '#f9fafb',
                        color: active ? l.color : '#9ca3af',
                        border: `1px solid ${active ? l.color : '#e5e7eb'}`,
                      }}
                    >
                      {l.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bridge Actions */}
          <div>
            <p className="label mb-2">Actions</p>
            <div className="flex gap-2">
              <button
                onClick={() => { setBridgeDeptId(ticket.department_id || ''); setShowConvertModal(true); }}
                className="btn-secondary text-xs py-1.5 px-2.5 flex items-center gap-1.5 flex-1"
              >
                <CheckSquare className="w-3.5 h-3.5" /> Convert to Task
              </button>
              <button
                onClick={() => { setBridgeDeptId(''); setShowTransferModal(true); }}
                className="btn-secondary text-xs py-1.5 px-2.5 flex items-center gap-1.5 flex-1"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer
              </button>
            </div>
          </div>

          {/* Audit */}
          <div>
            <p className="label mb-2">Activity</p>
            <div className="space-y-1 divide-y divide-gray-100">
              {audit.map(entry => <AuditEntry key={entry.id} entry={entry} agents={allAgents} statuses={statuses} urgencyLevels={urgencyLevels} />)}
            </div>
          </div>
        </div>
      </div>

      {/* Convert to Task Modal */}
      <Modal isOpen={showConvertModal} onClose={() => setShowConvertModal(false)} title="Convert Ticket to Task" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            This will create a new task from ticket <span className="font-semibold">#{ticket?.ticket_number}</span>.
            The ticket will remain open and linked to the task.
          </p>
          <div>
            <label className="label">Department</label>
            <select className="input text-gray-900 dark:text-gray-100" value={bridgeDeptId} onChange={e => setBridgeDeptId(e.target.value)}>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}{d.id === ticket?.department_id ? ' (current)' : ''}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setShowConvertModal(false)} className="btn-secondary">Cancel</button>
            <button
              onClick={() => convertToTaskMut.mutate({ department_id: bridgeDeptId || undefined })}
              disabled={convertToTaskMut.isPending}
              className="btn-primary flex items-center gap-1.5"
            >
              <CheckSquare className="w-4 h-4" /> {convertToTaskMut.isPending ? 'Converting...' : 'Convert'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Transfer Department Modal */}
      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="Transfer to Department" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Transfer ticket <span className="font-semibold">#{ticket?.ticket_number}</span> to another department.
            The assigned agent will be cleared.
          </p>
          <div>
            <label className="label">Target Department</label>
            <select className="input text-gray-900 dark:text-gray-100" value={bridgeDeptId} onChange={e => setBridgeDeptId(e.target.value)}>
              <option value="">Select department...</option>
              {departments.filter(d => d.id !== ticket?.department_id).map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setShowTransferModal(false)} className="btn-secondary">Cancel</button>
            <button
              onClick={() => transferMut.mutate({ department_id: parseInt(bridgeDeptId) })}
              disabled={transferMut.isPending || !bridgeDeptId}
              className="btn-primary flex items-center gap-1.5"
            >
              <ArrowRightLeft className="w-4 h-4" /> {transferMut.isPending ? 'Transferring...' : 'Transfer'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function PropertySelect({ label, value, options, onChange }) {
  return (
    <div>
      <p className="label">{label}</p>
      <select
        value={value || ''}
        onChange={e => onChange(e.target.value)}
        className="input text-gray-900 dark:text-gray-100"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
