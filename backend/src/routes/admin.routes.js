const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const ctrl = require('../controllers/admin.controller');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(12).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `si-${unique}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });

router.use(authenticate, requireAdmin);

router.get('/departments', ctrl.listDepartments);
router.post('/departments', ctrl.createDepartment);
router.patch('/departments/:id', ctrl.updateDepartment);
router.delete('/departments/:id', ctrl.deleteDepartment);

router.get('/statuses', ctrl.listStatuses);
router.post('/statuses', ctrl.createStatus);
router.patch('/statuses/:id', ctrl.updateStatus);
router.delete('/statuses/:id', ctrl.deleteStatus);

router.get('/urgency', ctrl.listUrgency);
router.post('/urgency', ctrl.createUrgency);
router.patch('/urgency/:id', ctrl.updateUrgency);
router.delete('/urgency/:id', ctrl.deleteUrgency);

router.get('/labels', ctrl.listLabels);
router.post('/labels', ctrl.createLabel);
router.patch('/labels/:id', ctrl.updateLabel);
router.delete('/labels/:id', ctrl.deleteLabel);

router.get('/fields', ctrl.listFields);
router.post('/fields', ctrl.createField);
router.patch('/fields/:id', ctrl.updateField);
router.delete('/fields/:id', ctrl.deleteField);

router.get('/teams', ctrl.listTeams);
router.post('/teams', ctrl.createTeam);
router.patch('/teams/:id', ctrl.updateTeam);
router.delete('/teams/:id', ctrl.deleteTeam);

router.get('/permission-groups', ctrl.listPermissionGroups);
router.post('/permission-groups', ctrl.createPermissionGroup);
router.patch('/permission-groups/:id', ctrl.updatePermissionGroup);
router.delete('/permission-groups/:id', ctrl.deletePermissionGroup);

router.get('/email-channels', ctrl.listEmailChannels);
router.post('/email-channels', ctrl.createEmailChannel);
router.patch('/email-channels/:id', ctrl.updateEmailChannel);
router.delete('/email-channels/:id', ctrl.deleteEmailChannel);
router.post('/email-channels/test', ctrl.testEmailChannel);
router.post('/email-channels/test-auth', ctrl.testImapAuth);

router.get('/api-logs', ctrl.listApiLogs);
router.get('/audit-log', ctrl.listAuditLog);

router.get('/system-issues', ctrl.listSystemIssues);
router.post('/system-issues', ctrl.createSystemIssue);
router.patch('/system-issues/:id', ctrl.updateSystemIssue);
router.delete('/system-issues/:id', ctrl.deleteSystemIssue);
router.post('/system-issues/:id/attachments', upload.array('files', 10), ctrl.uploadIssueAttachments);
router.delete('/system-issues/attachments/:attId', ctrl.deleteIssueAttachment);

router.get('/routing-rules', ctrl.listRoutingRules);
router.post('/routing-rules', ctrl.createRoutingRule);
router.patch('/routing-rules/:id', ctrl.updateRoutingRule);
router.delete('/routing-rules/:id', ctrl.deleteRoutingRule);

router.get('/email-notifications', ctrl.listEmailNotifications);
router.put('/email-notifications/:id', ctrl.updateEmailNotifications);

module.exports = router;
