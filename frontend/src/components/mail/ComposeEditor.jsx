import { useState, useRef, useEffect, Component } from 'react';
import { X, Send, Paperclip, Trash2, AlertTriangle } from 'lucide-react';
import { mailApi } from '../../api/mail';
import toast from 'react-hot-toast';

// Error boundary to catch render crashes from malformed email HTML
class ComposeErrorBoundary extends Component {
  state = { hasError: false, error: null };
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <AlertTriangle className="w-8 h-8 text-red-400" />
          <p className="text-sm text-gray-600 dark:text-gray-400">Failed to load compose editor.</p>
          <button onClick={this.props.onClose} className="px-4 py-1.5 text-sm bg-gray-200 dark:bg-gray-700 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600">
            Go Back
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function emailAddr(recipient) {
  return recipient?.emailAddress?.address || '';
}

export function ComposeEditor(props) {
  return (
    <ComposeErrorBoundary onClose={props.onClose}>
      <ComposeEditorInner {...props} />
    </ComposeErrorBoundary>
  );
}

function ComposeEditorInner({ mailbox, mode = 'new', originalMessage, onClose, onSent }) {
  // Prefill based on mode
  const getInitialTo = () => {
    if (mode === 'reply' || mode === 'replyAll') {
      return emailAddr(originalMessage?.from) ? [emailAddr(originalMessage.from)] : [];
    }
    return [];
  };
  const getInitialCc = () => {
    if (mode === 'replyAll' && originalMessage?.ccRecipients) {
      return originalMessage.ccRecipients.map(emailAddr).filter(Boolean);
    }
    return [];
  };
  const getInitialSubject = () => {
    if (!originalMessage?.subject) return '';
    if (mode === 'reply' || mode === 'replyAll') {
      return originalMessage.subject.startsWith('Re:') ? originalMessage.subject : `Re: ${originalMessage.subject}`;
    }
    if (mode === 'forward') {
      return originalMessage.subject.startsWith('Fw:') ? originalMessage.subject : `Fw: ${originalMessage.subject}`;
    }
    return '';
  };
  const getInitialBody = () => {
    if (!originalMessage?.body?.content) return '';
    if (mode === 'reply' || mode === 'replyAll' || mode === 'forward') {
      const from = emailAddr(originalMessage.from);
      const date = new Date(originalMessage.receivedDateTime).toLocaleString();
      return `<br/><br/><hr style="border:none;border-top:1px solid #ccc;margin:16px 0"/><p style="color:#666;font-size:13px">On ${date}, ${from} wrote:</p><blockquote style="border-left:3px solid #ccc;padding-left:12px;margin:8px 0;color:#555">${originalMessage.body.content}</blockquote>`;
    }
    return '';
  };

  const [to, setTo] = useState(getInitialTo().join(', '));
  const [cc, setCc] = useState(getInitialCc().join(', '));
  const [bcc, setBcc] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(getInitialCc().length > 0);
  const [subject, setSubject] = useState(getInitialSubject());
  const [body, setBody] = useState(getInitialBody());
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef(null);
  const editorRef = useRef(null);

  const parseEmails = (str) => str.split(/[,;]/).map(s => s.trim()).filter(Boolean);

  const handleAttach = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        setAttachments(prev => [...prev, {
          name: file.name,
          contentType: file.type || 'application/octet-stream',
          contentBytes: base64,
          size: file.size,
        }]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    const toList = parseEmails(to);
    if (toList.length === 0) {
      toast.error('Please add at least one recipient');
      return;
    }

    setSending(true);
    try {
      // Get HTML content from contentEditable div
      const htmlBody = editorRef.current
        ? editorRef.current.innerHTML + (body || '')
        : body;

      if (mode === 'reply' || mode === 'replyAll') {
        await mailApi.replyToMessage(mailbox, originalMessage.id, {
          body: editorRef.current?.innerHTML || '',
          replyAll: mode === 'replyAll',
        });
      } else if (mode === 'forward') {
        await mailApi.forwardMessage(mailbox, originalMessage.id, {
          to: toList,
          body: editorRef.current?.innerHTML || '',
        });
      } else {
        await mailApi.sendMail(mailbox, {
          to: toList,
          cc: parseEmails(cc),
          bcc: parseEmails(bcc),
          subject,
          body: htmlBody,
          contentType: 'HTML',
          attachments,
        });
      }
      onSent();
    } catch (err) {
      toast.error('Failed to send: ' + err.message);
    } finally {
      setSending(false);
    }
  };

  const title = {
    new: 'New Message',
    reply: 'Reply',
    replyAll: 'Reply All',
    forward: 'Forward',
  }[mode] || 'Compose';

  return (
    <div className="flex-1 flex flex-col bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSend}
            disabled={sending}
            className="flex items-center gap-2 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending...' : 'Send'}
          </button>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fields */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center px-4 py-2 border-b border-gray-100 dark:border-gray-700/50">
          <label className="text-sm font-medium text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">To</label>
          <input
            type="text"
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="recipient@example.com"
            className="flex-1 text-sm bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-gray-100 placeholder-gray-400 p-0"
          />
          {!showCcBcc && (
            <button onClick={() => setShowCcBcc(true)} className="text-xs text-blue-500 hover:text-blue-600 ml-2">
              CC/BCC
            </button>
          )}
        </div>
        {showCcBcc && (
          <>
            <div className="flex items-center px-4 py-2 border-b border-gray-100 dark:border-gray-700/50">
              <label className="text-sm font-medium text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">CC</label>
              <input
                type="text"
                value={cc}
                onChange={e => setCc(e.target.value)}
                className="flex-1 text-sm bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-gray-100 placeholder-gray-400 p-0"
              />
            </div>
            <div className="flex items-center px-4 py-2 border-b border-gray-100 dark:border-gray-700/50">
              <label className="text-sm font-medium text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">BCC</label>
              <input
                type="text"
                value={bcc}
                onChange={e => setBcc(e.target.value)}
                className="flex-1 text-sm bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-gray-100 placeholder-gray-400 p-0"
              />
            </div>
          </>
        )}
        <div className="flex items-center px-4 py-2">
          <label className="text-sm font-medium text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">Subj</label>
          <input
            type="text"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            placeholder="Subject"
            className="flex-1 text-sm bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-gray-100 placeholder-gray-400 p-0 font-medium"
          />
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-1 px-4 py-1.5 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1.5 px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
        >
          <Paperclip className="w-4 h-4" />
          Attach
        </button>
        <input ref={fileInputRef} type="file" multiple onChange={handleAttach} className="hidden" />
        <div className="h-4 w-px bg-gray-200 dark:bg-gray-700 mx-1" />
        <button onClick={() => document.execCommand('bold')} className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 font-bold" title="Bold">B</button>
        <button onClick={() => document.execCommand('italic')} className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 italic" title="Italic">I</button>
        <button onClick={() => document.execCommand('underline')} className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 underline" title="Underline">U</button>
        <button onClick={() => document.execCommand('insertUnorderedList')} className="px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Bullet List">&bull;</button>
      </div>

      {/* Attachments preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          {attachments.map((att, i) => (
            <div key={i} className="flex items-center gap-1.5 px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm">
              <Paperclip className="w-3 h-3 text-gray-400" />
              <span className="truncate max-w-[150px] text-gray-700 dark:text-gray-200">{att.name}</span>
              <button onClick={() => removeAttachment(i)} className="text-gray-400 hover:text-red-500">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Body editor + quoted content in scrollable area */}
      <div className="flex-1 overflow-y-auto bg-white dark:bg-gray-900 mx-4 mt-3 mb-3 rounded-lg border border-gray-200 dark:border-gray-700">
        <div
          ref={editorRef}
          contentEditable
          className="px-5 py-4 text-sm text-gray-900 dark:text-gray-100 focus:outline-none"
          style={{ minHeight: '150px' }}
          suppressContentEditableWarning
        />

        {/* Quoted content for reply/forward — rendered in sandboxed iframe to avoid HTML crashes */}
        {body && <QuotedContent html={body} />}
      </div>
    </div>
  );
}

// Render quoted email HTML safely in a sandboxed iframe
function QuotedContent({ html }) {
  const iframeRef = useRef(null);

  useEffect(() => {
    if (!iframeRef.current || !html) return;
    const doc = iframeRef.current.contentDocument;
    if (!doc) return;
    const isDark = document.documentElement.classList.contains('dark');
    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; line-height: 1.5; color: ${isDark ? '#d1d5db' : '#666'}; background: ${isDark ? '#111827' : '#fff'}; margin: 0; padding: 12px 20px; word-wrap: break-word; }
      img { max-width: 100%; height: auto; }
      a { color: ${isDark ? '#60a5fa' : '#2563eb'}; }
      blockquote { border-left: 3px solid ${isDark ? '#4b5563' : '#ccc'}; margin: 8px 0; padding-left: 12px; color: ${isDark ? '#9ca3af' : '#555'}; }
    </style></head><body>${html}</body></html>`;
    doc.open();
    doc.write(fullHtml);
    doc.close();
    // Auto-resize
    const resize = () => {
      if (iframeRef.current && doc.body) {
        iframeRef.current.style.height = Math.min(doc.body.scrollHeight, 400) + 'px';
      }
    };
    const observer = new ResizeObserver(resize);
    if (doc.body) observer.observe(doc.body);
    setTimeout(resize, 100);
    return () => observer.disconnect();
  }, [html]);

  return (
    <iframe
      ref={iframeRef}
      title="Quoted content"
      sandbox="allow-same-origin"
      className="w-full border-0 border-t border-gray-100 dark:border-gray-700"
      style={{ height: '200px', minHeight: '100px' }}
    />
  );
}
