import { apiClient } from './client';

export const callsApi = {
  list: (params) => apiClient.get('/calls', { params }).then((r) => r.data),
  linkTicket: (id, ticketId) =>
    apiClient.patch(`/calls/${id}/ticket`, { ticket_id: ticketId }).then((r) => r.data),
  getHistory: (params) => apiClient.get('/calls/history', { params }).then((r) => r.data),
  getLiveStatus: () => apiClient.get('/calls/live-status').then((r) => r.data),
  test3cxApi: () => apiClient.post('/calls/test-3cx-api').then((r) => r.data),
};
