import { useState, useEffect, useCallback } from 'react';
import { Mail, MailOpen, RefreshCw, ChevronLeft, ChevronRight, Paperclip, Star, Reply, ReplyAll, Forward, Trash2, ArrowLeft, ChevronDown, ChevronUp, Circle } from 'lucide-react';
import { mailApi } from '../api/mail';
import { useAuth } from '../auth/AuthProvider';
import { MailboxSidebar } from '../components/mail/MailboxSidebar';
import { EmailViewer } from '../components/mail/EmailViewer';
import { ComposeEditor } from '../components/mail/ComposeEditor';
import { useUiStore } from '../store/uiStore';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import toast from 'react-hot-toast';

const PAGE_SIZE = 25;

function formatTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) return formatTime(dateStr);
  const isThisYear = d.getFullYear() === now.getFullYear();
  if (isThisYear) return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function senderName(from) {
  if (!from?.emailAddress) return 'Unknown';
  return from.emailAddress.name || from.emailAddress.address;
}

// ─── Date grouping helpers ────────────────────────────────────────────────────

function getDateGroup(dateStr) {
  if (!dateStr) return 'Older';
  const d = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);

  if (d >= today) return 'Today';
  if (d >= yesterday) return 'Yesterday';
  if (d >= weekStart) return 'This Week';
  if (d >= monthStart) return 'This Month';
  if (d >= yearStart) return 'This Year';
  return d.getFullYear().toString();
}

