import { apiClient } from './client';

export const escalationsApi = {
  list: () => apiClient.get('/escalations').then(r => r.data),
  create: (data) => apiClient.post('/escalations', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/escalations/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/escalations/${id}`).then(r => r.data),
  toggle: (id) => apiClient.post(`/escalations/${id}/toggle`).then(r => r.data),
};
