/**
 * Agent Notification Service
 * - Stores in-app notifications in the database
 * - Broadcasts via SSE to specific connected agents
 */

const { query } = require('../config/database');

// SSE connections keyed by agentId → Set<res>
const agentClients = new Map();

function addAgentClient(agentId, res) {
  if (!agentClients.has(agentId)) agentClients.set(agentId, new Set());
  agentClients.get(agentId).add(res);
}

function removeAgentClient(agentId, res) {
  const set = agentClients.get(agentId);
  if (set) {
    set.delete(res);
    if (set.size === 0) agentClients.delete(agentId);
  }
}

function sendToAgent(agentId, event, data) {
  const set = agentClients.get(agentId);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) {
    try { res.write(payload); }
    catch { set.delete(res); }
  }
}

/**
 * Create a notification and push it in real-time via SSE.
 */
async function notifyAgent(agentId, { type = 'email_ticket', title, body, ticketId }) {
  const result = await query(
    `INSERT INTO agent_notifications (agent_id, type, title, body, ticket_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [agentId, type, title, body || null, ticketId || null]
  );
  const notif = result.rows[0];
  sendToAgent(agentId, 'notification', notif);
  return notif;
}

/**
 * Notify all subscribed agents for a given email channel about a new ticket.
 */
async function notifyChannelAgents(channelId, ticket) {
  const subs = await query(
    `SELECT agent_id FROM email_channel_notifications
     WHERE channel_id = $1 AND notify_new_ticket = true`,
    [channelId]
  );

  for (const row of subs.rows) {
    await notifyAgent(row.agent_id, {
      type: 'email_ticket',
      title: `New ticket: ${ticket.subject || 'No subject'}`,
      body: `From ${ticket.requester_email || 'unknown'} via email`,
      ticketId: ticket.id,
    });
  }
}

module.exports = { addAgentClient, removeAgentClient, sendToAgent, notifyAgent, notifyChannelAgents };
