const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// ── Projects CRUD ──

const listProjects = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (status) {
    conditions.push(`p.status = $${++p}`);
    params.push(status);
  } else {
    conditions.push(`p.status != 'archived'`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT p.*,
            o.display_name AS owner_name,
            (SELECT COUNT(*)::int FROM project_members m WHERE m.project_id = p.id) AS member_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS task_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_count
     FROM projects p
     LEFT JOIN agents o ON o.id = p.owner_agent_id
     ${where}
     ORDER BY p.updated_at DESC`,
    params
  );
  res.json(result.rows);
});

const createProject = asyncHandler(async (req, res) => {
  const { name, description, visibility = 'team', color, owner_agent_id, department_id, start_date, due_date } = req.body;
  if (!name || !name.trim()) throw ApiError.badRequest('Project name is required');

  const ownerId = owner_agent_id || req.agent.id;
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const projResult = await client.query(
      `INSERT INTO projects (name, description, visibility, color, owner_agent_id, department_id, start_date, due_date, created_by_agent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [name.trim(), description || null, visibility, color || '#3b82f6', ownerId, department_id || null, start_date || null, due_date || null, req.agent.id]
    );
    const project = projResult.rows[0];

    await client.query(
      `INSERT INTO project_members (project_id, agent_id, role) VALUES ($1, $2, 'owner')`,
      [project.id, req.agent.id]
    );

    const defaults = ['To Do', 'In Progress', 'Done'];
    for (let i = 0; i < defaults.length; i++) {
      await client.query(
        `INSERT INTO project_sections (project_id, name, sort_order) VALUES ($1, $2, $3)`,
        [project.id, defaults[i], i]
      );
    }

    await client.query(
      `INSERT INTO project_activity (project_id, agent_id, action, metadata)
       VALUES ($1, $2, 'project_created', $3)`,
      [project.id, req.agent.id, JSON.stringify({ name: project.name })]
    );

    await client.query('COMMIT');

    project.member_count = 1;
    project.task_count = 0;
    project.done_count = 0;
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
            o.display_name AS owner_name,
            (SELECT COUNT(*)::int FROM project_members m WHERE m.project_id = p.id) AS member_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS task_count,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_count
     FROM projects p
     LEFT JOIN agents o ON o.id = p.owner_agent_id
     WHERE p.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Project not found');

  const project = result.rows[0];

  const [sections, members, labels] = await Promise.all([
    query('SELECT * FROM project_sections WHERE project_id = $1 ORDER BY sort_order ASC', [id]),
    query(
      `SELECT pm.*, a.display_name FROM project_members pm
       JOIN agents a ON a.id = pm.agent_id
       WHERE pm.project_id = $1 ORDER BY pm.created_at ASC`,
      [id]
    ),
    query('SELECT * FROM project_labels WHERE project_id = $1 ORDER BY name ASC', [id]),
  ]);

  project.sections = sections.rows;
  project.members = members.rows;
  project.labels = labels.rows;

  res.json(project);
});

