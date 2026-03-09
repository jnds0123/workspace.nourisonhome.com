const crypto = require('crypto');
const { query } = require('../config/database');
const { lookupByPhone } = require('../config/customerDb');
const { addClient, removeClient, broadcast } = require('../services/callNotifier');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { parsePagination, paginationMeta } = require('../utils/pagination');

// ─── Helpers ────────────────────────────────────────────────────────────────

async function getWebhookSecret() {
  const result = await query(
    "SELECT value FROM settings WHERE grp = '3cx' AND key = 'webhook_secret'"
  );
  return result.rows[0]?.value || null;
}

async function is3cxEnabled() {
  const result = await query(
    "SELECT value FROM settings WHERE grp = '3cx' AND key = 'enabled'"
  );
  return result.rows[0]?.value === 'true';
}

function verifySignature(secret, rawBody, signatureHeader) {
  if (!secret) return true; // If no secret configured, skip verification
  const incoming = signatureHeader || '';
  // Simple API-key comparison (3CX sends the secret as a static header value)
  try {
    return crypto.timingSafeEqual(
      Buffer.from(secret),
      Buffer.from(incoming)
    );
  } catch {
    return false;
  }
}

// ─── Webhook ─────────────────────────────────────────────────────────────────

const webhook = asyncHandler(async (req, res) => {
  const enabled = await is3cxEnabled();
  if (!enabled) {
    return res.status(503).json({ error: '3CX integration is disabled' });
  }

  const secret = await getWebhookSecret();
  if (secret) {
    const sig = req.headers['x-3cx-signature'] || req.headers['x-signature'];
    const rawBody = JSON.stringify(req.body);
    if (!verifySignature(secret, rawBody, sig)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }
  }

  const { event, callId, callerNumber, agentExtension, durationSecs } = req.body;

  if (!event || !callId) {
    return res.status(400).json({ error: 'Missing event or callId' });
  }

  if (event === 'call_start') {
    const customer = await lookupByPhone(callerNumber);

    await query(
      `INSERT INTO call_logs
         (call_id, direction, phone_number, caller_name, customer_account, status, started_at)
       VALUES ($1, 'inbound', $2, $3, $4, 'ringing', NOW())
       ON CONFLICT (call_id) DO UPDATE
         SET status = 'ringing', started_at = NOW()`,
      [callId, callerNumber, customer?.name || null, customer?.account_number || null]
    );

    broadcast('call_ringing', {
      callId,
      callerNumber,
      callerName: customer?.name || null,
      customerAccount: customer?.account_number || null,
      customerEmail: customer?.email || null,
      agentExtension: agentExtension || null,
    });
  } else if (event === 'call_answered') {
    await query(
      `UPDATE call_logs SET status = 'answered', answered_at = NOW() WHERE call_id = $1`,
      [callId]
    );
    broadcast('call_answered', { callId });
  } else if (event === 'call_ended') {
    // ReportCall from 3CX CRM template — may include full call info
    const duration = durationSecs ? parseInt(durationSecs) : null;
    const { callType, callStartTime, callEndTime } = req.body;
    const direction = callType === 'Outbound' ? 'outbound' : 'inbound';
    const isMissed = callType === 'Missed' || callType === 'Notanswered';
    const status = isMissed ? 'missed' : 'ended';

    // Upsert: create if lookup didn't already create it, otherwise update
    const customer = await lookupByPhone(callerNumber);
    await query(
      `INSERT INTO call_logs
         (call_id, direction, phone_number, caller_name, customer_account,
          status, started_at, ended_at, duration_secs)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (call_id) DO UPDATE
         SET status       = EXCLUDED.status,
             ended_at     = EXCLUDED.ended_at,
             duration_secs = EXCLUDED.duration_secs`,
      [
        callId, direction, callerNumber,
        customer?.name || null, customer?.account_number || null,
        status,
        callStartTime || new Date(),
        callEndTime   || new Date(),
        duration,
      ]
    );
    broadcast('call_ended', { callId, durationSecs: duration });
  } else {
    return res.status(400).json({ error: `Unknown event: ${event}` });
  }

  res.json({ ok: true });
});

