import { apiClient } from './client';

export const geoipApi = {
  list: () => apiClient.get('/geoip/countries').then(r => r.data),
  toggle: (code, is_allowed) => apiClient.patch(`/geoip/countries/${code}`, { is_allowed }).then(r => r.data),
  apply: () => apiClient.post('/geoip/apply').then(r => r.data),
};
