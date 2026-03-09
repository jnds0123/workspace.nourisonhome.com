import { apiClient } from './client';

export const tasksApi = {
  list: (params) => apiClient.get('/tasks', { params }).then(r => r.data),
  create: (data) => apiClient.post('/tasks', data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/tasks/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/tasks/${id}`).then(r => r.data),

  // Notes
  listNotes: (taskId) => apiClient.get(`/tasks/${taskId}/notes`).then(r => r.data),
  createNote: (taskId, body) => apiClient.post(`/tasks/${taskId}/notes`, { body }).then(r => r.data),
  deleteNote: (noteId) => apiClient.delete(`/tasks/notes/${noteId}`).then(r => r.data),

  // Attachments
  listAttachments: (taskId) => apiClient.get(`/tasks/${taskId}/attachments`).then(r => r.data),
  uploadAttachments: (taskId, files) => {
    const fd = new FormData();
    files.forEach(f => fd.append('files', f));
    return apiClient.post(`/tasks/${taskId}/attachments`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },
  deleteAttachment: (attId) => apiClient.delete(`/tasks/attachments/${attId}`).then(r => r.data),

  // Bridge: convert & transfer
  convertToTicket: (id, data) => apiClient.post(`/tasks/${id}/convert-to-ticket`, data).then(r => r.data),
  transfer: (id, data) => apiClient.post(`/tasks/${id}/transfer`, data).then(r => r.data),
};
