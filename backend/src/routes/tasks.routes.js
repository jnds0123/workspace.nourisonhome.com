const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const ctrl = require('../controllers/tasks.controller');
const bridgeCtrl = require('../controllers/bridge.controller');
const { authenticate } = require('../middleware/authenticate');

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(12).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `task-${unique}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });

router.use(authenticate);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.patch('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

// Notes
router.get('/:taskId/notes', ctrl.listNotes);
router.post('/:taskId/notes', ctrl.createNote);
router.delete('/notes/:noteId', ctrl.deleteNote);

// Attachments
router.get('/:taskId/attachments', ctrl.listAttachments);
router.post('/:taskId/attachments', upload.array('files', 20), ctrl.uploadAttachments);
router.delete('/attachments/:attId', ctrl.deleteAttachment);

// Bridge: convert & transfer
router.post('/:id/convert-to-ticket', bridgeCtrl.taskToTicket);
router.post('/:id/transfer', bridgeCtrl.transferTask);

module.exports = router;