// ─── SSE events stream ───────────────────────────────────────────────────────

const events = (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering
  res.flushHeaders();

  // Send initial keepalive
  res.write(': connected\n\n');

  const clientId = `${req.agent?.id || 'anon'}-${Date.now()}`;
  addClient(clientId, res);

  // Keepalive every 30s
  const keepalive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 30000);

  req.on('close', () => {
    clearInterval(keepalive);
    removeClient(clientId);
  });
};

// ─── Call log list ────────────────────────────────────────────────────────────

const list = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);

  const countResult = await query('SELECT COUNT(*) FROM call_logs');
  const total = parseInt(countResult.rows[0].count);

  const result = await query(
    `SELECT cl.*,
            a.display_name as agent_name,
            t.ticket_number
       FROM call_logs cl
       LEFT JOIN agents a ON a.id = cl.agent_id
       LEFT JOIN tickets t ON t.id = cl.ticket_id
      ORDER BY cl.created_at DESC
      LIMIT $1 OFFSET $2`,
    [limit, offset]
  );

  res.json({
    data: result.rows,
    meta: paginationMeta(total, page, limit),
  });
});

// ─── Link ticket ──────────────────────────────────────────────────────────────

const linkTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { ticket_id } = req.body;

  const result = await query(
    `UPDATE call_logs SET ticket_id = $1 WHERE id = $2 RETURNING *`,
    [ticket_id || null, id]
  );

  if (!result.rows.length) throw ApiError.notFound('Call log not found');
  res.json(result.rows[0]);
});

// ─── Contact lookup (called by 3CX on every incoming call) ───────────────────
// Also fires the real-time SSE toast as a side-effect.

const lookup = asyncHandler(async (req, res) => {
  const enabled = await is3cxEnabled();
  if (!enabled) return res.json({ found: 'false', name: '', phone: '', email: '', account: '' });

  const secret = await getWebhookSecret();
  if (secret) {
    const sig = req.headers['x-3cx-signature'] || req.headers['x-signature'];
    if (!verifySignature(secret, '', sig)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  const { number, callId } = req.query;
  if (!number) return res.json({ found: 'false', name: '', phone: '', email: '', account: '' });

  const customer = await lookupByPhone(number);

  // Create the call log entry so ReportCall can update it later
  if (callId) {
    await query(
      `INSERT INTO call_logs
         (call_id, direction, phone_number, caller_name, customer_account, status, started_at)
       VALUES ($1, 'inbound', $2, $3, $4, 'ringing', NOW())
       ON CONFLICT (call_id) DO NOTHING`,
      [callId, number, customer?.name || null, customer?.account_number || null]
    );
  }

  // Broadcast real-time toast to all connected agents
  broadcast('call_ringing', {
    callId: callId || number,
    callerNumber: number,
    callerName: customer?.name || null,
    customerAccount: customer?.account_number || null,
    customerEmail: customer?.email || null,
  });

  res.json({
    found:   customer ? 'true' : 'false',
    name:    customer?.name    || '',
    phone:   customer?.phone   || number,
    email:   customer?.email   || '',
    account: customer?.account_number || '',
  });
});

// ─── 3CX Live Status ────────────────────────────────────────────────────────

const cxApi = require('../services/3cxApi');

const getLiveStatus = asyncHandler(async (req, res) => {
  try {
    const data = await cxApi.getLiveStatus();
    res.json(data);
  } catch (err) {
    res.json({ error: 'connection_failed', message: err.message });
  }
});

const getCallHistory = asyncHandler(async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const data = await cxApi.getCallHistory({ page, limit });
    res.json(data);
  } catch (err) {
    res.json({ error: 'connection_failed', message: err.message });
  }
});

const test3cxApi = asyncHandler(async (req, res) => {
  const result = await cxApi.testConnection();
  res.json(result);
});

module.exports = { webhook, events, list, linkTicket, lookup, getLiveStatus, test3cxApi, getCallHistory };
