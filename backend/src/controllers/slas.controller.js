const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT sp.*,
            ul.name as urgency_name, ul.color as urgency_color,
            d.name as department_name
     FROM sla_policies sp
     LEFT JOIN urgency_levels ul ON ul.id = sp.urgency_id
     LEFT JOIN departments d ON d.id = sp.department_id
     ORDER BY sp.name ASC`
  );
  res.json(result.rows);
});

const getTicketSla = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  const result = await query(
    `SELECT st.*, sp.name as policy_name,
            sp.response_time_hours, sp.resolution_time_hours
     FROM sla_ticket_tracking st
     JOIN sla_policies sp ON sp.id = st.sla_policy_id
     WHERE st.ticket_id = $1`,
    [ticketId]
  );
  if (!result.rows.length) return res.json(null);
  res.json(result.rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, description, response_time_hours, resolution_time_hours, urgency_id, department_id } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');

  const result = await query(
    `INSERT INTO sla_policies (name, description, response_time_hours, resolution_time_hours, urgency_id, department_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [name, description, response_time_hours || null, resolution_time_hours || null, urgency_id || null, department_id || null]
  );
  res.status(201).json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, response_time_hours, resolution_time_hours, urgency_id, department_id, is_active } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (response_time_hours !== undefined) { setClauses.push(`response_time_hours = $${++p}`); params.push(response_time_hours); }
  if (resolution_time_hours !== undefined) { setClauses.push(`resolution_time_hours = $${++p}`); params.push(resolution_time_hours); }
  if (urgency_id !== undefined) { setClauses.push(`urgency_id = $${++p}`); params.push(urgency_id || null); }
  if (department_id !== undefined) { setClauses.push(`department_id = $${++p}`); params.push(department_id || null); }
  if (is_active !== undefined) { setClauses.push(`is_active = $${++p}`); params.push(is_active); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE sla_policies SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('SLA policy not found');
  res.json(result.rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM sla_policies WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('SLA policy not found');
  res.status(204).end();
});

module.exports = { list, getTicketSla, create, update, remove };
