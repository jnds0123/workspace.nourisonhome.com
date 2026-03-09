import { apiClient } from './client';

export const pbxApi = {
  // Extensions
  listExtensions: (params) => apiClient.get('/pbx/extensions', { params }).then(r => r.data),
  getExtension: (id) => apiClient.get(`/pbx/extensions/${id}`).then(r => r.data),
  createExtension: (data) => apiClient.post('/pbx/extensions', data).then(r => r.data),
  updateExtension: (id, data) => apiClient.patch(`/pbx/extensions/${id}`, data).then(r => r.data),
  deleteExtension: (id) => apiClient.delete(`/pbx/extensions/${id}`).then(r => r.data),

  // Ring Groups
  listRingGroups: () => apiClient.get('/pbx/ring-groups').then(r => r.data),
  getRingGroup: (id) => apiClient.get(`/pbx/ring-groups/${id}`).then(r => r.data),
  createRingGroup: (data) => apiClient.post('/pbx/ring-groups', data).then(r => r.data),
  updateRingGroup: (id, data) => apiClient.patch(`/pbx/ring-groups/${id}`, data).then(r => r.data),
  deleteRingGroup: (id) => apiClient.delete(`/pbx/ring-groups/${id}`).then(r => r.data),

  // Call Queues
  listQueues: () => apiClient.get('/pbx/queues').then(r => r.data),
  getQueue: (id) => apiClient.get(`/pbx/queues/${id}`).then(r => r.data),
  createQueue: (data) => apiClient.post('/pbx/queues', data).then(r => r.data),
  updateQueue: (id, data) => apiClient.patch(`/pbx/queues/${id}`, data).then(r => r.data),
  deleteQueue: (id) => apiClient.delete(`/pbx/queues/${id}`).then(r => r.data),

  // IVR
  listIVRMenus: () => apiClient.get('/pbx/ivr').then(r => r.data),
  getIVRMenu: (id) => apiClient.get(`/pbx/ivr/${id}`).then(r => r.data),
  createIVRMenu: (data) => apiClient.post('/pbx/ivr', data).then(r => r.data),
  updateIVRMenu: (id, data) => apiClient.patch(`/pbx/ivr/${id}`, data).then(r => r.data),
  deleteIVRMenu: (id) => apiClient.delete(`/pbx/ivr/${id}`).then(r => r.data),

  // Time Conditions
  listTimeConditions: () => apiClient.get('/pbx/time-conditions').then(r => r.data),
  createTimeCondition: (data) => apiClient.post('/pbx/time-conditions', data).then(r => r.data),
  updateTimeCondition: (id, data) => apiClient.patch(`/pbx/time-conditions/${id}`, data).then(r => r.data),
  deleteTimeCondition: (id) => apiClient.delete(`/pbx/time-conditions/${id}`).then(r => r.data),

  // CDR
  listCDR: (params) => apiClient.get('/pbx/cdr', { params }).then(r => r.data),
  getCDR: (id) => apiClient.get(`/pbx/cdr/${id}`).then(r => r.data),
  linkTicket: (id, ticketId) => apiClient.patch(`/pbx/cdr/${id}/ticket`, { ticket_id: ticketId }).then(r => r.data),

  // Agent Status
  listAgentStatus: () => apiClient.get('/pbx/agent-status').then(r => r.data),
  updateAgentStatus: (agentId, data) => apiClient.patch(`/pbx/agent-status/${agentId}`, data).then(r => r.data),

  // Dashboard
  dashboard: () => apiClient.get('/pbx/dashboard').then(r => r.data),
};
