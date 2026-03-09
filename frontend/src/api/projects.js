import { apiClient } from './client';

export const projectsApi = {
  // Projects CRUD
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
  updateSection: (projId, sid, data) => apiClient.patch(`/projects/${projId}/sections/${sid}`, data).then(r => r.data),
  deleteSection: (projId, sid) => apiClient.delete(`/projects/${projId}/sections/${sid}`).then(r => r.data),

  // Tasks
  listTasks: (id, params) => apiClient.get(`/projects/${id}/tasks`, { params }).then(r => r.data),
  createTask: (id, data) => apiClient.post(`/projects/${id}/tasks`, data).then(r => r.data),
  getTask: (projId, tid) => apiClient.get(`/projects/${projId}/tasks/${tid}`).then(r => r.data),
  updateTask: (projId, tid, data) => apiClient.patch(`/projects/${projId}/tasks/${tid}`, data).then(r => r.data),
  deleteTask: (projId, tid) => apiClient.delete(`/projects/${projId}/tasks/${tid}`).then(r => r.data),
  moveTask: (projId, tid, data) => apiClient.post(`/projects/${projId}/tasks/${tid}/move`, data).then(r => r.data),

  // Comments
  listComments: (projId, tid) => apiClient.get(`/projects/${projId}/tasks/${tid}/comments`).then(r => r.data),
  createComment: (projId, tid, body) => apiClient.post(`/projects/${projId}/tasks/${tid}/comments`, { body }).then(r => r.data),
  deleteComment: (projId, tid, cid) => apiClient.delete(`/projects/${projId}/tasks/${tid}/comments/${cid}`).then(r => r.data),

  // Activity
  listActivity: (id) => apiClient.get(`/projects/${id}/activity`).then(r => r.data),
};
