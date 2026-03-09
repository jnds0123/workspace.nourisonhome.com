const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// Convert a ticket into a task
const ticketToTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { department_id, assigned_to_agent_id } = req.body;

  const ticket = await query(
    `SELECT t.*, d.name as department_name FROM tickets t LEFT JOIN departments d ON d.id = t.department_id WHERE t.id = $1`,
    [id]
  );
  if (!ticket.rows.length) throw ApiError.notFound('Ticket not found');
  const tk = ticket.rows[0];

  const targetDeptId = department_id || tk.department_id;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const taskTitle = `Converted from Ticket #${tk.ticket_number} by ${req.agent.display_name}`;

    const result = await client.query(
      `INSERT INTO tasks (title, description, department_id, assigned_to_agent_id, created_by_agent_id, ticket_id, converted_from_ticket_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        taskTitle,
        tk.description,
        targetDeptId,
        assigned_to_agent_id || tk.assigned_agent_id,
        req.agent.id,
        tk.id,
        tk.id,
      ]
    );

    // Audit log on ticket
    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, metadata)
       VALUES ($1, $2, 'converted_to_task', $3)`,
      [tk.id, req.agent.id, JSON.stringify({ task_id: result.rows[0].id, department_id: targetDeptId })]
    );

    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// Convert a task into a ticket
const taskToTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { department_id, assigned_agent_id, urgency_id, status_id } = req.body;

  const task = await query('SELECT * FROM tasks WHERE id = $1', [id]);
  if (!task.rows.length) throw ApiError.notFound('Task not found');
  const tk = task.rows[0];

  const targetDeptId = department_id || tk.department_id;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const defaultStatus = await client.query("SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1");
    const defaultUrgency = await client.query("SELECT id FROM urgency_levels WHERE name = 'Medium' LIMIT 1");

    const ticketSubject = `Converted from Task #${tk.id} by ${req.agent.display_name}`;

    const result = await client.query(
      `INSERT INTO tickets (subject, description, department_id, assigned_agent_id, status_id, urgency_id, created_by_agent_id, converted_from_task_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        ticketSubject,
        tk.description,
        targetDeptId,
        assigned_agent_id || tk.assigned_to_agent_id,
        status_id || defaultStatus.rows[0]?.id,
        urgency_id || defaultUrgency.rows[0]?.id,
        req.agent.id,
        tk.id,
      ]
    );

    // Link task to the new ticket
    await client.query('UPDATE tasks SET ticket_id = $1 WHERE id = $2', [result.rows[0].id, tk.id]);

    // Audit on the new ticket
    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, metadata)
       VALUES ($1, $2, 'converted_from_task', $3)`,
      [result.rows[0].id, req.agent.id, JSON.stringify({ task_id: tk.id })]
    );

    await client.query('COMMIT');

    // Return enriched ticket
    const enriched = await query(
      `SELECT t.*, ts.name as status_name, ul.name as urgency_name
       FROM tickets t
       JOIN ticket_statuses ts ON ts.id = t.status_id
       JOIN urgency_levels ul ON ul.id = t.urgency_id
       WHERE t.id = $1`,
      [result.rows[0].id]
    );
    res.status(201).json(enriched.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// Transfer ticket to another department
const transferTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { department_id } = req.body;
  if (!department_id) throw ApiError.badRequest('department_id is required');

  const existing = await query('SELECT department_id FROM tickets WHERE id = $1', [id]);
  if (!existing.rows.length) throw ApiError.notFound('Ticket not found');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    await client.query(
      'UPDATE tickets SET department_id = $1, assigned_agent_id = NULL, updated_at = NOW() WHERE id = $2',
      [department_id, id]
    );

    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, old_value, new_value)
       VALUES ($1, $2, 'transferred', 'department_id', $3, $4)`,
      [id, req.agent.id, String(existing.rows[0].department_id), String(department_id)]
    );

    await client.query('COMMIT');

    const updated = await query(
      `SELECT t.*, ts.name as status_name, ts.color as status_color,
              ul.name as urgency_name, ul.color as urgency_color,
              a.display_name as assigned_agent_name, d.name as department_name
       FROM tickets t
       JOIN ticket_statuses ts ON ts.id = t.status_id
       JOIN urgency_levels ul ON ul.id = t.urgency_id
       LEFT JOIN agents a ON a.id = t.assigned_agent_id
       LEFT JOIN departments d ON d.id = t.department_id
       WHERE t.id = $1`,
      [id]
    );
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// Transfer task to another department
const transferTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { department_id } = req.body;
  if (!department_id) throw ApiError.badRequest('department_id is required');

  const result = await query(
    'UPDATE tasks SET department_id = $1, assigned_to_agent_id = NULL, updated_at = NOW() WHERE id = $2 RETURNING *',
    [department_id, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Task not found');
  res.json(result.rows[0]);
});

// Public departments list (for bridge modals)
const listDepartments = asyncHandler(async (req, res) => {
  const result = await query('SELECT id, name FROM departments ORDER BY name');
  res.json(result.rows);
});

module.exports = { ticketToTask, taskToTicket, transferTicket, transferTask, listDepartments };
