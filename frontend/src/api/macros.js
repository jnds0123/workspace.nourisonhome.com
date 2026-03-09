import { apiClient } from './client';

export const macrosApi = {
  list: () => apiClient.get('/macros').then(r => r.data),
  get: (id) => apiClient.get(`/macros/${id}`).then(r => r.data),
  create: (data) => apiClient.post('/macros', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/macros/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/macros/${id}`).then(r => r.data),
  apply: (macroId, ticketId) => apiClient.post(`/macros/${macroId}/apply/${ticketId}`).then(r => r.data),
};
