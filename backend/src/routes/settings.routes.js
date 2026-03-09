const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/settings.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

// Public (auth-only) endpoint — phone widget needs 3CX config for all agents
router.get('/3cx/phone-config', authenticate, ctrl.get3cxPhoneConfig);

router.use(authenticate, requireAdmin);

router.get('/3cx/status', ctrl.get3cxStatus);
router.get('/customer_db/status', ctrl.getCustomerDbStatus);
router.get('/cams/status', ctrl.getCamsStatus);
router.get('/:grp', ctrl.getGroup);
router.put('/:grp', ctrl.updateGroup);
router.post('/customer_db/test', ctrl.testCustomerDb);
router.post('/cams/test', ctrl.testCams);

module.exports = router;
