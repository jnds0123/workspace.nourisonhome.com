/**
 * Automation Engine — evaluates business rules and applies actions to tickets.
 * Called after ticket create/update.
 */
const { query, getClient } = require('../config/database');

/**
 * Evaluate a single condition against ticket data.
 */
function evaluateCondition(condition, ticket) {
  const { field, operator, value } = condition;
  let ticketValue = ticket[field];

  // Convert IDs to strings for comparison
  if (ticketValue !== null && ticketValue !== undefined) {
    ticketValue = String(ticketValue).toLowerCase().trim();
  }
  const condValue = value ? value.toLowerCase().trim() : '';

  switch (operator) {
    case 'contains':
      return ticketValue ? ticketValue.includes(condValue) : false;
    case 'not_contains':
      return ticketValue ? !ticketValue.includes(condValue) : true;
    case 'equals':
      return ticketValue === condValue;
    case 'not_equals':
      return ticketValue !== condValue;
    case 'is_set':
      return ticketValue !== null && ticketValue !== undefined && ticketValue !== '';
    case 'is_not_set':
      return ticketValue === null || ticketValue === undefined || ticketValue === '';
    default:
      return false;
  }
}

/**
 * Apply a single action to a ticket using provided db client.
 */
async function applyAction(client, action, ticketId, systemAgentId) {
  const val = action.action_value;
  switch (action.action_type) {
    case 'assign_agent':
      await client.query(
        `UPDATE tickets SET assigned_agent_id = $1, updated_at = NOW() WHERE id = $2`,
        [val.id, ticketId]
      );
      await client.query(
        `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value, metadata)
         VALUES ($1, $2, 'updated', 'assigned_agent_id', $3, '{"source":"automation"}')`,
        [ticketId, systemAgentId, String(val.id)]
      );
      break;
    case 'assign_department':
      await client.query(
        `UPDATE tickets SET department_id = $1, updated_at = NOW() WHERE id = $2`,
        [val.id, ticketId]
      );
      break;
    case 'set_status':
      await client.query(
        `UPDATE tickets SET status_id = $1, updated_at = NOW() WHERE id = $2`,
        [val.id, ticketId]
      );
      await client.query(
        `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value, metadata)
         VALUES ($1, $2, 'updated', 'status_id', $3, '{"source":"automation"}')`,
        [ticketId, systemAgentId, String(val.id)]
      );
      break;
    case 'set_urgency':
      await client.query(
        `UPDATE tickets SET urgency_id = $1, updated_at = NOW() WHERE id = $2`,
        [val.id, ticketId]
      );
      break;
    case 'add_label':
      await client.query(
        `INSERT INTO ticket_labels (ticket_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [ticketId, val.id]
      );
      break;
    case 'send_reply':
      await client.query(
        `INSERT INTO ticket_messages (ticket_id, agent_id, body, is_internal)
         VALUES ($1, $2, $3, FALSE)`,
        [ticketId, systemAgentId, val.text]
      );
      break;
  }
}

/**
 * Main entry point — trigger automation rules for an event.
 * @param {string} event - 'ticket_created' | 'ticket_updated'
 * @param {object} ticket - full ticket row from DB
 */
async function triggerAutomation(event, ticket) {
  try {
    // Load all active rules for this event
    const rulesResult = await query(
      `SELECT r.*,
              json_agg(DISTINCT jsonb_build_object('field',c.field,'operator',c.operator,'value',c.value) ORDER BY c.sort_order) FILTER (WHERE c.id IS NOT NULL) as conditions,
              json_agg(DISTINCT jsonb_build_object('action_type',a.action_type,'action_value',a.action_value) ORDER BY a.sort_order) FILTER (WHERE a.id IS NOT NULL) as actions
       FROM automation_rules r
       LEFT JOIN automation_conditions c ON c.rule_id = r.id
       LEFT JOIN automation_actions a ON a.rule_id = r.id
       WHERE r.is_active = TRUE AND r.trigger_event = $1
       GROUP BY r.id
       ORDER BY r.sort_order ASC`,
      [event]
    );

    if (!rulesResult.rows.length) return;

    // Use first admin agent as system agent for audit logs
    const sysAgent = await query(
      `SELECT id FROM agents WHERE role = 'admin' AND is_active = TRUE LIMIT 1`
    );
    const systemAgentId = sysAgent.rows.length ? sysAgent.rows[0].id : null;

    for (const rule of rulesResult.rows) {
      const conditions = rule.conditions || [];
      const actions = rule.actions || [];

      if (!actions.length) continue;

      // Evaluate conditions
      let matches;
      if (!conditions.length) {
        matches = true; // No conditions = always run
      } else if (rule.condition_match === 'any') {
        matches = conditions.some(c => evaluateCondition(c, ticket));
      } else {
        matches = conditions.every(c => evaluateCondition(c, ticket));
      }

      if (!matches) continue;

      // Apply all actions in a transaction
      const client = await getClient();
      try {
        await client.query('BEGIN');
        for (const action of actions) {
          await applyAction(client, action, ticket.id, systemAgentId);
        }
        // Log the rule firing
        await client.query(
          `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value, metadata)
           VALUES ($1, $2, 'automation_fired', 'rule_id', $3, $4)`,
          [ticket.id, systemAgentId, String(rule.id), JSON.stringify({ rule_name: rule.name })]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[AutomationEngine] Error applying rule "${rule.name}":`, err.message);
      } finally {
        client.release();
      }
    }
  } catch (err) {
    // Non-fatal — log but don't break ticket creation
    console.error('[AutomationEngine] Error:', err.message);
  }
}

module.exports = { triggerAutomation };
