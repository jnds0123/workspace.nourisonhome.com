const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const { q } = req.query;
  const params = [];
  let where = 'WHERE (s.is_shared = TRUE OR s.created_by_agent_id = $1)';
  params.push(req.agent.id);

  if (q) {
    params.push(`%${q}%`);
    where += ` AND (s.title ILIKE $${params.length} OR s.shortcode ILIKE $${params.length})`;
  }

  const result = await query(
    `SELECT s.*, a.display_name as created_by_name
     FROM snippets s
     LEFT JOIN agents a ON a.id = s.created_by_agent_id
     ${where}
     ORDER BY s.title ASC`,
    params
  );
  res.json(result.rows);
});

const create = asyncHandler(async (req, res) => {
  const { title, shortcode, body, is_shared = true } = req.body;
  if (!title || !body) throw ApiError.badRequest('Title and body are required');

  const result = await query(
    `INSERT INTO snippets (title, shortcode, body, is_shared, created_by_agent_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [title, shortcode || null, body, is_shared, req.agent.id]
  );
  res.status(201).json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, shortcode, body, is_shared } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (title !== undefined) { setClauses.push(`title = $${++p}`); params.push(title); }
  if (shortcode !== undefined) { setClauses.push(`shortcode = $${++p}`); params.push(shortcode || null); }
  if (body !== undefined) { setClauses.push(`body = $${++p}`); params.push(body); }
  if (is_shared !== undefined) { setClauses.push(`is_shared = $${++p}`); params.push(is_shared); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE snippets SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Snippet not found');
  res.json(result.rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM snippets WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Snippet not found');
  res.status(204).end();
});

module.exports = { list, create, update, remove };
