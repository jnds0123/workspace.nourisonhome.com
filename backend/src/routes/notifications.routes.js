const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticate } = require('../middleware/authenticate');
const asyncHandler = require('../utils/asyncHandler');
const { addAgentClient, removeAgentClient } = require('../services/agentNotifier');

router.use(authenticate);

// SSE stream for the logged-in agent
router.get('/stream', (req, res) => {
  const agentId = req.agent.id;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');

  addAgentClient(agentId, res);

  const keepAlive = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 30000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeAgentClient(agentId, res);
  });
});

// Get my notifications
router.get('/', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT * FROM agent_notifications WHERE agent_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [req.agent.id]
  );
  res.json(result.rows);
}));

// Get unread count
router.get('/unread-count', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT COUNT(*)::int as count FROM agent_notifications WHERE agent_id = $1 AND is_read = false`,
    [req.agent.id]
  );
  res.json({ count: result.rows[0].count });
}));

// Mark one as read
router.patch('/:id/read', asyncHandler(async (req, res) => {
  await query(
    `UPDATE agent_notifications SET is_read = true WHERE id = $1 AND agent_id = $2`,
    [req.params.id, req.agent.id]
  );
  res.json({ message: 'Marked as read' });
}));

// Mark all as read
router.post('/mark-all-read', asyncHandler(async (req, res) => {
  await query(
    `UPDATE agent_notifications SET is_read = true WHERE agent_id = $1 AND is_read = false`,
    [req.agent.id]
  );
  res.json({ message: 'All marked as read' });
}));

module.exports = router;
