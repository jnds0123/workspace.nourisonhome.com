const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listCategories = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT c.*, COUNT(a.id)::int as article_count
     FROM kb_categories c
     LEFT JOIN kb_articles a ON a.category_id = c.id AND a.is_published = TRUE
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  res.json(result.rows);
});

const listArticles = asyncHandler(async (req, res) => {
  const { category_id, q, published_only } = req.query;
  const params = [];
  const conditions = [];

  if (category_id) {
    conditions.push(`a.category_id = $${params.length + 1}`);
    params.push(category_id);
  }
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(a.title ILIKE $${params.length} OR a.content ILIKE $${params.length})`);
  }
  if (published_only === 'true') {
    conditions.push(`a.is_published = TRUE`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT a.id, a.title, a.slug, a.is_published, a.view_count, a.created_at, a.updated_at,
            c.name as category_name,
            ag.display_name as author_name
     FROM kb_articles a
     LEFT JOIN kb_categories c ON c.id = a.category_id
     LEFT JOIN agents ag ON ag.id = a.author_agent_id
     ${where}
     ORDER BY a.title ASC`,
    params
  );
  res.json(result.rows);
});

const getArticle = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT a.*,
            c.name as category_name,
            ag.display_name as author_name
     FROM kb_articles a
     LEFT JOIN kb_categories c ON c.id = a.category_id
     LEFT JOIN agents ag ON ag.id = a.author_agent_id
     WHERE a.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Article not found');

  // Increment view count
  await query('UPDATE kb_articles SET view_count = view_count + 1 WHERE id = $1', [id]);

  res.json(result.rows[0]);
});

const createCategory = asyncHandler(async (req, res) => {
  const { name, description, sort_order = 0 } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const result = await query(
    `INSERT INTO kb_categories (name, slug, description, sort_order) VALUES ($1, $2, $3, $4) RETURNING *`,
    [name, slug, description, sort_order]
  );
  res.status(201).json(result.rows[0]);
});

const updateCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, sort_order } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;
  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');
  params.push(id);
  const result = await query(
    `UPDATE kb_categories SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Category not found');
  res.json(result.rows[0]);
});

const removeCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM kb_categories WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Category not found');
  res.status(204).end();
});

const createArticle = asyncHandler(async (req, res) => {
  const { title, content, category_id, is_published = false } = req.body;
  if (!title || !content) throw ApiError.badRequest('Title and content are required');

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now();
  const result = await query(
    `INSERT INTO kb_articles (title, slug, content, category_id, is_published, author_agent_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [title, slug, content, category_id || null, is_published, req.agent.id]
  );
  res.status(201).json(result.rows[0]);
});

const updateArticle = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, content, category_id, is_published } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;
  if (title !== undefined) { setClauses.push(`title = $${++p}`); params.push(title); }
  if (content !== undefined) { setClauses.push(`content = $${++p}`); params.push(content); }
  if (category_id !== undefined) { setClauses.push(`category_id = $${++p}`); params.push(category_id || null); }
  if (is_published !== undefined) { setClauses.push(`is_published = $${++p}`); params.push(is_published); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');
  params.push(id);
  const result = await query(
    `UPDATE kb_articles SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Article not found');
  res.json(result.rows[0]);
});

const removeArticle = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM kb_articles WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Article not found');
  res.status(204).end();
});

module.exports = {
  listCategories, listArticles, getArticle,
  createCategory, updateCategory, removeCategory,
  createArticle, updateArticle, removeArticle
};
