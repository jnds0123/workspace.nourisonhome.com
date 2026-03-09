const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/kb.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

router.use(authenticate);

router.get('/categories', ctrl.listCategories);
router.get('/articles', ctrl.listArticles);
router.get('/articles/:id', ctrl.getArticle);

router.post('/categories', requireAdmin, ctrl.createCategory);
router.patch('/categories/:id', requireAdmin, ctrl.updateCategory);
router.delete('/categories/:id', requireAdmin, ctrl.removeCategory);

router.post('/articles', requireAdmin, ctrl.createArticle);
router.patch('/articles/:id', requireAdmin, ctrl.updateArticle);
router.delete('/articles/:id', requireAdmin, ctrl.removeArticle);

module.exports = router;
