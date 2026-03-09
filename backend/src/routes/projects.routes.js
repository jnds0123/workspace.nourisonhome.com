const router = require('express').Router();
const { authenticate } = require('../middleware/authenticate');
const ctrl = require('../controllers/projects.controller');

router.use(authenticate);

// ── Projects CRUD ──
router.get('/', ctrl.listProjects);
router.post('/', ctrl.createProject);
router.get('/:id', ctrl.getProject);
router.patch('/:id', ctrl.updateProject);
router.delete('/:id', ctrl.deleteProject);

// ── Members ──
router.get('/:id/members', ctrl.listMembers);
router.post('/:id/members', ctrl.addMember);
router.patch('/:id/members/:agentId', ctrl.updateMember);
router.delete('/:id/members/:agentId', ctrl.removeMember);

// ── Sections ──
router.get('/:id/sections', ctrl.listSections);
router.post('/:id/sections', ctrl.createSection);
router.patch('/:id/sections/:sid', ctrl.updateSection);
router.delete('/:id/sections/:sid', ctrl.deleteSection);

// ── Tasks ──
router.get('/:id/tasks', ctrl.listTasks);
router.post('/:id/tasks', ctrl.createTask);
router.get('/:id/tasks/:tid', ctrl.getTask);
router.patch('/:id/tasks/:tid', ctrl.updateTask);
router.delete('/:id/tasks/:tid', ctrl.deleteTask);
router.post('/:id/tasks/:tid/move', ctrl.moveTask);

// ── Comments ──
router.get('/:id/tasks/:tid/comments', ctrl.listComments);
router.post('/:id/tasks/:tid/comments', ctrl.createComment);
router.delete('/:id/tasks/:tid/comments/:cid', ctrl.deleteComment);

// ── Activity ──
router.get('/:id/activity', ctrl.listActivity);

module.exports = router;