function groupMessagesByDate(msgs) {
  const groups = [];
  const groupMap = new Map();
  for (const msg of msgs) {
    const key = getDateGroup(msg.receivedDateTime);
    if (!groupMap.has(key)) {
      const group = { label: key, messages: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    groupMap.get(key).messages.push(msg);
  }
  return groups;
}

// ─── Main component ───────────────────────────────────────────────────────────

export function MailboxPage() {
  const { agent } = useAuth();
  const mailSearchQuery = useUiStore(s => s.mailSearchQuery);
  const setMailSearchQuery = useUiStore(s => s.setMailSearchQuery);

  // State
  const [mailboxes, setMailboxes] = useState([]);
  const [selectedMailbox, setSelectedMailbox] = useState(null);
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState('inbox');
  const [messages, setMessages] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [fullMessage, setFullMessage] = useState(null);
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  const [composeMode, setComposeMode] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [emptying, setEmptying] = useState(false);
  const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);

  // Use agent's own email as the only mailbox
  useEffect(() => {
    if (!agent?.email) return;
    const agentMailbox = { id: 'personal', email: agent.email, displayName: agent.displayName };
    setMailboxes([agentMailbox]);
    setSelectedMailbox(agent.email);
  }, [agent?.email]);

  // Clear search when leaving mailbox page
  useEffect(() => {
    return () => setMailSearchQuery('');
  }, []);

  // Load folders when mailbox changes
  useEffect(() => {
    if (!selectedMailbox) return;
    mailApi.getFolders(selectedMailbox).then(f => {
      setFolders(f);
      setSelectedFolderId('inbox');
      setPage(0);
      setSelectedMessage(null);
      setFullMessage(null);
    }).catch(err => toast.error('Failed to load folders: ' + err.message));
  }, [selectedMailbox]);

  // Load messages when folder/page changes
  const loadMessages = useCallback(async () => {
    if (!selectedMailbox || !selectedFolderId) return;
    setLoading(true);
    try {
      const result = await mailApi.getMessages(selectedMailbox, selectedFolderId, {
        top: PAGE_SIZE,
        skip: page * PAGE_SIZE,
      });
      setMessages(result.messages);
      setTotalCount(result.totalCount ?? result.messages.length);
    } catch (err) {
      if (!emptying) toast.error('Failed to load messages: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedMailbox, selectedFolderId, page, emptying]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // Handle email search from topbar
  useEffect(() => {
    if (!mailSearchQuery || !selectedMailbox) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const result = await mailApi.searchMessages(selectedMailbox, mailSearchQuery, { top: PAGE_SIZE });
        setSearchResults(result.messages);
      } catch (err) {
        toast.error('Search failed: ' + err.message);
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [mailSearchQuery, selectedMailbox]);

  // Load full message when selected
  useEffect(() => {
    if (!selectedMessage || !selectedMailbox) return;
    setLoadingMessage(true);
    mailApi.getMessage(selectedMailbox, selectedMessage.id)
      .then(msg => {
        setFullMessage(msg);
        if (!selectedMessage.isRead) {
          mailApi.markAsRead(selectedMailbox, selectedMessage.id).then(() => {
            setMessages(prev => prev.map(m => m.id === selectedMessage.id ? { ...m, isRead: true } : m));
          });
        }
      })
      .catch(err => toast.error('Failed to load message: ' + err.message))
      .finally(() => setLoadingMessage(false));
  }, [selectedMessage?.id, selectedMailbox]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadMessages();
    setRefreshing(false);
  };

  const handleDelete = async (messageId, e) => {
    if (e) e.stopPropagation();
    try {
      await mailApi.deleteMessage(selectedMailbox, messageId);
      setMessages(prev => prev.filter(m => m.id !== messageId));
      if (selectedMessage?.id === messageId) {
        setSelectedMessage(null);
        setFullMessage(null);
      }
      toast.success('Message deleted');
    } catch (err) {
      toast.error('Failed to delete: ' + err.message);
    }
  };

  const handleToggleFlag = async (msg, e) => {
    e.stopPropagation();
    const newStatus = msg.flag?.flagStatus === 'flagged' ? 'notFlagged' : 'flagged';
    try {
      await mailApi.flagMessage(selectedMailbox, msg.id, newStatus);
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, flag: { flagStatus: newStatus } } : m));
    } catch (err) {
      toast.error('Failed to update flag: ' + err.message);
    }
  };

  const handleToggleRead = async (msg, e) => {
    e.stopPropagation();
    const newRead = !msg.isRead;
    try {
      await mailApi.markAsRead(selectedMailbox, msg.id, newRead);
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isRead: newRead } : m));
    } catch (err) {
      toast.error('Failed to update: ' + err.message);
    }
  };

  const handleCompose = (mode) => {
    setComposeMode(mode);
    setShowCompose(true);
  };

  const handleSendComplete = () => {
    setShowCompose(false);
    setComposeMode(null);
    toast.success('Message sent');
    loadMessages();
  };

  const handleBackToList = () => {
    setSelectedMessage(null);
    setFullMessage(null);
  };

  const toggleGroup = (label) => {
    setCollapsedGroups(prev => ({ ...prev, [label]: !prev[label] }));
  };

  const currentFolder = folders.find(f => f.id === selectedFolderId || (selectedFolderId === 'inbox' && f.displayName === 'Inbox'));
  const isDeletedItems = currentFolder?.displayName === 'Deleted Items';

  const handleEmptyFolder = async () => {
    setShowEmptyConfirm(false);
    setEmptying(true);
    try {
      const result = await mailApi.emptyFolder(selectedMailbox, selectedFolderId);
      toast.success(`Deleted ${result.deleted} message(s)`);
      setMessages([]);
      setTotalCount(0);
      setSelectedMessage(null);
      setFullMessage(null);
    } catch (err) {
      toast.error('Failed to empty folder: ' + err.message);
    } finally {
      setEmptying(false);
    }
  };

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const displayMessages = searchResults !== null ? searchResults : messages;
  const groupedMessages = groupMessagesByDate(displayMessages);

  // ─── Message row ────────────────────────────────────────────────────────────

  const renderMessageRow = (msg) => (
    <tr
      key={msg.id}
      onClick={() => setSelectedMessage(msg)}
      className={`group cursor-pointer border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${
        !msg.isRead ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''
      }`}
    >
      {/* Actions: read status, flag, delete */}
      <td className="pl-3 pr-1 py-2.5 w-[90px]">
        <div className="flex items-center gap-0.5">
          <button
            onClick={(e) => handleToggleRead(msg, e)}
            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-blue-500 transition-colors"
            title={msg.isRead ? 'Mark as unread' : 'Mark as read'}
          >
            {msg.isRead
              ? <MailOpen className="w-3.5 h-3.5" />
              : <Circle className="w-3 h-3 fill-blue-500 text-blue-500" />
            }
          </button>
          <button
            onClick={(e) => handleToggleFlag(msg, e)}
            className={`p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors ${
              msg.flag?.flagStatus === 'flagged' ? 'text-yellow-500' : 'text-gray-300 dark:text-gray-600 hover:text-yellow-500'
            }`}
            title={msg.flag?.flagStatus === 'flagged' ? 'Remove flag' : 'Flag message'}
          >
            <Star className={`w-3.5 h-3.5 ${msg.flag?.flagStatus === 'flagged' ? 'fill-yellow-500' : ''}`} />
          </button>
          <button
            onClick={(e) => handleDelete(msg.id, e)}
            className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-300 hover:text-red-500 transition-all"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
      {/* Sender */}
      <td className="px-2 py-2.5 w-[180px]">
        <span className={`text-sm truncate block ${!msg.isRead ? 'font-semibold text-gray-900 dark:text-white' : 'text-gray-700 dark:text-gray-300'}`}>
          {senderName(msg.from)}
        </span>
      </td>
      {/* Subject + preview */}
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`text-sm truncate ${!msg.isRead ? 'font-medium text-gray-800 dark:text-gray-200' : 'text-gray-600 dark:text-gray-400'}`}>
            {msg.subject || '(No Subject)'}
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 truncate hidden lg:inline">
            — {msg.bodyPreview}
          </span>
        </div>
      </td>
      {/* Attachment */}
      <td className="px-1 py-2.5 w-7 text-center">
        {msg.hasAttachments && <Paperclip className="w-3.5 h-3.5 text-gray-400 inline" />}
      </td>
      {/* Date/time */}
      <td className="pr-3 pl-1 py-2.5 w-[100px] text-right">
        <span className="text-xs text-gray-400 whitespace-nowrap">{formatDateShort(msg.receivedDateTime)}</span>
      </td>
    </tr>
  );

  // ─── Message list with grouped headers ──────────────────────────────────────

  const renderMessageList = () => (
    <div className="flex-1 flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          {searchResults !== null ? (
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {searchResults.length} result{searchResults.length !== 1 ? 's' : ''} for &ldquo;{mailSearchQuery}&rdquo;
            </span>
          ) : (
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {currentFolder?.displayName || 'Inbox'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {isDeletedItems && displayMessages.length > 0 && (
            <button
              onClick={() => setShowEmptyConfirm(true)}
              disabled={emptying}
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 hover:text-red-600 disabled:opacity-50 transition-colors"
              title="Empty Deleted Items"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {emptying ? 'Emptying...' : 'Empty folder'}
            </button>
          )}
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Messages table with date groups */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <RefreshCw className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : displayMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-400">
            <Mail className="w-8 h-8 mb-2" />
            <p className="text-sm">{searchResults !== null ? 'No results found' : 'No messages'}</p>
          </div>
        ) : (
          <table className="w-full">
            <tbody>
              {groupedMessages.map(group => (
                <GroupSection
                  key={group.label}
                  label={group.label}
                  messages={group.messages}
                  collapsed={!!collapsedGroups[group.label]}
                  onToggle={() => toggleGroup(group.label)}
                  renderRow={renderMessageRow}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination — only for folder view */}
      {searchResults === null && totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-2 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500">
          <span>{page * PAGE_SIZE + 1}-{Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}</span>
          <div className="flex gap-1">
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages - 1} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderEmailView = () => (
    <div className="flex-1 flex flex-col">
      <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-200 dark:border-gray-700">
        <button onClick={handleBackToList} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Back">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
        <button onClick={() => handleCompose('reply')} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Reply">
          <Reply className="w-4 h-4" /> Reply
        </button>
        <button onClick={() => handleCompose('replyAll')} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Reply All">
          <ReplyAll className="w-4 h-4" /> Reply All
        </button>
        <button onClick={() => handleCompose('forward')} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Forward">
          <Forward className="w-4 h-4" /> Forward
        </button>
        <div className="flex-1" />
        <button onClick={() => handleDelete(fullMessage.id)} className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-gray-400 hover:text-red-500" title="Delete">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <EmailViewer message={fullMessage} mailbox={selectedMailbox} loading={loadingMessage} />
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] bg-white dark:bg-gray-900">
      {/* Folder sidebar */}
      <MailboxSidebar
        mailboxes={mailboxes}
        selectedMailbox={selectedMailbox}
        onSelectMailbox={setSelectedMailbox}
        folders={folders}
        selectedFolderId={selectedFolderId}
        onSelectFolder={(id) => {
          setSelectedFolderId(id);
          setPage(0);
          setSelectedMessage(null);
          setFullMessage(null);
          setShowCompose(false);
          setComposeMode(null);
          setMailSearchQuery('');
          setCollapsedGroups({});
        }}
        onCompose={() => handleCompose('new')}
      />

      {/* Main body — message list, email viewer, or compose */}
      <div className="flex-1 flex flex-col min-w-0">
        {showCompose ? (
          <ComposeEditor
            mailbox={selectedMailbox}
            mode={composeMode}
            originalMessage={composeMode !== 'new' ? fullMessage : null}
            onClose={() => { setShowCompose(false); setComposeMode(null); }}
            onSent={handleSendComplete}
          />
        ) : fullMessage ? (
          renderEmailView()
        ) : (
          renderMessageList()
        )}
      </div>

      <ConfirmDialog
        isOpen={showEmptyConfirm}
        onClose={() => setShowEmptyConfirm(false)}
        onConfirm={handleEmptyFolder}
        title="Empty Deleted Items"
        message="Permanently delete all messages in Deleted Items? This cannot be undone."
        confirmLabel="Empty folder"
        variant="danger"
        loading={emptying}
      />
    </div>
  );
}

// ─── Group section component ──────────────────────────────────────────────────

function GroupSection({ label, messages, collapsed, onToggle, renderRow }) {
  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700 select-none"
      >
        <td colSpan={5} className="px-3 py-1.5">
          <div className="flex items-center gap-2">
            {collapsed
              ? <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
              : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            }
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              {label}
            </span>
            <span className="text-xs text-gray-400 dark:text-gray-500">
              ({messages.length})
            </span>
          </div>
        </td>
      </tr>
      {!collapsed && messages.map(msg => renderRow(msg))}
    </>
  );
}
