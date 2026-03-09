const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

// ── Projects CRUD ──

const listProjects = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { status } = req.query;
  const agentId = req.agent.id;

  const conditions = [
    `(p.visibility = 'public' OR pm.agent_id IS NOT NULL)`,
    `p.status != 'archived'`,
  ];
  const params = [agentId];
  let p = 1;

  if (status) {
    conditions.push(`p.status = $${++p}`);
    params.push(status);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const countResult = await query(
    `SELECT COUNT(DISTINCT p.id)::int AS total
     FROM projects p
     LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.agent_id = $1
     ${where}`,
    params
  );
  const total = countResult.rows[0].total;

  params.push(limit, offset);
  const result = await query(
    `SELECT p.*,
            (SELECT COUNT(*)::int FROM project_members m WHERE m.project_id = p.id) AS member_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS task_count
     FROM projects p
     LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.agent_id = $1
     ${where}
     ORDER BY p.updated_at DESC
     LIMIT $${++p} OFFSET $${++p}`,
    params
  );

  res.json({ data: result.rows, meta: paginationMeta(total, page, limit) });
});

const createProject = asyncHandler(async (req, res) => {
  const { name, description, visibility = 'private', color } = req.body;
  if (!name || !name.trim()) throw ApiError.badRequest('Project name is required');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const projResult = await client.query(
      `INSERT INTO projects (name, description, visibility, color, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), description || null, visibility, color || null, req.agent.id]
    );
    const project = projResult.rows[0];

    // Add creator as owner
    await client.query(
      `INSERT INTO project_members (project_id, agent_id, role) VALUES ($1, $2, 'owner')`,
      [project.id, req.agent.id]
    );

    // Create default sections
    const defaults = ['To Do', 'In Progress', 'Done'];
    for (let i = 0; i < defaults.length; i++) {
      await client.query(
        `INSERT INTO project_sections (project_id, name, sort_order) VALUES ($1, $2, $3)`,
        [project.id, defaults[i], i]
      );
    }

    await client.query('COMMIT');

    // Return project with counts
    project.member_count = 1;
    project.task_count = 0;
    res.status(201).json(project);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const getProject = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT p.*,
            (SELECT COUNT(*)::int FROM project_members m WHERE m.project_id = p.id) AS member_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS task_count
     FROM projects p
     WHERE p.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Project not found');

  const project = result.rows[0];

  // Fetch sections
  const sectionsResult = await query(
    `SELECT * FROM project_sections WHERE project_id = $1 ORDER BY sort_order ASC`,
    [id]
  );
  project.sections = sectionsResult.rows;

  res.json(project);
});

const updateProject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, visibility, color, status } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name.trim()); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (visibility !== undefined) { setClauses.push(`visibility = $${++p}`); params.push(visibility); }
  if (color !== undefined) { setClauses.push(`color = $${++p}`); params.push(color); }
  if (status !== undefined) { setClauses.push(`status = $${++p}`); params.push(status); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE projects SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Project not found');
  res.json(result.rows[0]);
});

const deleteProject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `UPDATE projects SET status = 'archived', updated_at = NOW() WHERE id = $1 AND status != 'archived' RETURNING id`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Project not found');
  res.status(204).end();
});

// ── Members ──

const listMembers = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT pm.*, a.display_name, a.email, a.avatar_url
     FROM project_members pm
     JOIN agents a ON a.id = pm.agent_id
     WHERE pm.project_id = $1
     ORDER BY pm.created_at ASC`,
    [id]
  );
  res.json(result.rows);
});

