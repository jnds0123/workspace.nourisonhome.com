const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/escalations.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);
router.use(requireAdmin);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.patch('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);
router.post('/:id/toggle', ctrl.toggle);

module.exports = router;
