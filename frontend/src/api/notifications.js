import { apiClient } from './client';

export const notificationsApi = {
  list: () => apiClient.get('/notifications').then(r => r.data),
  unreadCount: () => apiClient.get('/notifications/unread-count').then(r => r.data),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`).then(r => r.data),
  markAllRead: () => apiClient.post('/notifications/mark-all-read').then(r => r.data),
};
