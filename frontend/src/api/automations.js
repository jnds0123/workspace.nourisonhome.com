import { apiClient } from './client';

export const automationsApi = {
  list: () => apiClient.get('/automations').then(r => r.data),
  get: (id) => apiClient.get(`/automations/${id}`).then(r => r.data),
  create: (data) => apiClient.post('/automations', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/automations/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/automations/${id}`).then(r => r.data),
  toggle: (id) => apiClient.post(`/automations/${id}/toggle`).then(r => r.data),
};
