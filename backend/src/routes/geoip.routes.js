const router = require('express').Router();
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');
const ctrl = require('../controllers/geoip.controller');

router.use(authenticate);
router.get('/countries', ctrl.list);
router.patch('/countries/:code', requireAdmin, ctrl.toggle);
router.post('/apply', requireAdmin, ctrl.applyConfig);

module.exports = router;
