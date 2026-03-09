const express = require('express');
const router = express.Router();
const ctrl = require('./outlook.controller');
const { authenticate } = require('../../middleware/authenticate');

router.use(authenticate);

// Mailboxes (shared channels)
router.get('/mailboxes', ctrl.getMailboxes);

// Folders
router.get('/:mailbox/folders', ctrl.getFolders);

// Messages in folder
router.get('/:mailbox/folders/:folderId/messages', ctrl.getMessages);

// Single message
router.get('/:mailbox/messages/:messageId', ctrl.getMessage);

// Attachments
router.get('/:mailbox/messages/:messageId/attachments', ctrl.getAttachments);
router.get('/:mailbox/messages/:messageId/attachments/:attachmentId', ctrl.getAttachmentContent);

// Actions
router.patch('/:mailbox/messages/:messageId/read', ctrl.markAsRead);
router.post('/:mailbox/messages/:messageId/move', ctrl.moveMessage);
router.delete('/:mailbox/messages/:messageId', ctrl.deleteMessage);
router.delete('/:mailbox/folders/:folderId/empty', ctrl.emptyFolder);
router.patch('/:mailbox/messages/:messageId/flag', ctrl.flagMessage);

// Send / Reply / Forward
router.post('/:mailbox/send', ctrl.sendMail);
router.post('/:mailbox/messages/:messageId/reply', ctrl.replyToMessage);
router.post('/:mailbox/messages/:messageId/forward', ctrl.forwardMessage);

// Search
router.get('/:mailbox/search', ctrl.searchMessages);

module.exports = router;
