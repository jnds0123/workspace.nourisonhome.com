const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const path = require('path');
const fs = require('fs');

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');

const list = asyncHandler(async (req, res) => {
  const { mine, completed } = req.query;
  const params = [];
  const conditions = [];

  if (mine === 'true') {
    conditions.push(`t.assigned_to_agent_id = $${params.length + 1}`);
    params.push(req.agent.id);
  }
  if (completed === 'false') {
    conditions.push(`t.is_completed = FALSE`);
  } else if (completed === 'true') {
    conditions.push(`t.is_completed = TRUE`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT t.*,
            a.display_name as assigned_to_name,
            c.display_name as created_by_name,
            tk.ticket_number, tk.subject as ticket_subject,
            tk.requester_name, tk.requester_email,
            d.name as department_name
     FROM tasks t
     LEFT JOIN agents a ON a.id = t.assigned_to_agent_id
     LEFT JOIN agents c ON c.id = t.created_by_agent_id
     LEFT JOIN tickets tk ON tk.id = t.ticket_id
     LEFT JOIN departments d ON d.id = t.department_id
     ${where}
     ORDER BY t.is_completed ASC, t.due_date ASC NULLS LAST, t.created_at DESC`,
    params
  );
  res.json(result.rows);
});

const create = asyncHandler(async (req, res) => {
  const { title, description, ticket_id, assigned_to_agent_id, due_date, department_id } = req.body;
  if (!title) throw ApiError.badRequest('Title is required');

  const result = await query(
    `INSERT INTO tasks (title, description, ticket_id, assigned_to_agent_id, created_by_agent_id, due_date, department_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [title, description || null, ticket_id || null, assigned_to_agent_id || null, req.agent.id, due_date || null, department_id || null]
  );
  res.status(201).json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, description, assigned_to_agent_id, due_date, is_completed } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (title !== undefined) { setClauses.push(`title = $${++p}`); params.push(title); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (assigned_to_agent_id !== undefined) { setClauses.push(`assigned_to_agent_id = $${++p}`); params.push(assigned_to_agent_id || null); }
  if (due_date !== undefined) { setClauses.push(`due_date = $${++p}`); params.push(due_date || null); }
  if (is_completed !== undefined) {
    setClauses.push(`is_completed = $${++p}`); params.push(is_completed);
    setClauses.push(`completed_at = $${++p}`); params.push(is_completed ? new Date() : null);
  }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE tasks SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');
  res.json(result.rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM tasks WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Task not found');
  res.status(204).end();
});

// ── Notes ──

const listNotes = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const result = await query(
    `SELECT n.*, a.display_name as agent_name
     FROM task_notes n
     LEFT JOIN agents a ON a.id = n.agent_id
     WHERE n.task_id = $1
     ORDER BY n.created_at DESC`,
    [taskId]
  );
  res.json(result.rows);
});

const createNote = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { body } = req.body;
  if (!body || !body.trim()) throw ApiError.badRequest('Note body is required');

  const result = await query(
    `INSERT INTO task_notes (task_id, agent_id, body) VALUES ($1, $2, $3) RETURNING *`,
    [taskId, req.agent.id, body.trim()]
  );
  // fetch with agent name
  const note = await query(
    `SELECT n.*, a.display_name as agent_name FROM task_notes n LEFT JOIN agents a ON a.id = n.agent_id WHERE n.id = $1`,
    [result.rows[0].id]
  );
  res.status(201).json(note.rows[0]);
});

const deleteNote = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  const result = await query('DELETE FROM task_notes WHERE id = $1 RETURNING id', [noteId]);
  if (!result.rows.length) throw ApiError.notFound('Note not found');
  res.status(204).end();
});

// ── Attachments ──

const listAttachments = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const result = await query(
    `SELECT ta.*, a.display_name as uploaded_by_name
     FROM task_attachments ta
     LEFT JOIN agents a ON a.id = ta.uploaded_by
     WHERE ta.task_id = $1
     ORDER BY ta.created_at DESC`,
    [taskId]
  );
  res.json(result.rows);
});

const uploadAttachments = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  if (!req.files || !req.files.length) throw ApiError.badRequest('No files provided');

  // verify task exists
  const task = await query('SELECT id FROM tasks WHERE id = $1', [taskId]);
  if (!task.rows.length) throw ApiError.notFound('Task not found');

  const inserted = [];
  for (const file of req.files) {
    const result = await query(
      `INSERT INTO task_attachments (task_id, filename, original_filename, mimetype, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [taskId, file.filename, file.originalname, file.mimetype, file.size, req.agent.id]
    );
    inserted.push(result.rows[0]);
  }
  res.status(201).json(inserted);
});

const deleteAttachment = asyncHandler(async (req, res) => {
  const { attId } = req.params;
  const result = await query('DELETE FROM task_attachments WHERE id = $1 RETURNING filename', [attId]);
  if (!result.rows.length) throw ApiError.notFound('Attachment not found');

  // remove file from disk
  const filePath = path.join(uploadDir, result.rows[0].filename);
  fs.unlink(filePath, () => {});

  res.status(204).end();
});

module.exports = { list, create, update, remove, listNotes, createNote, deleteNote, listAttachments, uploadAttachments, deleteAttachment };