const updateProject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, visibility, color, status, owner_agent_id, department_id, start_date, due_date } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name.trim()); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (visibility !== undefined) { setClauses.push(`visibility = $${++p}`); params.push(visibility); }
  if (color !== undefined) { setClauses.push(`color = $${++p}`); params.push(color); }
  if (status !== undefined) { setClauses.push(`status = $${++p}`); params.push(status); }
  if (owner_agent_id !== undefined) { setClauses.push(`owner_agent_id = $${++p}`); params.push(owner_agent_id); }
  if (department_id !== undefined) { setClauses.push(`department_id = $${++p}`); params.push(department_id || null); }
  if (start_date !== undefined) { setClauses.push(`start_date = $${++p}`); params.push(start_date || null); }
  if (due_date !== undefined) { setClauses.push(`due_date = $${++p}`); params.push(due_date || null); }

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
    `SELECT pm.*, a.display_name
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

  const existing = await query(
    'SELECT id FROM project_members WHERE project_id = $1 AND agent_id = $2',
    [id, agent_id]
  );
  if (existing.rows.length) throw ApiError.conflict('Agent is already a member');

  const result = await query(
    `INSERT INTO project_members (project_id, agent_id, role) VALUES ($1, $2, $3) RETURNING *`,
    [id, agent_id, role]
  );

  const member = await query(
    `SELECT pm.*, a.display_name FROM project_members pm
     JOIN agents a ON a.id = pm.agent_id WHERE pm.id = $1`,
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

  const maxResult = await query(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM project_sections WHERE project_id = $1',
    [id]
  );

  const result = await query(
    `INSERT INTO project_sections (project_id, name, color, sort_order) VALUES ($1, $2, $3, $4) RETURNING *`,
    [id, name.trim(), color || null, maxResult.rows[0].next_order]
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

// ── Tasks ──

const listTasks = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { section_id, status, assigned_to, priority } = req.query;

  const conditions = ['t.project_id = $1'];
  const params = [id];
  let p = 1;

  if (section_id) { conditions.push(`t.section_id = $${++p}`); params.push(section_id); }
  if (status) { conditions.push(`t.status = $${++p}`); params.push(status); }
  if (assigned_to) { conditions.push(`t.assigned_to_agent_id = $${++p}`); params.push(assigned_to); }
  if (priority) { conditions.push(`t.priority = $${++p}`); params.push(priority); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const result = await query(
    `SELECT t.*,
            a.display_name AS assignee_name,
            c.display_name AS creator_name,
            s.name AS section_name,
            (SELECT COUNT(*)::int FROM project_tasks sub WHERE sub.parent_task_id = t.id) AS subtask_count,
            (SELECT COUNT(*)::int FROM project_tasks sub WHERE sub.parent_task_id = t.id AND sub.status = 'done') AS subtask_done_count
     FROM project_tasks t
     LEFT JOIN agents a ON a.id = t.assigned_to_agent_id
     LEFT JOIN agents c ON c.id = t.created_by_agent_id
     LEFT JOIN project_sections s ON s.id = t.section_id
     ${where}
     ORDER BY t.sort_order ASC, t.created_at ASC`,
    params
  );
  res.json(result.rows);
});

const createTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    section_id, title, description, assigned_to_agent_id, priority = 'medium',
    due_date, start_date, sort_order = 0, status = 'todo', parent_task_id,
    estimated_hours, is_milestone,
  } = req.body;
  if (!title || !title.trim()) throw ApiError.badRequest('Task title is required');

  const result = await query(
    `INSERT INTO project_tasks
       (project_id, section_id, parent_task_id, title, description, assigned_to_agent_id,
        priority, due_date, start_date, sort_order, status, created_by_agent_id,
        estimated_hours, is_milestone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
    [id, section_id || null, parent_task_id || null, title.trim(), description || null,
     assigned_to_agent_id || null, priority, due_date || null, start_date || null,
     sort_order, status, req.agent.id, estimated_hours || null, is_milestone || false]
  );
  const task = result.rows[0];

  await query(
    `INSERT INTO project_activity (project_id, task_id, agent_id, action, metadata)
     VALUES ($1, $2, $3, 'task_created', $4)`,
    [id, task.id, req.agent.id, JSON.stringify({ title: task.title })]
  );

  res.status(201).json(task);
});

const getTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;

  const result = await query(
    `SELECT t.*,
            a.display_name AS assignee_name,
            c.display_name AS creator_name,
            s.name AS section_name
     FROM project_tasks t
     LEFT JOIN agents a ON a.id = t.assigned_to_agent_id
     LEFT JOIN agents c ON c.id = t.created_by_agent_id
     LEFT JOIN project_sections s ON s.id = t.section_id
     WHERE t.project_id = $1 AND t.id = $2`,
    [id, tid]
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');

  const task = result.rows[0];

  const [subtasks, comments] = await Promise.all([
    query(
      `SELECT t.*, a.display_name AS assignee_name
       FROM project_tasks t
       LEFT JOIN agents a ON a.id = t.assigned_to_agent_id
       WHERE t.parent_task_id = $1 ORDER BY t.sort_order ASC`,
      [tid]
    ),
    query(
      `SELECT c.*, a.display_name AS agent_name
       FROM project_task_comments c
       LEFT JOIN agents a ON a.id = c.agent_id
       WHERE c.task_id = $1 ORDER BY c.created_at ASC`,
      [tid]
    ),
  ]);

  task.subtasks = subtasks.rows;
  task.comments = comments.rows;

  res.json(task);
});

