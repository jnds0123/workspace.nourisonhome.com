const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/teams.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

// Public — called by Microsoft Teams Outgoing Webhook (HMAC-verified in controller)
router.post('/webhook', ctrl.inboundWebhook);

// Admin — send test notification
router.post('/test', authenticate, requireAdmin, ctrl.testNotification);

module.exports = router;
