const router = require('express').Router();
const { authenticate } = require('../middleware/authenticate');
const ctrl = require('../controllers/pbx.controller');

router.use(authenticate);

// ── Dashboard ──
router.get('/dashboard', ctrl.pbxDashboard);

// ── Extensions ──
router.get('/extensions', ctrl.listExtensions);
router.get('/extensions/:id', ctrl.getExtension);
router.post('/extensions', ctrl.createExtension);
router.patch('/extensions/:id', ctrl.updateExtension);
router.delete('/extensions/:id', ctrl.deleteExtension);

// ── Ring Groups ──
router.get('/ring-groups', ctrl.listRingGroups);
router.get('/ring-groups/:id', ctrl.getRingGroup);
router.post('/ring-groups', ctrl.createRingGroup);
router.patch('/ring-groups/:id', ctrl.updateRingGroup);
router.delete('/ring-groups/:id', ctrl.deleteRingGroup);

// ── Call Queues ──
router.get('/queues', ctrl.listQueues);
router.get('/queues/:id', ctrl.getQueue);
router.post('/queues', ctrl.createQueue);
router.patch('/queues/:id', ctrl.updateQueue);
router.delete('/queues/:id', ctrl.deleteQueue);

// ── IVR Menus ──
router.get('/ivr', ctrl.listIVRMenus);
router.get('/ivr/:id', ctrl.getIVRMenu);
router.post('/ivr', ctrl.createIVRMenu);
router.patch('/ivr/:id', ctrl.updateIVRMenu);
router.delete('/ivr/:id', ctrl.deleteIVRMenu);

// ── Time Conditions ──
router.get('/time-conditions', ctrl.listTimeConditions);
router.post('/time-conditions', ctrl.createTimeCondition);
router.patch('/time-conditions/:id', ctrl.updateTimeCondition);
router.delete('/time-conditions/:id', ctrl.deleteTimeCondition);

// ── CDR ──
router.get('/cdr', ctrl.listCDR);
router.get('/cdr/:id', ctrl.getCDR);
router.patch('/cdr/:id/ticket', ctrl.linkTicket);

// ── Agent Status ──
router.get('/agent-status', ctrl.listAgentStatus);
router.patch('/agent-status/:agentId', ctrl.updateAgentStatus);

module.exports = router;
