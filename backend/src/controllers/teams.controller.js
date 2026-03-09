/**
 * Teams Controller — handles inbound Teams webhooks and admin test endpoint.
 */
const crypto = require('crypto');
const { query, getClient } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler');
const { sendTestNotification, ticketCreatedReplyCard, getTeamsSettings } = require('../services/teamsNotifier');

/**
 * POST /api/teams/webhook
 * Receives Outgoing Webhook calls from Microsoft Teams.
 * Verifies HMAC-SHA256 signature, creates a ticket, returns Adaptive Card.
 */
const inboundWebhook = asyncHandler(async (req, res) => {
  const settings = await getTeamsSettings();
  const secret = settings.outgoing_webhook_secret;

  // Verify HMAC signature
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('HMAC ') || !secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const providedHmac = authHeader.slice(5); // strip "HMAC "
  const rawBody = req.rawBody;
  if (!rawBody) {
    return res.status(400).json({ error: 'Missing request body' });
  }

  const secretBuf = Buffer.from(secret, 'base64');
  const computedHmac = crypto
    .createHmac('sha256', secretBuf)
    .update(rawBody)
    .digest('base64');

  if (!crypto.timingSafeEqual(Buffer.from(providedHmac), Buffer.from(computedHmac))) {
    return res.status(401).json({ error: 'Invalid HMAC signature' });
  }

  // Parse Teams payload
  const payload = req.body;
  const senderName = payload.from?.name || 'Teams User';
  const senderUpn = payload.from?.aadObjectId || null;

  // Strip HTML and @mentions from Teams message to get clean text
  let text = (payload.text || '').trim();
  // Teams wraps @mentions in <at>BotName</at> tags
  text = text.replace(/<at>.*?<\/at>/gi, '');
  // Strip all HTML tags
  text = text.replace(/<[^>]*>/g, '');
  // Decode HTML entities (&nbsp; &amp; &lt; &gt; &quot;)
  text = text.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
  // Collapse multiple spaces/newlines into single space
  text = text.replace(/\s+/g, ' ').trim();

  if (!text) {
    return res.json({
      type: 'message',
      text: 'Please include a message after mentioning me to create a ticket.',
    });
  }

  // Create ticket
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const statusResult = await client.query("SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1");
    const urgencyResult = await client.query("SELECT id FROM urgency_levels WHERE name = 'Medium' LIMIT 1");
    const statusId = statusResult.rows[0]?.id || 1;
    const urgencyId = urgencyResult.rows[0]?.id || 1;

    const subject = text.length > 100 ? text.substring(0, 100) + '...' : text;

    const result = await client.query(
      `INSERT INTO tickets (subject, description, status_id, urgency_id, requester_name, requester_email)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [subject, text, statusId, urgencyId, senderName, senderUpn]
    );

    const ticket = result.rows[0];

    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, action, metadata)
       VALUES ($1, 'created', $2)`,
      [ticket.id, JSON.stringify({ source: 'teams', sender: senderName, ticket_number: ticket.ticket_number })]
    );

    await client.query('COMMIT');

    // Return Adaptive Card confirmation
    res.json(ticketCreatedReplyCard(ticket));
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[TeamsWebhook] Error creating ticket:', err.message);
    res.status(500).json({ type: 'message', text: 'Failed to create ticket. Please try again.' });
  } finally {
    client.release();
  }
});

/**
 * POST /api/teams/test
 * Admin endpoint to send a test notification to Teams.
 */
const testNotification = asyncHandler(async (req, res) => {
  const result = await sendTestNotification();
  if (result.ok) {
    res.json({ message: 'Test notification sent successfully' });
  } else {
    res.status(400).json({ error: result.error });
  }
});

module.exports = { inboundWebhook, testNotification };
