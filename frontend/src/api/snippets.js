import { apiClient } from './client';

export const snippetsApi = {
  list: (params) => apiClient.get('/snippets', { params }).then(r => r.data),
  create: (data) => apiClient.post('/snippets', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/snippets/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/snippets/${id}`).then(r => r.data),
};
