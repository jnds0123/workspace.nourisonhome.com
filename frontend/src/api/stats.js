import { apiClient } from './client';

export const statsApi = {
  dashboard: () => apiClient.get('/stats/dashboard').then(r => r.data),
  systemHealth: () => apiClient.get('/stats/system-health').then(r => r.data),
};
