const express = require('express');
const router = express.Router();
const { dashboard, systemHealth } = require('../controllers/stats.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);
router.get('/dashboard', dashboard);
router.get('/system-health', requireAdmin, systemHealth);

module.exports = router;
