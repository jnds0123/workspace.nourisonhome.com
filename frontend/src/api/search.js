import { apiClient } from './client';

export const searchApi = {
  search: (q) => apiClient.get('/search', { params: { q } }).then(r => r.data),
};
