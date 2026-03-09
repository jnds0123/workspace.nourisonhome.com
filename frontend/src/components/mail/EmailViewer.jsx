import { useState, useEffect, useRef } from 'react';
import { Paperclip, Download, RefreshCw, ExternalLink } from 'lucide-react';
import { mailApi } from '../../api/mail';
import toast from 'react-hot-toast';

function formatFullDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleString([], {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function emailAddress(recipient) {
  if (!recipient?.emailAddress) return '';
  const { name, address } = recipient.emailAddress;
  if (name && name !== address) return `${name} <${address}>`;
  return address;
}

export function EmailViewer({ message, mailbox, loading }) {
  const [attachments, setAttachments] = useState([]);
  const [loadingAtts, setLoadingAtts] = useState(false);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  const iframeRef = useRef(null);

  // Watch for theme changes
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!message?.hasAttachments || !mailbox) { setAttachments([]); return; }
    setLoadingAtts(true);
    mailApi.getAttachments(mailbox, message.id)
      .then(setAttachments)
      .catch(() => {})
      .finally(() => setLoadingAtts(false));
  }, [message?.id, mailbox]);

  // Render HTML body safely in sandboxed iframe
  useEffect(() => {
    if (!iframeRef.current || !message?.body?.content) return;
    const doc = iframeRef.current.contentDocument;
    if (!doc) return;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 14px;
            line-height: 1.6;
            color: ${isDark ? '#e5e7eb' : '#333'};
            background: ${isDark ? '#111827' : '#fff'};
            margin: 0;
            padding: 16px;
            word-wrap: break-word;
            overflow-wrap: break-word;
          }
          img { max-width: 100%; height: auto; }
          a { color: ${isDark ? '#60a5fa' : '#2563eb'}; }
          table { max-width: 100%; }
          pre, code { white-space: pre-wrap; word-wrap: break-word; }
          blockquote { border-left: 3px solid ${isDark ? '#4b5563' : '#d1d5db'}; margin: 8px 0; padding-left: 12px; color: ${isDark ? '#9ca3af' : '#6b7280'}; }
        </style>
      </head>
      <body>${message.body.content}</body>
      </html>
    `;
    doc.open();
    doc.write(html);
    doc.close();

    // Auto-resize iframe to content
    const resizeObserver = new ResizeObserver(() => {
      if (iframeRef.current && doc.body) {
        iframeRef.current.style.height = doc.body.scrollHeight + 'px';
      }
    });
    if (doc.body) resizeObserver.observe(doc.body);
    return () => resizeObserver.disconnect();
  }, [message?.body?.content, isDark]);

  const handleDownload = async (att) => {
    try {
      const blob = await mailApi.downloadAttachment(mailbox, message.id, att.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Failed to download attachment');
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <RefreshCw className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!message) return null;

  const toList = (message.toRecipients || []).map(emailAddress).join(', ');
  const ccList = (message.ccRecipients || []).map(emailAddress).join(', ');

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700/50">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
          {message.subject || '(No Subject)'}
        </h2>
        <div className="space-y-1 text-sm">
          <div className="flex gap-2">
            <span className="text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">From</span>
            <span className="text-gray-900 dark:text-gray-100 font-medium">{emailAddress(message.from)}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">To</span>
            <span className="text-gray-700 dark:text-gray-300">{toList}</span>
          </div>
          {ccList && (
            <div className="flex gap-2">
              <span className="text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">CC</span>
              <span className="text-gray-700 dark:text-gray-300">{ccList}</span>
            </div>
          )}
          <div className="flex gap-2">
            <span className="text-gray-500 dark:text-gray-400 w-12 flex-shrink-0">Date</span>
            <span className="text-gray-600 dark:text-gray-400">{formatFullDate(message.receivedDateTime || message.sentDateTime)}</span>
          </div>
        </div>
      </div>

      {/* Attachments */}
      {attachments.filter(a => !a.isInline).length > 0 && (
        <div className="px-6 py-3 border-b border-gray-100 dark:border-gray-700/50">
          <div className="flex items-center gap-2 mb-2">
            <Paperclip className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
              {attachments.filter(a => !a.isInline).length} Attachment(s)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {attachments.filter(a => !a.isInline).map(att => (
              <button
                key={att.id}
                onClick={() => handleDownload(att)}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-gray-500" />
                <span className="text-sm text-gray-700 dark:text-gray-200 truncate max-w-[200px]">{att.name}</span>
                {att.size && <span className="text-xs text-gray-400">({(att.size / 1024).toFixed(0)}KB)</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="px-6 py-4">
        {message.body?.contentType === 'text' ? (
          <pre className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300 font-sans">
            {message.body.content}
          </pre>
        ) : (
          <iframe
            ref={iframeRef}
            title="Email content"
            sandbox="allow-same-origin"
            className="w-full border-0 min-h-[200px]"
            style={{ height: '300px' }}
          />
        )}
      </div>
    </div>
  );
}
