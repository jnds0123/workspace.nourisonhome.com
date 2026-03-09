import { apiClient } from './client';

export const projectsApi = {
  list: (params) => apiClient.get('/projects', { params }).then(r => r.data),
  create: (data) => apiClient.post('/projects', data).then(r => r.data),
  get: (id) => apiClient.get(`/projects/${id}`).then(r => r.data),
  update: (id, data) => apiClient.patch(`/projects/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/projects/${id}`).then(r => r.data),

  // Members
  listMembers: (id) => apiClient.get(`/projects/${id}/members`).then(r => r.data),
  addMember: (id, data) => apiClient.post(`/projects/${id}/members`, data).then(r => r.data),
  updateMember: (id, agentId, data) => apiClient.patch(`/projects/${id}/members/${agentId}`, data).then(r => r.data),
  removeMember: (id, agentId) => apiClient.delete(`/projects/${id}/members/${agentId}`).then(r => r.data),

  // Sections
  listSections: (id) => apiClient.get(`/projects/${id}/sections`).then(r => r.data),
  createSection: (id, data) => apiClient.post(`/projects/${id}/sections`, data).then(r => r.data),
  updateSection: (id, sid, data) => apiClient.patch(`/projects/${id}/sections/${sid}`, data).then(r => r.data),
  deleteSection: (id, sid) => apiClient.delete(`/projects/${id}/sections/${sid}`).then(r => r.data),

  // Tasks
  listTasks: (id, params) => apiClient.get(`/projects/${id}/tasks`, { params }).then(r => r.data),
  createTask: (id, data) => apiClient.post(`/projects/${id}/tasks`, data).then(r => r.data),
  getTask: (id, tid) => apiClient.get(`/projects/${id}/tasks/${tid}`).then(r => r.data),
  updateTask: (id, tid, data) => apiClient.patch(`/projects/${id}/tasks/${tid}`, data).then(r => r.data),
  deleteTask: (id, tid) => apiClient.delete(`/projects/${id}/tasks/${tid}`).then(r => r.data),
  moveTask: (id, tid, data) => apiClient.post(`/projects/${id}/tasks/${tid}/move`, data).then(r => r.data),

  // Comments
  listComments: (id, tid) => apiClient.get(`/projects/${id}/tasks/${tid}/comments`).then(r => r.data),
  createComment: (id, tid, data) => apiClient.post(`/projects/${id}/tasks/${tid}/comments`, data).then(r => r.data),
  deleteComment: (id, tid, cid) => apiClient.delete(`/projects/${id}/tasks/${tid}/comments/${cid}`).then(r => r.data),

  // Activity
  listActivity: (id, params) => apiClient.get(`/projects/${id}/activity`, { params }).then(r => r.data),
};
