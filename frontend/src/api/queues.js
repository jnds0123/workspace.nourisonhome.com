import { apiClient } from './client';

export const queuesApi = {
  list: () => apiClient.get('/queues').then(r => r.data),
  getTickets: (id, params) => apiClient.get(`/queues/${id}/tickets`, { params }).then(r => r.data),
  create: (data) => apiClient.post('/queues', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/queues/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/queues/${id}`).then(r => r.data),
};
