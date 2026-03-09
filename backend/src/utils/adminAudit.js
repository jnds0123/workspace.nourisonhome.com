const { query } = require('../config/database');

/**
 * Log an admin action to the audit log.
 * @param {Object} opts
 * @param {number} opts.agentId - The agent performing the action
 * @param {string} opts.action - e.g. 'Created', 'Updated', 'Deleted'
 * @param {string} opts.entityType - e.g. 'Agent', 'Department', 'SLA Policy'
 * @param {string|number} [opts.entityId] - ID of the entity
 * @param {string} [opts.targetLabel] - Human-readable label e.g. "Critical - 1h Response"
 * @param {Object} [opts.details] - Extra JSON details (old/new values)
 * @param {string} [opts.ip] - Client IP address
 */
async function logAdminAction({ agentId, action, entityType, entityId, targetLabel, details, ip }) {
  try {
    await query(
      `INSERT INTO admin_audit_log (agent_id, action, entity_type, entity_id, target_label, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [agentId, action, entityType, entityId || null, targetLabel || null, details ? JSON.stringify(details) : null, ip || null]
    );
  } catch (err) {
    console.error('[AdminAudit] Failed to log action:', err.message);
  }
}

module.exports = { logAdminAction };
