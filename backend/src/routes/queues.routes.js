const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/queues.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireSuperAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);
router.use(requireSuperAdmin);

router.get('/', ctrl.list);
router.get('/:id/tickets', ctrl.getTickets);

router.post('/', ctrl.create);
router.patch('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

module.exports = router;
