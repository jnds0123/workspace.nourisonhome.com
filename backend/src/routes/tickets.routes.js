const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/tickets.controller');
const adminCtrl = require('../controllers/admin.controller');
const bridgeCtrl = require('../controllers/bridge.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireSuperAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);

// Lookup data accessible to all authenticated agents (not admin-only)
router.get('/lookups/statuses', adminCtrl.listStatuses);
router.get('/lookups/urgency', adminCtrl.listUrgency);
router.get('/lookups/labels', adminCtrl.listLabels);
router.get('/lookups/departments', bridgeCtrl.listDepartments);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.get('/:id', ctrl.getOne);
router.patch('/:id', ctrl.update);
router.delete('/:id', requireSuperAdmin, ctrl.remove);

router.get('/:id/messages', ctrl.listMessages);
router.post('/:id/messages', ctrl.createMessage);
router.get('/:id/audit', ctrl.listAudit);

// Bridge: convert & transfer
router.post('/:id/convert-to-task', bridgeCtrl.ticketToTask);
router.post('/:id/transfer', bridgeCtrl.transferTicket);

module.exports = router;
