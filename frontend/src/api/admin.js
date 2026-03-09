import { apiClient } from './client';

const resource = (path) => ({
  list: () => apiClient.get(`/admin/${path}`).then(r => r.data),
  create: (data) => apiClient.post(`/admin/${path}`, data).then(r => r.data),
  update: (id, data) => apiClient.patch(`/admin/${path}/${id}`, data).then(r => r.data),
  delete: (id) => apiClient.delete(`/admin/${path}/${id}`).then(r => r.data),
});

export const adminApi = {
  departments: resource('departments'),
  statuses: resource('statuses'),
  urgency: resource('urgency'),
  labels: resource('labels'),
  fields: resource('fields'),
  teams: resource('teams'),
  permissionGroups: resource('permission-groups'),
  emailChannels: {
    ...resource('email-channels'),
    test: (data) => apiClient.post('/admin/email-channels/test', data).then(r => r.data),
    testAuth: (data) => apiClient.post('/admin/email-channels/test-auth', data).then(r => r.data),
  },
  apiLogs: {
    list: (params) => apiClient.get('/admin/api-logs', { params }).then(r => r.data),
  },
  systemIssues: {
    ...resource('system-issues'),
    uploadAttachments: (issueId, files) => {
      const fd = new FormData();
      files.forEach(f => fd.append('files', f));
      return apiClient.post(`/admin/system-issues/${issueId}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }).then(r => r.data);
    },
    deleteAttachment: (attId) => apiClient.delete(`/admin/system-issues/attachments/${attId}`).then(r => r.data),
  },
  routingRules: resource('routing-rules'),
  emailNotifications: {
    list: () => apiClient.get('/admin/email-notifications').then(r => r.data),
    update: (channelId, agentIds) => apiClient.put(`/admin/email-notifications/${channelId}`, { agent_ids: agentIds }).then(r => r.data),
  },
  auditLog: {
    list: (params) => apiClient.get('/admin/audit-log', { params }).then(r => r.data),
  },
};
