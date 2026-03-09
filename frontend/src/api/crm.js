import { apiClient } from './client';

export const crmApi = {
  // Dashboard
  dashboard: () => apiClient.get('/crm/dashboard').then(r => r.data),

  // Contacts
  listContacts: (params) => apiClient.get('/crm/contacts', { params }).then(r => r.data),
  createContact: (data) => apiClient.post('/crm/contacts', data).then(r => r.data),
  getContact: (id) => apiClient.get(`/crm/contacts/${id}`).then(r => r.data),
  updateContact: (id, data) => apiClient.patch(`/crm/contacts/${id}`, data).then(r => r.data),
  deleteContact: (id) => apiClient.delete(`/crm/contacts/${id}`).then(r => r.data),
  addContactTag: (contactId, tag_id) => apiClient.post(`/crm/contacts/${contactId}/tags`, { tag_id }).then(r => r.data),
  removeContactTag: (contactId, tagId) => apiClient.delete(`/crm/contacts/${contactId}/tags/${tagId}`).then(r => r.data),

  // Companies
  listCompanies: (params) => apiClient.get('/crm/companies', { params }).then(r => r.data),
  createCompany: (data) => apiClient.post('/crm/companies', data).then(r => r.data),
  getCompany: (id) => apiClient.get(`/crm/companies/${id}`).then(r => r.data),
  updateCompany: (id, data) => apiClient.patch(`/crm/companies/${id}`, data).then(r => r.data),
  deleteCompany: (id) => apiClient.delete(`/crm/companies/${id}`).then(r => r.data),

  // Deals
  listDeals: (params) => apiClient.get('/crm/deals', { params }).then(r => r.data),
  createDeal: (data) => apiClient.post('/crm/deals', data).then(r => r.data),
  getDeal: (id) => apiClient.get(`/crm/deals/${id}`).then(r => r.data),
  updateDeal: (id, data) => apiClient.patch(`/crm/deals/${id}`, data).then(r => r.data),
  deleteDeal: (id) => apiClient.delete(`/crm/deals/${id}`).then(r => r.data),
  moveDeal: (id, data) => apiClient.patch(`/crm/deals/${id}/move`, data).then(r => r.data),

  // Pipelines
  listPipelines: () => apiClient.get('/crm/pipelines').then(r => r.data),
  createPipeline: (data) => apiClient.post('/crm/pipelines', data).then(r => r.data),
  updatePipeline: (id, data) => apiClient.patch(`/crm/pipelines/${id}`, data).then(r => r.data),
  deletePipeline: (id) => apiClient.delete(`/crm/pipelines/${id}`).then(r => r.data),
  createStage: (pipelineId, data) => apiClient.post(`/crm/pipelines/${pipelineId}/stages`, data).then(r => r.data),
  updateStage: (stageId, data) => apiClient.patch(`/crm/stages/${stageId}`, data).then(r => r.data),
  deleteStage: (stageId) => apiClient.delete(`/crm/stages/${stageId}`).then(r => r.data),

  // Activities
  listActivities: (params) => apiClient.get('/crm/activities', { params }).then(r => r.data),
  createActivity: (data) => apiClient.post('/crm/activities', data).then(r => r.data),
  updateActivity: (id, data) => apiClient.patch(`/crm/activities/${id}`, data).then(r => r.data),
  deleteActivity: (id) => apiClient.delete(`/crm/activities/${id}`).then(r => r.data),

  // Notes
  listNotes: (params) => apiClient.get('/crm/notes', { params }).then(r => r.data),
  createNote: (data) => apiClient.post('/crm/notes', data).then(r => r.data),
  deleteNote: (id) => apiClient.delete(`/crm/notes/${id}`).then(r => r.data),

  // Tags
  listTags: () => apiClient.get('/crm/tags').then(r => r.data),
  createTag: (data) => apiClient.post('/crm/tags', data).then(r => r.data),
  addDealTag: (dealId, tag_id) => apiClient.post(`/crm/deals/${dealId}/tags`, { tag_id }).then(r => r.data),
  removeDealTag: (dealId, tagId) => apiClient.delete(`/crm/deals/${dealId}/tags/${tagId}`).then(r => r.data),
};