const addMember = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { agent_id, role = 'member' } = req.body;
  if (!agent_id) throw ApiError.badRequest('agent_id is required');

  // Verify project exists
  const proj = await query('SELECT id FROM projects WHERE id = $1', [id]);
  if (!proj.rows.length) throw ApiError.notFound('Project not found');

  // Check duplicate
  const existing = await query(
    'SELECT id FROM project_members WHERE project_id = $1 AND agent_id = $2',
    [id, agent_id]
  );
  if (existing.rows.length) throw ApiError.conflict('Agent is already a member of this project');

  const result = await query(
    `INSERT INTO project_members (project_id, agent_id, role) VALUES ($1, $2, $3) RETURNING *`,
    [id, agent_id, role]
  );

  // Return with agent info
  const member = await query(
    `SELECT pm.*, a.display_name, a.email, a.avatar_url
     FROM project_members pm
     JOIN agents a ON a.id = pm.agent_id
     WHERE pm.id = $1`,
    [result.rows[0].id]
  );
  res.status(201).json(member.rows[0]);
});

const updateMember = asyncHandler(async (req, res) => {
  const { id, agentId } = req.params;
  const { role } = req.body;
  if (!role) throw ApiError.badRequest('role is required');

  const result = await query(
    `UPDATE project_members SET role = $1 WHERE project_id = $2 AND agent_id = $3 RETURNING *`,
    [role, id, agentId]
  );
  if (!result.rows.length) throw ApiError.notFound('Member not found');
  res.json(result.rows[0]);
});

const removeMember = asyncHandler(async (req, res) => {
  const { id, agentId } = req.params;
  const result = await query(
    'DELETE FROM project_members WHERE project_id = $1 AND agent_id = $2 RETURNING id',
    [id, agentId]
  );
  if (!result.rows.length) throw ApiError.notFound('Member not found');
  res.status(204).end();
});

// ── Sections ──

const listSections = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    'SELECT * FROM project_sections WHERE project_id = $1 ORDER BY sort_order ASC',
    [id]
  );
  res.json(result.rows);
});

const createSection = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, color } = req.body;
  if (!name || !name.trim()) throw ApiError.badRequest('Section name is required');

  // Get next sort_order
  const maxResult = await query(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM project_sections WHERE project_id = $1',
    [id]
  );
  const sortOrder = maxResult.rows[0].next_order;

  const result = await query(
    `INSERT INTO project_sections (project_id, name, color, sort_order) VALUES ($1, $2, $3, $4) RETURNING *`,
    [id, name.trim(), color || null, sortOrder]
  );
  res.status(201).json(result.rows[0]);
});

