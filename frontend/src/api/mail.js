import { apiClient } from './client';

export const mailApi = {
  // Mailboxes
  getMailboxes: () => apiClient.get('/mail/mailboxes').then(r => r.data),

  // Folders
  getFolders: (mailbox) => apiClient.get(`/mail/${encodeURIComponent(mailbox)}/folders`).then(r => r.data),

  // Messages
  getMessages: (mailbox, folderId, params = {}) =>
    apiClient.get(`/mail/${encodeURIComponent(mailbox)}/folders/${encodeURIComponent(folderId)}/messages`, { params }).then(r => r.data),

  getMessage: (mailbox, messageId) =>
    apiClient.get(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}`).then(r => r.data),

  getAttachments: (mailbox, messageId) =>
    apiClient.get(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/attachments`).then(r => r.data),

  downloadAttachment: (mailbox, messageId, attachmentId) =>
    apiClient.get(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/attachments/${attachmentId}`, { responseType: 'blob' }).then(r => r.data),

  // Actions
  markAsRead: (mailbox, messageId, isRead = true) =>
    apiClient.patch(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/read`, { isRead }).then(r => r.data),

  moveMessage: (mailbox, messageId, destinationFolderId) =>
    apiClient.post(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/move`, { destinationFolderId }).then(r => r.data),

  deleteMessage: (mailbox, messageId) =>
    apiClient.delete(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}`).then(r => r.data),

  emptyFolder: (mailbox, folderId) =>
    apiClient.delete(`/mail/${encodeURIComponent(mailbox)}/folders/${encodeURIComponent(folderId)}/empty`).then(r => r.data),

  flagMessage: (mailbox, messageId, flagStatus) =>
    apiClient.patch(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/flag`, { flagStatus }).then(r => r.data),

  // Send / Reply / Forward
  sendMail: (mailbox, data) =>
    apiClient.post(`/mail/${encodeURIComponent(mailbox)}/send`, data).then(r => r.data),

  replyToMessage: (mailbox, messageId, data) =>
    apiClient.post(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/reply`, data).then(r => r.data),

  forwardMessage: (mailbox, messageId, data) =>
    apiClient.post(`/mail/${encodeURIComponent(mailbox)}/messages/${messageId}/forward`, data).then(r => r.data),

  // Search
  searchMessages: (mailbox, q, params = {}) =>
    apiClient.get(`/mail/${encodeURIComponent(mailbox)}/search`, { params: { q, ...params } }).then(r => r.data),
};
