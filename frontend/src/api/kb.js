import { apiClient } from './client';

export const kbApi = {
  listCategories: () => apiClient.get('/kb/categories').then(r => r.data),
  listArticles: (params) => apiClient.get('/kb/articles', { params }).then(r => r.data),
  getArticle: (id) => apiClient.get(`/kb/articles/${id}`).then(r => r.data),

  createCategory: (data) => apiClient.post('/kb/categories', data).then(r => r.data),
  updateCategory: (id, data) => apiClient.patch(`/kb/categories/${id}`, data).then(r => r.data),
  deleteCategory: (id) => apiClient.delete(`/kb/categories/${id}`).then(r => r.data),

  createArticle: (data) => apiClient.post('/kb/articles', data).then(r => r.data),
  updateArticle: (id, data) => apiClient.patch(`/kb/articles/${id}`, data).then(r => r.data),
  deleteArticle: (id) => apiClient.delete(`/kb/articles/${id}`).then(r => r.data),
};
