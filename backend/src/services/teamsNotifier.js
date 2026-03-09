/**
 * Teams Notifier — posts Adaptive Cards to a Microsoft Teams channel
 * via Incoming Webhook URL.
 */
const { query } = require('../config/database');

async function getTeamsSettings() {
  const result = await query("SELECT key, value FROM settings WHERE grp = 'teams'");
  const settings = {};
  for (const row of result.rows) settings[row.key] = row.value;
  return settings;
}

async function isEventEnabled(eventKey) {
  const s = await getTeamsSettings();
  return s.enabled === 'true' && !!s.incoming_webhook_url && s[`events_${eventKey}`] === 'true';
}

// ─── Adaptive Card builder ──────────────────────────────────────────────

function buildCard({ title, subtitle, facts, color, ticketUrl }) {
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        msteams: { width: 'Full' },
        body: [
          {
            type: 'Container',
            style: color || 'default',
            bleed: true,
            items: [{ type: 'TextBlock', text: title, weight: 'Bolder', size: 'Medium', wrap: true }],
          },
          ...(subtitle ? [{ type: 'TextBlock', text: subtitle, wrap: true, spacing: 'Small' }] : []),
          {
            type: 'FactSet',
            facts: facts.map(f => ({ title: f.label, value: f.value || '—' })),
          },
        ],
        actions: ticketUrl ? [{ type: 'Action.OpenUrl', title: 'View Ticket', url: ticketUrl }] : [],
      },
    }],
  };
}

function ticketUrl(id) {
  const base = (process.env.FRONTEND_URL || 'https://deskpro.nourison.net').split(',')[0].trim();
  return `${base}/tickets/${id}`;
}

// ─── Event card factories ────────────────────────────────────────────────

function ticketCreatedCard(t) {
  return buildCard({
    title: `🎫 New Ticket: ${t.ticket_number}`,
    subtitle: t.subject,
    color: 'accent',
    ticketUrl: ticketUrl(t.id),
    facts: [
      { label: 'Subject', value: t.subject },
      { label: 'Requester', value: t.requester_name || t.requester_email || 'Unknown' },
      { label: 'Urgency', value: t.urgency_name || 'N/A' },
      { label: 'Department', value: t.department_name || 'Unassigned' },
    ],
  });
}

function ticketAssignedCard(t) {
  return buildCard({
    title: `👤 Ticket Assigned: ${t.ticket_number}`,
    subtitle: t.subject,
    color: 'good',
    ticketUrl: ticketUrl(t.id),
    facts: [
      { label: 'Assigned To', value: t.assigned_agent_name || 'Unassigned' },
      { label: 'Urgency', value: t.urgency_name || 'N/A' },
      { label: 'Status', value: t.status_name || 'N/A' },
    ],
  });
}

function statusChangedCard(t, oldStatus) {
  return buildCard({
    title: `🔄 Status Changed: ${t.ticket_number}`,
    subtitle: t.subject,
    ticketUrl: ticketUrl(t.id),
    facts: [
      { label: 'Previous Status', value: oldStatus || 'Unknown' },
      { label: 'New Status', value: t.status_name || 'N/A' },
      { label: 'Assigned To', value: t.assigned_agent_name || 'Unassigned' },
    ],
  });
}

function urgencyEscalatedCard(t, oldUrgency) {
  return buildCard({
    title: `🚨 Urgency Escalated: ${t.ticket_number}`,
    subtitle: t.subject,
    color: 'attention',
    ticketUrl: ticketUrl(t.id),
    facts: [
      { label: 'Previous Urgency', value: oldUrgency || 'Unknown' },
      { label: 'New Urgency', value: t.urgency_name || 'N/A' },
      { label: 'Assigned To', value: t.assigned_agent_name || 'Unassigned' },
    ],
  });
}

function slaBreachCard(t, breachType) {
  return buildCard({
    title: `⏰ SLA Breach: ${t.ticket_number}`,
    subtitle: `${breachType} SLA has been breached`,
    color: 'attention',
    ticketUrl: ticketUrl(t.id),
    facts: [
      { label: 'Subject', value: t.subject },
      { label: 'Breach Type', value: breachType },
      { label: 'Assigned To', value: t.assigned_agent_name || 'Unassigned' },
    ],
  });
}

function ticketCreatedReplyCard(t) {
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        body: [
          { type: 'TextBlock', text: `✅ Ticket Created: **${t.ticket_number}**`, weight: 'Bolder', size: 'Medium' },
          { type: 'FactSet', facts: [
            { title: 'Subject', value: t.subject },
            { title: 'Ticket #', value: t.ticket_number },
            { title: 'Status', value: 'Open' },
          ]},
        ],
        actions: [{ type: 'Action.OpenUrl', title: 'View in Helpdesk', url: ticketUrl(t.id) }],
      },
    }],
  };
}

// ─── Post to Teams ───────────────────────────────────────────────────────

async function postToTeams(card) {
  const s = await getTeamsSettings();
  if (!s.incoming_webhook_url) return;

  try {
    const res = await fetch(s.incoming_webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(card),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error(`[TeamsNotifier] POST failed (${res.status}):`, text);
    }
  } catch (err) {
    console.error('[TeamsNotifier] Error:', err.message);
  }
}

// ─── Public API ──────────────────────────────────────────────────────────

async function notifyTicketCreated(t) {
  if (await isEventEnabled('ticket_created')) await postToTeams(ticketCreatedCard(t));
}

async function notifyTicketAssigned(t) {
  if (await isEventEnabled('ticket_assigned')) await postToTeams(ticketAssignedCard(t));
}

async function notifyStatusChanged(t, oldStatus) {
  if (await isEventEnabled('status_changed')) await postToTeams(statusChangedCard(t, oldStatus));
}

async function notifyUrgencyEscalated(t, oldUrgency) {
  if (await isEventEnabled('urgency_escalated')) await postToTeams(urgencyEscalatedCard(t, oldUrgency));
}

async function notifySLABreach(t, breachType) {
  if (await isEventEnabled('sla_breach')) await postToTeams(slaBreachCard(t, breachType));
}

async function sendTestNotification() {
  const s = await getTeamsSettings();
  if (!s.incoming_webhook_url) return { ok: false, error: 'No incoming webhook URL configured' };

  const card = buildCard({
    title: '🔔 Test Notification from Nourison IT Helpdesk',
    subtitle: 'Teams webhook integration is working correctly.',
    color: 'good',
    facts: [
      { label: 'Source', value: 'Helpdesk Admin Panel' },
      { label: 'Time', value: new Date().toLocaleString() },
    ],
  });

  try {
    const res = await fetch(s.incoming_webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(card),
    });
    if (res.ok) return { ok: true };
    const text = await res.text();
    return { ok: false, error: `HTTP ${res.status}: ${text}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  notifyTicketCreated,
  notifyTicketAssigned,
  notifyStatusChanged,
  notifyUrgencyEscalated,
  notifySLABreach,
  sendTestNotification,
  ticketCreatedReplyCard,
  getTeamsSettings,
};
