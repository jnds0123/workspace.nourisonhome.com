const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/agents.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);

router.get('/', ctrl.list);
router.get('/online', ctrl.getOnline);
router.get('/:id', ctrl.getOne);
router.patch('/:id/presence', ctrl.updatePresence);

// Admin only
router.post('/', requireAdmin, ctrl.create);
router.patch('/:id', requireAdmin, ctrl.update);
router.delete('/:id', requireAdmin, ctrl.remove);

module.exports = router;
