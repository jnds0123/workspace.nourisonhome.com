const router = require('express').Router();
const { authenticate } = require('../middleware/authenticate');
const ctrl = require('../controllers/crm.controller');

router.use(authenticate);

// ── Dashboard ──
router.get('/dashboard', ctrl.getDashboard);

// ── Contacts ──
router.get('/contacts', ctrl.listContacts);
router.post('/contacts', ctrl.createContact);
router.get('/contacts/:id', ctrl.getContact);
router.patch('/contacts/:id', ctrl.updateContact);
router.delete('/contacts/:id', ctrl.deleteContact);
router.post('/contacts/:contactId/tags', ctrl.addContactTag);
router.delete('/contacts/:contactId/tags/:tagId', ctrl.removeContactTag);

// ── Companies ──
router.get('/companies', ctrl.listCompanies);
router.post('/companies', ctrl.createCompany);
router.get('/companies/:id', ctrl.getCompany);
router.patch('/companies/:id', ctrl.updateCompany);
router.delete('/companies/:id', ctrl.deleteCompany);

// ── Deals ──
router.get('/deals', ctrl.listDeals);
router.post('/deals', ctrl.createDeal);
router.get('/deals/:id', ctrl.getDeal);
router.patch('/deals/:id', ctrl.updateDeal);
router.delete('/deals/:id', ctrl.deleteDeal);
router.patch('/deals/:id/move', ctrl.moveDeal);

// ── Pipelines & Stages ──
router.get('/pipelines', ctrl.listPipelines);
router.post('/pipelines', ctrl.createPipeline);
router.patch('/pipelines/:id', ctrl.updatePipeline);
router.delete('/pipelines/:id', ctrl.deletePipeline);
router.post('/pipelines/:pipelineId/stages', ctrl.createStage);
router.patch('/stages/:stageId', ctrl.updateStage);
router.delete('/stages/:stageId', ctrl.deleteStage);

// ── Activities ──
router.get('/activities', ctrl.listActivities);
router.post('/activities', ctrl.createActivity);
router.patch('/activities/:id', ctrl.updateActivity);
router.delete('/activities/:id', ctrl.deleteActivity);

// ── Notes ──
router.get('/notes', ctrl.listNotes);
router.post('/notes', ctrl.createNote);
router.delete('/notes/:id', ctrl.deleteNote);

// ── Tags ──
router.get('/tags', ctrl.listTags);
router.post('/tags', ctrl.createTag);
router.post('/deals/:dealId/tags', ctrl.addDealTag);
router.delete('/deals/:dealId/tags/:tagId', ctrl.removeDealTag);

module.exports = router;
