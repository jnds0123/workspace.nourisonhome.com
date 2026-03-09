const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT m.*,
            COUNT(ma.id)::int as action_count,
            a.display_name as created_by_name
     FROM macros m
     LEFT JOIN macro_actions ma ON ma.macro_id = m.id
     LEFT JOIN agents a ON a.id = m.created_by_agent_id
     WHERE m.is_shared = TRUE OR m.created_by_agent_id = $1
     GROUP BY m.id, a.display_name
     ORDER BY m.name ASC`,
    [req.agent.id]
  );
  res.json(result.rows);
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const macro = await query('SELECT * FROM macros WHERE id = $1', [id]);
  if (!macro.rows.length) throw ApiError.notFound('Macro not found');

  const actions = await query(
    'SELECT * FROM macro_actions WHERE macro_id = $1 ORDER BY sort_order ASC',
    [id]
  );
  res.json({ ...macro.rows[0], actions: actions.rows });
});

const create = asyncHandler(async (req, res) => {
  const { name, description, is_shared = true, actions = [] } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const macroResult = await client.query(
      `INSERT INTO macros (name, description, is_shared, created_by_agent_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description, is_shared, req.agent.id]
    );
    const macro = macroResult.rows[0];

    for (let i = 0; i < actions.length; i++) {
      const { action_type, action_value } = actions[i];
      await client.query(
        `INSERT INTO macro_actions (macro_id, action_type, action_value, sort_order)
         VALUES ($1, $2, $3, $4)`,
        [macro.id, action_type, JSON.stringify(action_value), i]
      );
    }

    await client.query('COMMIT');
    const full = await query('SELECT * FROM macro_actions WHERE macro_id = $1 ORDER BY sort_order ASC', [macro.id]);
    res.status(201).json({ ...macro, actions: full.rows });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, is_shared, actions } = req.body;

  const existing = await query('SELECT * FROM macros WHERE id = $1', [id]);
  if (!existing.rows.length) throw ApiError.notFound('Macro not found');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const setClauses = [];
    const params = [];
    let p = 0;
    if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
    if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
    if (is_shared !== undefined) { setClauses.push(`is_shared = $${++p}`); params.push(is_shared); }

    if (setClauses.length) {
      params.push(id);
      await client.query(
        `UPDATE macros SET ${setClauses.join(', ')} WHERE id = $${++p}`,
        params
      );
    }

    if (actions !== undefined) {
      await client.query('DELETE FROM macro_actions WHERE macro_id = $1', [id]);
      for (let i = 0; i < actions.length; i++) {
        const { action_type, action_value } = actions[i];
        await client.query(
          `INSERT INTO macro_actions (macro_id, action_type, action_value, sort_order)
           VALUES ($1, $2, $3, $4)`,
          [id, action_type, JSON.stringify(action_value), i]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const macro = await query('SELECT * FROM macros WHERE id = $1', [id]);
  const fullActions = await query('SELECT * FROM macro_actions WHERE macro_id = $1 ORDER BY sort_order ASC', [id]);
  res.json({ ...macro.rows[0], actions: fullActions.rows });
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM macros WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Macro not found');
  res.status(204).end();
});

const apply = asyncHandler(async (req, res) => {
  const { id, ticketId } = req.params;

  const macroResult = await query(
    'SELECT * FROM macro_actions WHERE macro_id = $1 ORDER BY sort_order ASC',
    [id]
  );
  if (!macroResult.rows.length) {
    const check = await query('SELECT id FROM macros WHERE id = $1', [id]);
    if (!check.rows.length) throw ApiError.notFound('Macro not found');
  }

  const ticket = await query('SELECT * FROM tickets WHERE id = $1', [ticketId]);
  if (!ticket.rows.length) throw ApiError.notFound('Ticket not found');

  const actions = macroResult.rows;
  const applied = [];
  const client = await getClient();

  try {
    await client.query('BEGIN');

    for (const action of actions) {
      const val = action.action_value;
      switch (action.action_type) {
        case 'set_status':
          await client.query(
            `UPDATE tickets SET status_id = $1, updated_at = NOW() WHERE id = $2`,
            [val.id, ticketId]
          );
          await client.query(
            `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value)
             VALUES ($1, $2, 'updated', 'status_id', $3)`,
            [ticketId, req.agent.id, String(val.id)]
          );
          applied.push('Status updated');
          break;
        case 'set_urgency':
          await client.query(
            `UPDATE tickets SET urgency_id = $1, updated_at = NOW() WHERE id = $2`,
            [val.id, ticketId]
          );
          applied.push('Urgency updated');
          break;
        case 'assign_agent':
          await client.query(
            `UPDATE tickets SET assigned_agent_id = $1, updated_at = NOW() WHERE id = $2`,
            [val.id, ticketId]
          );
          await client.query(
            `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value)
             VALUES ($1, $2, 'updated', 'assigned_agent_id', $3)`,
            [ticketId, req.agent.id, String(val.id)]
          );
          applied.push('Agent assigned');
          break;
        case 'assign_department':
          await client.query(
            `UPDATE tickets SET department_id = $1, updated_at = NOW() WHERE id = $2`,
            [val.id, ticketId]
          );
          applied.push('Department assigned');
          break;
        case 'add_label':
          await client.query(
            `INSERT INTO ticket_labels (ticket_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [ticketId, val.id]
          );
          applied.push('Label added');
          break;
        case 'remove_label':
          await client.query(
            `DELETE FROM ticket_labels WHERE ticket_id = $1 AND label_id = $2`,
            [ticketId, val.id]
          );
          applied.push('Label removed');
          break;
        case 'send_reply':
          await client.query(
            `INSERT INTO ticket_messages (ticket_id, agent_id, body, is_internal)
             VALUES ($1, $2, $3, FALSE)`,
            [ticketId, req.agent.id, val.text]
          );
          applied.push('Reply sent');
          break;
        case 'add_note':
          await client.query(
            `INSERT INTO ticket_messages (ticket_id, agent_id, body, is_internal)
             VALUES ($1, $2, $3, TRUE)`,
            [ticketId, req.agent.id, val.text]
          );
          applied.push('Note added');
          break;
      }
    }

    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, new_value)
       VALUES ($1, $2, 'macro_applied', 'macro_id', $3)`,
      [ticketId, req.agent.id, String(id)]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({ applied });
});

module.exports = { list, getOne, create, update, remove, apply };
