import { apiClient } from './client';

export const ticketsApi = {
  list: (params) => apiClient.get('/tickets', { params }).then(r => r.data),
  get: (id) => apiClient.get(`/tickets/${id}`).then(r => r.data),
  create: (data) => apiClient.post('/tickets', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/tickets/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/tickets/${id}`).then(r => r.data),

  getMessages: (id) => apiClient.get(`/tickets/${id}/messages`).then(r => r.data),
  createMessage: (id, data) =>
    apiClient.post(`/tickets/${id}/messages`, data).then(r => r.data),
  getAudit: (id) => apiClient.get(`/tickets/${id}/audit`).then(r => r.data),

  // Lookup data (accessible to all authenticated agents)
  getStatuses: () => apiClient.get('/tickets/lookups/statuses').then(r => r.data),
  getUrgencyLevels: () => apiClient.get('/tickets/lookups/urgency').then(r => r.data),
  getLabels: () => apiClient.get('/tickets/lookups/labels').then(r => r.data),
  getDepartments: () => apiClient.get('/tickets/lookups/departments').then(r => r.data),

  // Bridge: convert & transfer
  convertToTask: (id, data) => apiClient.post(`/tickets/${id}/convert-to-task`, data).then(r => r.data),
  transfer: (id, data) => apiClient.post(`/tickets/${id}/transfer`, data).then(r => r.data),
};
