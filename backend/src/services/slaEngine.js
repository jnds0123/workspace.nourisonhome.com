/**
 * SLA Engine — assigns SLA policies to newly created tickets and tracks breaches.
 */
const { query } = require('../config/database');
const { notifySLABreach } = require('./teamsNotifier');

/**
 * Find the best matching SLA policy for a ticket.
 * Match priority: urgency + department > urgency only > department only > default (no constraints)
 */
async function findMatchingPolicy(ticket) {
  // Try urgency + department match first
  if (ticket.urgency_id && ticket.department_id) {
    const result = await query(
      `SELECT * FROM sla_policies WHERE urgency_id = $1 AND department_id = $2 AND is_active = TRUE LIMIT 1`,
      [ticket.urgency_id, ticket.department_id]
    );
    if (result.rows.length) return result.rows[0];
  }

  // Try urgency-only match
  if (ticket.urgency_id) {
    const result = await query(
      `SELECT * FROM sla_policies WHERE urgency_id = $1 AND department_id IS NULL AND is_active = TRUE LIMIT 1`,
      [ticket.urgency_id]
    );
    if (result.rows.length) return result.rows[0];
  }

  // Try department-only match
  if (ticket.department_id) {
    const result = await query(
      `SELECT * FROM sla_policies WHERE department_id = $1 AND urgency_id IS NULL AND is_active = TRUE LIMIT 1`,
      [ticket.department_id]
    );
    if (result.rows.length) return result.rows[0];
  }

  // Fallback: catch-all policy (no urgency or department constraint)
  const result = await query(
    `SELECT * FROM sla_policies WHERE urgency_id IS NULL AND department_id IS NULL AND is_active = TRUE LIMIT 1`
  );
  return result.rows.length ? result.rows[0] : null;
}

/**
 * Assign an SLA policy to a newly created ticket.
 * @param {object} ticket - full ticket row from DB
 */
async function assignSLA(ticket) {
  try {
    const policy = await findMatchingPolicy(ticket);
    if (!policy) return;

    const now = new Date();
    const responseDue = policy.response_time_hours
      ? new Date(now.getTime() + policy.response_time_hours * 3600 * 1000)
      : null;
    const resolutionDue = policy.resolution_time_hours
      ? new Date(now.getTime() + policy.resolution_time_hours * 3600 * 1000)
      : null;

    await query(
      `INSERT INTO sla_ticket_tracking (ticket_id, sla_policy_id, first_response_due_at, resolution_due_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (ticket_id) DO UPDATE
         SET sla_policy_id = EXCLUDED.sla_policy_id,
             first_response_due_at = EXCLUDED.first_response_due_at,
             resolution_due_at = EXCLUDED.resolution_due_at`,
      [ticket.id, policy.id, responseDue, resolutionDue]
    );
  } catch (err) {
    console.error('[SLAEngine] Error assigning SLA:', err.message);
  }
}

/**
 * Record first agent response for SLA tracking.
 * Call this when an agent sends a non-internal message on a ticket.
 * @param {number} ticketId
 */
async function recordFirstResponse(ticketId) {
  try {
    // Only update if first_response_at is not already set
    const tracking = await query(
      `SELECT * FROM sla_ticket_tracking WHERE ticket_id = $1`,
      [ticketId]
    );
    if (!tracking.rows.length || tracking.rows[0].first_response_at) return;

    const now = new Date();
    const row = tracking.rows[0];
    const breached = row.first_response_due_at && now > new Date(row.first_response_due_at);

    await query(
      `UPDATE sla_ticket_tracking
       SET first_response_at = $1, first_response_breached = $2
       WHERE ticket_id = $3`,
      [now, breached, ticketId]
    );

    if (breached) {
      const ticketResult = await query(
        `SELECT t.*, ts.name as status_name, ul.name as urgency_name, a.display_name as assigned_agent_name
         FROM tickets t JOIN ticket_statuses ts ON ts.id = t.status_id
         JOIN urgency_levels ul ON ul.id = t.urgency_id
         LEFT JOIN agents a ON a.id = t.assigned_agent_id WHERE t.id = $1`,
        [ticketId]
      );
      if (ticketResult.rows.length) notifySLABreach(ticketResult.rows[0], 'First Response');
    }
  } catch (err) {
    console.error('[SLAEngine] Error recording first response:', err.message);
  }
}

/**
 * Record ticket resolution for SLA tracking.
 * @param {number} ticketId
 */
async function recordResolution(ticketId) {
  try {
    const tracking = await query(
      `SELECT * FROM sla_ticket_tracking WHERE ticket_id = $1`,
      [ticketId]
    );
    if (!tracking.rows.length || tracking.rows[0].resolved_at) return;

    const now = new Date();
    const row = tracking.rows[0];
    const breached = row.resolution_due_at && now > new Date(row.resolution_due_at);

    await query(
      `UPDATE sla_ticket_tracking
       SET resolved_at = $1, resolution_breached = $2
       WHERE ticket_id = $3`,
      [now, breached, ticketId]
    );

    if (breached) {
      const ticketResult = await query(
        `SELECT t.*, ts.name as status_name, ul.name as urgency_name, a.display_name as assigned_agent_name
         FROM tickets t JOIN ticket_statuses ts ON ts.id = t.status_id
         JOIN urgency_levels ul ON ul.id = t.urgency_id
         LEFT JOIN agents a ON a.id = t.assigned_agent_id WHERE t.id = $1`,
        [ticketId]
      );
      if (ticketResult.rows.length) notifySLABreach(ticketResult.rows[0], 'Resolution');
    }
  } catch (err) {
    console.error('[SLAEngine] Error recording resolution:', err.message);
  }
}

module.exports = { assignSLA, recordFirstResponse, recordResolution };
