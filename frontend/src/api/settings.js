import { apiClient } from './client';

export const settingsApi = {
  getGroup: (grp) => apiClient.get(`/settings/${grp}`).then((r) => r.data),
  get3cxPhoneConfig: () => apiClient.get('/settings/3cx/phone-config').then((r) => r.data),
  updateGroup: (grp, data) => apiClient.put(`/settings/${grp}`, data).then((r) => r.data),
  testCustomerDb: () => apiClient.post('/settings/customer_db/test').then((r) => r.data),
  testCams: () => apiClient.post('/settings/cams/test').then((r) => r.data),
  testTeams: () => apiClient.post('/teams/test').then((r) => r.data),
  get3cxStatus: () => apiClient.get('/settings/3cx/status').then((r) => r.data),
  getCustomerDbStatus: () => apiClient.get('/settings/customer_db/status').then((r) => r.data),
  getCamsStatus: () => apiClient.get('/settings/cams/status').then((r) => r.data),
};
