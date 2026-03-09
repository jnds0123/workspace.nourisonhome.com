/**
 * Outlook Mail Service — Microsoft Graph API wrapper for mailbox operations.
 *
 * Uses the existing OAuth2 client-credentials token (same as emailIngestion).
 * Required Azure AD permissions: Mail.Read, Mail.ReadWrite, Mail.Send (Application).
 */
const { getOAuth2Token } = require('../../utils/oauth2Token');
const { query } = require('../../config/database');

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function graphFetch(url, options = {}) {
  const token = await getOAuth2Token();
  const res = await fetch(url.startsWith('http') ? url : `${GRAPH_BASE}${url}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  if (!text) return null;
  const data = JSON.parse(text);
  if (!res.ok) {
    const msg = data.error?.message || `Graph API error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

function userPath(mailbox) {
  return `/users/${encodeURIComponent(mailbox)}`;
}

// ─── Mailbox channels ─────────────────────────────────────────────────────────

async function getMailboxes() {
  const result = await query(
    `SELECT id, email, name, imap_username, status
     FROM email_channels WHERE status = 'active' ORDER BY name`
  );
  return result.rows.map(r => ({
    id: r.id,
    email: r.imap_username || r.email,
    displayName: r.name || r.email,
  }));
}

// ─── Folders ──────────────────────────────────────────────────────────────────

async function listFolders(mailbox) {
  const data = await graphFetch(
    `${userPath(mailbox)}/mailFolders?$top=100&$select=id,displayName,parentFolderId,childFolderCount,totalItemCount,unreadItemCount`
  );
  return data.value || [];
}

// ─── Messages ─────────────────────────────────────────────────────────────────

async function listMessages(mailbox, folderId = 'inbox', { top = 25, skip = 0, search = '', filter = '' } = {}) {
  const select = 'id,subject,from,toRecipients,ccRecipients,receivedDateTime,isRead,hasAttachments,bodyPreview,importance,flag,conversationId';
  const orderby = 'receivedDateTime desc';
  let url = `${userPath(mailbox)}/mailFolders/${encodeURIComponent(folderId)}/messages?$select=${select}&$orderby=${orderby}&$top=${top}&$skip=${skip}&$count=true`;

  if (search) {
    url += `&$search="${encodeURIComponent(search)}"`;
  }
  if (filter) {
    url += `&$filter=${encodeURIComponent(filter)}`;
  }

  const data = await graphFetch(url);
  return {
    messages: data.value || [],
    totalCount: data['@odata.count'] ?? null,
    nextLink: data['@odata.nextLink'] ?? null,
  };
}

async function getMessage(mailbox, messageId) {
  const select = 'id,subject,from,toRecipients,ccRecipients,bccRecipients,replyTo,receivedDateTime,sentDateTime,isRead,hasAttachments,body,bodyPreview,importance,flag,conversationId,internetMessageId';
  const data = await graphFetch(
    `${userPath(mailbox)}/messages/${messageId}?$select=${select}`
  );
  return data;
}

async function getAttachments(mailbox, messageId) {
  const data = await graphFetch(
    `${userPath(mailbox)}/messages/${messageId}/attachments`
  );
  return (data.value || []).map(att => ({
    id: att.id,
    name: att.name,
    contentType: att.contentType,
    size: att.size,
    isInline: att.isInline,
    contentId: att.contentId,
  }));
}

async function getAttachmentContent(mailbox, messageId, attachmentId) {
  const data = await graphFetch(
    `${userPath(mailbox)}/messages/${messageId}/attachments/${attachmentId}`
  );
  return {
    name: data.name,
    contentType: data.contentType,
    contentBytes: data.contentBytes,
  };
}

// ─── Actions ──────────────────────────────────────────────────────────────────

async function markAsRead(mailbox, messageId, isRead = true) {
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}`, {
    method: 'PATCH',
    body: JSON.stringify({ isRead }),
  });
}

async function moveMessage(mailbox, messageId, destinationFolderId) {
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}/move`, {
    method: 'POST',
    body: JSON.stringify({ destinationId: destinationFolderId }),
  });
}

async function deleteMessage(mailbox, messageId) {
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}`, {
    method: 'DELETE',
  });
}

async function flagMessage(mailbox, messageId, flagStatus = 'flagged') {
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}`, {
    method: 'PATCH',
    body: JSON.stringify({ flag: { flagStatus } }),
  });
}

async function emptyFolder(mailbox, folderId) {
  // Delete messages sequentially in small batches to avoid MailboxConcurrency limits
  let deleted = 0;
  let hasMore = true;
  while (hasMore) {
    const data = await graphFetch(
      `${userPath(mailbox)}/mailFolders/${encodeURIComponent(folderId)}/messages?$select=id&$top=25`
    );
    const msgs = data.value || [];
    if (msgs.length === 0) { hasMore = false; break; }
    // Process one at a time to stay well under concurrency limits
    for (const m of msgs) {
      await graphFetch(`${userPath(mailbox)}/messages/${m.id}`, { method: 'DELETE' });
    }
    deleted += msgs.length;
    // Brief pause between batches to let Graph API settle
    await new Promise(r => setTimeout(r, 500));
  }
  return { deleted };
}

// ─── Send / Reply / Forward ──────────────────────────────────────────────────

async function sendMail(mailbox, { to, cc, bcc, subject, body, contentType = 'HTML', attachments = [] }) {
  const message = {
    subject,
    body: { contentType, content: body },
    toRecipients: to.map(e => ({ emailAddress: { address: e } })),
  };
  if (cc?.length) message.ccRecipients = cc.map(e => ({ emailAddress: { address: e } }));
  if (bcc?.length) message.bccRecipients = bcc.map(e => ({ emailAddress: { address: e } }));
  if (attachments.length) {
    message.attachments = attachments.map(a => ({
      '@odata.type': '#microsoft.graph.fileAttachment',
      name: a.name,
      contentType: a.contentType,
      contentBytes: a.contentBytes,
    }));
  }

  return graphFetch(`${userPath(mailbox)}/sendMail`, {
    method: 'POST',
    body: JSON.stringify({ message, saveToSentItems: true }),
  });
}

async function replyToMessage(mailbox, messageId, { body, replyAll = false }) {
  const endpoint = replyAll ? 'replyAll' : 'reply';
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}/${endpoint}`, {
    method: 'POST',
    body: JSON.stringify({
      comment: body,
    }),
  });
}

async function forwardMessage(mailbox, messageId, { to, body }) {
  return graphFetch(`${userPath(mailbox)}/messages/${messageId}/forward`, {
    method: 'POST',
    body: JSON.stringify({
      comment: body || '',
      toRecipients: to.map(e => ({ emailAddress: { address: e } })),
    }),
  });
}

// ─── Search ───────────────────────────────────────────────────────────────────

async function searchMessages(mailbox, searchQuery, { top = 25 } = {}) {
  const select = 'id,subject,from,toRecipients,receivedDateTime,isRead,hasAttachments,bodyPreview,flag';
  const url = `${userPath(mailbox)}/messages?$search="${encodeURIComponent(searchQuery)}"&$select=${select}&$top=${top}&$count=true`;
  const data = await graphFetch(url);
  return {
    messages: data.value || [],
    totalCount: data['@odata.count'] ?? null,
  };
}

module.exports = {
  getMailboxes,
  listFolders,
  listMessages,
  getMessage,
  getAttachments,
  getAttachmentContent,
  markAsRead,
  moveMessage,
  deleteMessage,
  emptyFolder,
  flagMessage,
  sendMail,
  replyToMessage,
  forwardMessage,
  searchMessages,
};
