import { apiClient } from './client';

export const slasApi = {
  list: () => apiClient.get('/slas').then(r => r.data),
  getTicketSla: (ticketId) => apiClient.get(`/slas/ticket/${ticketId}`).then(r => r.data),
  create: (data) => apiClient.post('/slas', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/slas/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/slas/${id}`).then(r => r.data),
};
