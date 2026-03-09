const outlook = require('./outlook.service');

function handleError(res, err) {
  const status = err.status || 500;
  const message = status === 403
    ? 'Insufficient permissions. Add Mail.ReadWrite and Mail.Send in Azure AD.'
    : err.message || 'Internal server error';
  res.status(status).json({ error: message });
}

// GET /api/mail/mailboxes
async function getMailboxes(req, res, next) {
  try {
    const mailboxes = await outlook.getMailboxes();
    res.json(mailboxes);
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/folders
async function getFolders(req, res, next) {
  try {
    const folders = await outlook.listFolders(req.params.mailbox);
    res.json(folders);
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/folders/:folderId/messages
async function getMessages(req, res, next) {
  try {
    const { top, skip, search, filter } = req.query;
    const result = await outlook.listMessages(req.params.mailbox, req.params.folderId, {
      top: top ? parseInt(top) : 25,
      skip: skip ? parseInt(skip) : 0,
      search: search || '',
      filter: filter || '',
    });
    res.json(result);
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/messages/:messageId
async function getMessage(req, res, next) {
  try {
    const message = await outlook.getMessage(req.params.mailbox, req.params.messageId);
    res.json(message);
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/messages/:messageId/attachments
async function getAttachments(req, res, next) {
  try {
    const attachments = await outlook.getAttachments(req.params.mailbox, req.params.messageId);
    res.json(attachments);
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/messages/:messageId/attachments/:attachmentId
async function getAttachmentContent(req, res, next) {
  try {
    const att = await outlook.getAttachmentContent(req.params.mailbox, req.params.messageId, req.params.attachmentId);
    const buffer = Buffer.from(att.contentBytes, 'base64');
    res.set('Content-Type', att.contentType || 'application/octet-stream');
    res.set('Content-Disposition', `attachment; filename="${att.name}"`);
    res.send(buffer);
  } catch (err) { handleError(res, err); }
}

// PATCH /api/mail/:mailbox/messages/:messageId/read
async function markAsRead(req, res, next) {
  try {
    const { isRead } = req.body;
    await outlook.markAsRead(req.params.mailbox, req.params.messageId, isRead !== false);
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// POST /api/mail/:mailbox/messages/:messageId/move
async function moveMessage(req, res, next) {
  try {
    const { destinationFolderId } = req.body;
    const result = await outlook.moveMessage(req.params.mailbox, req.params.messageId, destinationFolderId);
    res.json(result);
  } catch (err) { handleError(res, err); }
}

// DELETE /api/mail/:mailbox/messages/:messageId
async function deleteMessage(req, res, next) {
  try {
    await outlook.deleteMessage(req.params.mailbox, req.params.messageId);
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// DELETE /api/mail/:mailbox/folders/:folderId/empty
async function emptyFolder(req, res, next) {
  try {
    const result = await outlook.emptyFolder(req.params.mailbox, req.params.folderId);
    res.json(result);
  } catch (err) { handleError(res, err); }
}

// PATCH /api/mail/:mailbox/messages/:messageId/flag
async function flagMessage(req, res, next) {
  try {
    const { flagStatus } = req.body;
    await outlook.flagMessage(req.params.mailbox, req.params.messageId, flagStatus || 'flagged');
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// POST /api/mail/:mailbox/send
async function sendMail(req, res, next) {
  try {
    const { to, cc, bcc, subject, body, contentType, attachments } = req.body;
    await outlook.sendMail(req.params.mailbox, { to, cc, bcc, subject, body, contentType, attachments });
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// POST /api/mail/:mailbox/messages/:messageId/reply
async function replyToMessage(req, res, next) {
  try {
    const { body, replyAll } = req.body;
    await outlook.replyToMessage(req.params.mailbox, req.params.messageId, { body, replyAll });
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// POST /api/mail/:mailbox/messages/:messageId/forward
async function forwardMessage(req, res, next) {
  try {
    const { to, body } = req.body;
    await outlook.forwardMessage(req.params.mailbox, req.params.messageId, { to, body });
    res.json({ ok: true });
  } catch (err) { handleError(res, err); }
}

// GET /api/mail/:mailbox/search
async function searchMessages(req, res, next) {
  try {
    const { q, top, skip } = req.query;
    const result = await outlook.searchMessages(req.params.mailbox, q || '', {
      top: top ? parseInt(top) : 25,
      skip: skip ? parseInt(skip) : 0,
    });
    res.json(result);
  } catch (err) { handleError(res, err); }
}

module.exports = {
  getMailboxes,
  getFolders,
  getMessages,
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