const updateSection = asyncHandler(async (req, res) => {
  const { id, sid } = req.params;
  const { name, color, sort_order } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name.trim()); }
  if (color !== undefined) { setClauses.push(`color = $${++p}`); params.push(color); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id, sid);
  const result = await query(
    `UPDATE project_sections SET ${setClauses.join(', ')} WHERE project_id = $${++p} AND id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Section not found');
  res.json(result.rows[0]);
});

const deleteSection = asyncHandler(async (req, res) => {
  const { id, sid } = req.params;
  const result = await query(
    'DELETE FROM project_sections WHERE project_id = $1 AND id = $2 RETURNING id',
    [id, sid]
  );
  if (!result.rows.length) throw ApiError.notFound('Section not found');
  res.status(204).end();
});

// ── Tasks CRUD ──

const listTasks = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { section_id, status, assigned_to, priority, q } = req.query;

  const conditions = ['t.project_id = $1'];
  const params = [id];
  let p = 1;

  if (section_id) { conditions.push(`t.section_id = $${++p}`); params.push(section_id); }
  if (status) { conditions.push(`t.status = $${++p}`); params.push(status); }
  if (assigned_to) { conditions.push(`t.assigned_to = $${++p}`); params.push(assigned_to); }
  if (priority) { conditions.push(`t.priority = $${++p}`); params.push(priority); }
  if (q) { conditions.push(`t.title ILIKE $${++p}`); params.push(`%${q}%`); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const result = await query(
    `SELECT t.*,
            a.display_name AS assignee_name
     FROM project_tasks t
     LEFT JOIN agents a ON a.id = t.assigned_to
     ${where}
     ORDER BY t.sort_order ASC, t.created_at ASC`,
    params
  );
  res.json(result.rows);
});

const createTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    section_id, title, description, assigned_to, priority = 'medium',
    due_date, sort_order = 0, status = 'open',
  } = req.body;
  if (!title || !title.trim()) throw ApiError.badRequest('Task title is required');
  if (!section_id) throw ApiError.badRequest('section_id is required');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO project_tasks
         (project_id, section_id, title, description, assigned_to, priority, due_date, sort_order, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [id, section_id, title.trim(), description || null, assigned_to || null, priority, due_date || null, sort_order, status, req.agent.id]
    );
    const task = result.rows[0];

    // Log activity
    await client.query(
      `INSERT INTO project_activity (project_id, task_id, agent_id, action, details)
       VALUES ($1, $2, $3, 'task_created', $4)`,
      [id, task.id, req.agent.id, JSON.stringify({ title: task.title })]
    );

    await client.query('COMMIT');
    res.status(201).json(task);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const getTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;

  const result = await query(
    `SELECT t.*,
            a.display_name AS assignee_name,
            c.display_name AS creator_name,
            (SELECT COUNT(*)::int FROM project_task_subtasks s WHERE s.task_id = t.id) AS subtask_count,
            (SELECT COUNT(*)::int FROM project_task_comments cm WHERE cm.task_id = t.id) AS comment_count,
            (SELECT COUNT(*)::int FROM project_task_attachments att WHERE att.task_id = t.id) AS attachment_count
     FROM project_tasks t
     LEFT JOIN agents a ON a.id = t.assigned_to
     LEFT JOIN agents c ON c.id = t.created_by
     WHERE t.project_id = $1 AND t.id = $2`,
    [id, tid]
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');

  const task = result.rows[0];

  // Fetch subtasks
  const subtasksResult = await query(
    `SELECT * FROM project_task_subtasks WHERE task_id = $1 ORDER BY sort_order ASC, created_at ASC`,
    [tid]
  );
  task.subtasks = subtasksResult.rows;

  res.json(task);
});

const updateTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;
  const { title, description, section_id, assigned_to, priority, due_date, sort_order, status } = req.body;

  // Fetch current state for activity logging
  const current = await query('SELECT * FROM project_tasks WHERE project_id = $1 AND id = $2', [id, tid]);
  if (!current.rows.length) throw ApiError.notFound('Task not found');
  const old = current.rows[0];

  const setClauses = [];
  const params = [];
  let p = 0;

  if (title !== undefined) { setClauses.push(`title = $${++p}`); params.push(title.trim()); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (section_id !== undefined) { setClauses.push(`section_id = $${++p}`); params.push(section_id); }
  if (assigned_to !== undefined) { setClauses.push(`assigned_to = $${++p}`); params.push(assigned_to || null); }
  if (priority !== undefined) { setClauses.push(`priority = $${++p}`); params.push(priority); }
  if (due_date !== undefined) { setClauses.push(`due_date = $${++p}`); params.push(due_date || null); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }
  if (status !== undefined) { setClauses.push(`status = $${++p}`); params.push(status); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    params.push(id, tid);
    const result = await client.query(
      `UPDATE project_tasks SET ${setClauses.join(', ')}, updated_at = NOW()
       WHERE project_id = $${++p} AND id = $${++p} RETURNING *`,
      params
    );

    // Log field changes
    const changes = {};
    if (title !== undefined && title !== old.title) changes.title = { from: old.title, to: title };
    if (status !== undefined && status !== old.status) changes.status = { from: old.status, to: status };
    if (priority !== undefined && priority !== old.priority) changes.priority = { from: old.priority, to: priority };
    if (assigned_to !== undefined && assigned_to !== old.assigned_to) changes.assigned_to = { from: old.assigned_to, to: assigned_to };
    if (section_id !== undefined && section_id !== old.section_id) changes.section_id = { from: old.section_id, to: section_id };

    if (Object.keys(changes).length) {
      await client.query(
        `INSERT INTO project_activity (project_id, task_id, agent_id, action, details)
         VALUES ($1, $2, $3, 'task_updated', $4)`,
        [id, tid, req.agent.id, JSON.stringify(changes)]
      );
    }

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const deleteTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;
  const result = await query(
    'DELETE FROM project_tasks WHERE project_id = $1 AND id = $2 RETURNING id',
    [id, tid]
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');
  res.status(204).end();
});

const moveTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;
  const { section_id, sort_order } = req.body;

  if (section_id === undefined && sort_order === undefined) {
    throw ApiError.badRequest('section_id or sort_order is required');
  }

  const setClauses = [];
  const params = [];
  let p = 0;

  if (section_id !== undefined) { setClauses.push(`section_id = $${++p}`); params.push(section_id); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

  params.push(id, tid);
  const result = await query(
    `UPDATE project_tasks SET ${setClauses.join(', ')}, updated_at = NOW()
     WHERE project_id = $${++p} AND id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');
  res.json(result.rows[0]);
});

