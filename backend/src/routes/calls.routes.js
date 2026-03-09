const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/calls.controller');
const { authenticate } = require('../middleware/authenticate');

// 3CX unauthenticated endpoints — signature-verified by controller
router.post('/webhook', ctrl.webhook);
router.get('/lookup', ctrl.lookup);

// Authenticated routes
router.use(authenticate);

router.get('/events', ctrl.events);
router.get('/live-status', ctrl.getLiveStatus);
router.post('/test-3cx-api', ctrl.test3cxApi);
router.get('/history', ctrl.getCallHistory);
router.get('/', ctrl.list);
router.patch('/:id/ticket', ctrl.linkTicket);

module.exports = router;
