const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT er.*,
            a.display_name as escalate_to_agent_name,
            d.name as escalate_to_department_name
     FROM escalation_rules er
     LEFT JOIN agents a ON a.id = er.escalate_to_agent_id
     LEFT JOIN departments d ON d.id = er.escalate_to_department_id
     ORDER BY er.sort_order ASC, er.name ASC`
  );
  res.json(result.rows);
});

const create = asyncHandler(async (req, res) => {
  const { name, trigger_type, trigger_duration_minutes, escalate_to_agent_id, escalate_to_department_id, send_email, notify_email } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');
  if (!trigger_type) throw ApiError.badRequest('Trigger type is required');

  const result = await query(
    `INSERT INTO escalation_rules (name, trigger_type, trigger_duration_minutes, escalate_to_agent_id, escalate_to_department_id, send_email, notify_email)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [name, trigger_type, trigger_duration_minutes || null, escalate_to_agent_id || null, escalate_to_department_id || null, send_email !== false, notify_email || null]
  );
  res.status(201).json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, trigger_type, trigger_duration_minutes, escalate_to_agent_id, escalate_to_department_id, send_email, notify_email, is_active } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (trigger_type !== undefined) { setClauses.push(`trigger_type = $${++p}`); params.push(trigger_type); }
  if (trigger_duration_minutes !== undefined) { setClauses.push(`trigger_duration_minutes = $${++p}`); params.push(trigger_duration_minutes || null); }
  if (escalate_to_agent_id !== undefined) { setClauses.push(`escalate_to_agent_id = $${++p}`); params.push(escalate_to_agent_id || null); }
  if (escalate_to_department_id !== undefined) { setClauses.push(`escalate_to_department_id = $${++p}`); params.push(escalate_to_department_id || null); }
  if (send_email !== undefined) { setClauses.push(`send_email = $${++p}`); params.push(send_email); }
  if (notify_email !== undefined) { setClauses.push(`notify_email = $${++p}`); params.push(notify_email || null); }
  if (is_active !== undefined) { setClauses.push(`is_active = $${++p}`); params.push(is_active); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE escalation_rules SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Escalation rule not found');
  res.json(result.rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM escalation_rules WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Escalation rule not found');
  res.status(204).end();
});

const toggle = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `UPDATE escalation_rules SET is_active = NOT is_active WHERE id = $1 RETURNING *`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Escalation rule not found');
  res.json(result.rows[0]);
});

module.exports = { list, create, update, remove, toggle };