const updateTask = asyncHandler(async (req, res) => {
  const { id, tid } = req.params;
  const { title, description, section_id, assigned_to_agent_id, priority, due_date, start_date, sort_order, status, estimated_hours, is_milestone } = req.body;

  const current = await query('SELECT * FROM project_tasks WHERE project_id = $1 AND id = $2', [id, tid]);
  if (!current.rows.length) throw ApiError.notFound('Task not found');

  const setClauses = [];
  const params = [];
  let p = 0;

  if (title !== undefined) { setClauses.push(`title = $${++p}`); params.push(title.trim()); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (section_id !== undefined) { setClauses.push(`section_id = $${++p}`); params.push(section_id); }
  if (assigned_to_agent_id !== undefined) { setClauses.push(`assigned_to_agent_id = $${++p}`); params.push(assigned_to_agent_id || null); }
  if (priority !== undefined) { setClauses.push(`priority = $${++p}`); params.push(priority); }
  if (due_date !== undefined) { setClauses.push(`due_date = $${++p}`); params.push(due_date || null); }
  if (start_date !== undefined) { setClauses.push(`start_date = $${++p}`); params.push(start_date || null); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }
  if (estimated_hours !== undefined) { setClauses.push(`estimated_hours = $${++p}`); params.push(estimated_hours); }
  if (is_milestone !== undefined) { setClauses.push(`is_milestone = $${++p}`); params.push(is_milestone); }
  if (status !== undefined) {
    setClauses.push(`status = $${++p}`); params.push(status);
    if (status === 'done') {
      setClauses.push(`completed_at = $${++p}`); params.push(new Date());
    } else {
      setClauses.push(`completed_at = $${++p}`); params.push(null);
    }
  }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id, tid);
  const result = await query(
    `UPDATE project_tasks SET ${setClauses.join(', ')}, updated_at = NOW()
     WHERE project_id = $${++p} AND id = $${++p} RETURNING *`,
    params
  );

  const old = current.rows[0];
  const updated = result.rows[0];
  const trackedFields = ['title', 'status', 'priority', 'assigned_to_agent_id', 'section_id', 'due_date'];
  for (const field of trackedFields) {
    if (req.body[field] !== undefined && String(old[field] ?? '') !== String(updated[field] ?? '')) {
      await query(
        `INSERT INTO project_activity (project_id, task_id, agent_id, action, field_name, old_value, new_value)
         VALUES ($1, $2, $3, 'task_updated', $4, $5, $6)`,
        [id, tid, req.agent.id, field, String(old[field] ?? ''), String(updated[field] ?? '')]
      );
    }
  }

  res.json(updated);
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
    `SELECT c.*, a.display_name AS agent_name
     FROM project_task_comments c
     LEFT JOIN agents a ON a.id = c.agent_id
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

  const task = await query('SELECT id FROM project_tasks WHERE project_id = $1 AND id = $2', [id, tid]);
  if (!task.rows.length) throw ApiError.notFound('Task not found');

  const result = await query(
    `INSERT INTO project_task_comments (task_id, agent_id, body) VALUES ($1, $2, $3) RETURNING *`,
    [tid, req.agent.id, body.trim()]
  );

  const comment = await query(
    `SELECT c.*, a.display_name AS agent_name
     FROM project_task_comments c
     LEFT JOIN agents a ON a.id = c.agent_id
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
  const result = await query(
    `SELECT pa.*, a.display_name AS agent_name
     FROM project_activity pa
     LEFT JOIN agents a ON a.id = pa.agent_id
     WHERE pa.project_id = $1
     ORDER BY pa.created_at DESC
     LIMIT 100`,
    [id]
  );
  res.json(result.rows);
});

module.exports = {
  listProjects, createProject, getProject, updateProject, deleteProject,
  listMembers, addMember, updateMember, removeMember,
  listSections, createSection, updateSection, deleteSection,
  listTasks, createTask, getTask, updateTask, deleteTask, moveTask,
  listComments, createComment, deleteComment,
  listActivity,
};