// ── Comments ──

const listComments = asyncHandler(async (req, res) => {
  const { tid } = req.params;
  const result = await query(
    `SELECT c.*, a.display_name AS agent_name, a.avatar_url
     FROM project_task_comments c
     JOIN agents a ON a.id = c.agent_id
     WHERE c.task_id = $1
     ORDER BY c.created_at ASC`,
    [tid]
  );
  res.json(result.rows);
});

const createComment = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;
  const { body } = req.body;
  if (!body || !body.trim()) throw ApiError.badRequest('Comment body is required');

  // Verify task exists in project
  const task = await query('SELECT id FROM project_tasks WHERE project_id = $1 AND id = $2', [id, tid]);
  if (!task.rows.length) throw ApiError.notFound('Task not found');

  const result = await query(
    `INSERT INTO project_task_comments (task_id, agent_id, body) VALUES ($1, $2, $3) RETURNING *`,
    [tid, req.agent.id, body.trim()]
  );

  // Return with agent info
  const comment = await query(
    `SELECT c.*, a.display_name AS agent_name, a.avatar_url
     FROM project_task_comments c
     JOIN agents a ON a.id = c.agent_id
     WHERE c.id = $1`,
    [result.rows[0].id]
  );
  res.status(201).json(comment.rows[0]);
});

const deleteComment = asyncHandler(async (req, res) => {
  const { cid } = req.params;
  const result = await query(
    'DELETE FROM project_task_comments WHERE id = $1 RETURNING id',
    [cid]
  );
  if (!result.rows.length) throw ApiError.notFound('Comment not found');
  res.status(204).end();
});

// ── Activity ──

const listActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page, limit, offset } = parsePagination(req.query);

  const countResult = await query(
    'SELECT COUNT(*)::int AS total FROM project_activity WHERE project_id = $1',
    [id]
  );
  const total = countResult.rows[0].total;

  const result = await query(
    `SELECT pa.*, a.display_name AS agent_name, a.avatar_url
     FROM project_activity pa
     LEFT JOIN agents a ON a.id = pa.agent_id
     WHERE pa.project_id = $1
     ORDER BY pa.created_at DESC
     LIMIT $2 OFFSET $3`,
    [id, limit, offset]
  );

  res.json({ data: result.rows, meta: paginationMeta(total, page, limit) });
});

module.exports = {
  listProjects,
  createProject,
  getProject,
  updateProject,
  deleteProject,
  listMembers,
  addMember,
  updateMember,
  removeMember,
  listSections,
  createSection,
  updateSection,
  deleteSection,
  listTasks,
  createTask,
  getTask,
  updateTask,
  deleteTask,
  moveTask,
  listComments,
  createComment,
  deleteComment,
  listActivity,
};
