/**
 * Routing Engine — evaluates routing rules against a ticket context
 * and applies department/agent assignments.
 *
 * Called BEFORE automations during ticket creation and email ingestion.
 */

const { query } = require('../config/database');

/**
 * Evaluate routing rules against a ticket context.
 * @param {Object} ctx - Context about the ticket
 * @param {string} ctx.subject - Ticket subject
 * @param {string} ctx.requester_email - Requester's email address
 * @param {string} ctx.receiving_email - The email channel address that received the email (if applicable)
 * @param {number|null} ctx.department_id - Current department ID
 * @returns {Object} { department_id, assigned_agent_id } - overrides to apply (null = no change)
 */
async function evaluateRouting(ctx) {
  const result = await query(
    `SELECT * FROM routing_rules WHERE is_active = true ORDER BY sort_order, id`
  );
  const rules = result.rows;

  for (const rule of rules) {
    if (matchesCriteria(rule, ctx)) {
      const overrides = {};
      if (rule.target_department_id) overrides.department_id = rule.target_department_id;
      if (rule.target_agent_id) overrides.assigned_agent_id = rule.target_agent_id;
      if (Object.keys(overrides).length > 0) {
        console.log(`[Routing] Rule "${rule.name}" matched → dept=${overrides.department_id || '-'}, agent=${overrides.assigned_agent_id || '-'}`);
        return overrides;
      }
    }
  }

  return {}; // no rule matched
}

function matchesCriteria(rule, ctx) {
  const value = (rule.criteria_value || '').trim().toLowerCase();
  switch (rule.criteria_type) {
    case 'keyword':
      return ctx.subject && ctx.subject.toLowerCase().includes(value);

    case 'sender_email':
      return ctx.requester_email && ctx.requester_email.toLowerCase() === value;

    case 'sender_domain': {
      if (!ctx.requester_email) return false;
      const domain = ctx.requester_email.toLowerCase().split('@')[1];
      return domain === value;
    }

    case 'receiving_email':
      return ctx.receiving_email && ctx.receiving_email.toLowerCase() === value;

    case 'email_domain': {
      // Alias for sender_domain (backward compat)
      if (!ctx.requester_email) return false;
      const domain = ctx.requester_email.toLowerCase().split('@')[1];
      return domain === value;
    }

    default:
      return false;
  }
}

module.exports = { evaluateRouting };
