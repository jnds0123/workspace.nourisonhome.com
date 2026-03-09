const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { paginationMeta } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const isSuperAdmin = req.agent.role === 'super_admin';
  const deptId = req.agent.department_id || null;
  const deptClause = (!isSuperAdmin && deptId) ? `AND t.department_id = ${parseInt(deptId)}` : '';

  const result = await query(
    `SELECT q.*,
       (SELECT COUNT(*)::int FROM tickets t
        LEFT JOIN ticket_statuses ts ON ts.id = t.status_id
        WHERE
          (NOT (q.filters->>'exclude_resolved')::boolean OR ts.is_resolved = FALSE OR (q.filters->>'exclude_resolved') IS NULL)
          AND (NOT (q.filters->>'unassigned')::boolean OR t.assigned_agent_id IS NULL OR (q.filters->>'unassigned') IS NULL)
          AND (NOT (q.filters->>'assigned_to_me')::boolean OR t.assigned_agent_id = $1 OR (q.filters->>'assigned_to_me') IS NULL)
          ${deptClause}
       ) as ticket_count
     FROM ticket_queues q
     ORDER BY q.sort_order ASC, q.name ASC`,
    [req.agent.id]
  );
  res.json(result.rows);
});

const getTickets = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const pageNum = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(9999, Math.max(1, parseInt(req.query.limit) || 10));
  const offset = (pageNum - 1) * limit;

  const queueResult = await query('SELECT * FROM ticket_queues WHERE id = $1', [id]);
  if (!queueResult.rows.length) throw ApiError.notFound('Queue not found');

  const queue = queueResult.rows[0];
  const filters = queue.filters || {};

  const conditions = [];
  const params = [];
  let p = 0;

  // Department-scoped visibility
  const isSuperAdmin2 = req.agent.role === 'super_admin';
  const deptId2 = req.agent.department_id || null;
  if (!isSuperAdmin2 && deptId2) {
    conditions.push(`t.department_id = $${++p}`);
    params.push(deptId2);
  }

  if (filters.exclude_resolved) {
    conditions.push(`ts.is_resolved = FALSE`);
  }
  if (filters.unassigned) {
    conditions.push(`t.assigned_agent_id IS NULL`);
  }
  if (filters.assigned_to_me) {
    conditions.push(`t.assigned_agent_id = $${++p}`);
    params.push(req.agent.id);
  }
  if (filters.urgency_names && filters.urgency_names.length) {
    const placeholders = filters.urgency_names.map(() => `$${++p}`).join(',');
    conditions.push(`ul.name IN (${placeholders})`);
    params.push(...filters.urgency_names);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*)::int as total FROM tickets t
     LEFT JOIN ticket_statuses ts ON ts.id = t.status_id
     LEFT JOIN urgency_levels ul ON ul.id = t.urgency_id
     ${where}`,
    params
  );
  const total = countResult.rows[0].total;

  params.push(limit, offset);
  const ticketResult = await query(
    `SELECT t.id, t.ticket_number, t.subject, t.created_at, t.updated_at,
            t.requester_name,
            ts.name as status_name, ts.color as status_color,
            ul.name as urgency_name, ul.color as urgency_color,
            a.display_name as assigned_agent_name
     FROM tickets t
     LEFT JOIN ticket_statuses ts ON ts.id = t.status_id
     LEFT JOIN urgency_levels ul ON ul.id = t.urgency_id
     LEFT JOIN agents a ON a.id = t.assigned_agent_id
     ${where}
     ORDER BY t.updated_at DESC
     LIMIT $${++p} OFFSET $${++p}`,
    params
  );

  res.json({
    data: ticketResult.rows,
    meta: paginationMeta(total, pageNum, limit),
  });
});

const create = asyncHandler(async (req, res) => {
  const { name, description, filters = {}, sort_order = 0 } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');

  const result = await query(
    `INSERT INTO ticket_queues (name, description, filters, sort_order)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [name, description, JSON.stringify(filters), sort_order]
  );
  res.status(201).json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, filters, sort_order } = req.body;

  const queueResult = await query('SELECT * FROM ticket_queues WHERE id = $1', [id]);
  if (!queueResult.rows.length) throw ApiError.notFound('Queue not found');

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (filters !== undefined) { setClauses.push(`filters = $${++p}`); params.push(JSON.stringify(filters)); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE ticket_queues SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  res.json(result.rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const queueResult = await query('SELECT * FROM ticket_queues WHERE id = $1', [id]);
  if (!queueResult.rows.length) throw ApiError.notFound('Queue not found');
  if (queueResult.rows[0].is_system) throw ApiError.badRequest('System queues cannot be deleted');

  await query('DELETE FROM ticket_queues WHERE id = $1', [id]);
  res.status(204).end();
});

module.exports = { list, getTickets, create, update, remove };
