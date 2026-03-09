const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT r.*,
            COUNT(DISTINCT c.id)::int as condition_count,
            COUNT(DISTINCT a.id)::int as action_count
     FROM automation_rules r
     LEFT JOIN automation_conditions c ON c.rule_id = r.id
     LEFT JOIN automation_actions a ON a.rule_id = r.id
     GROUP BY r.id
     ORDER BY r.sort_order ASC, r.name ASC`
  );
  res.json(result.rows);
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const rule = await query('SELECT * FROM automation_rules WHERE id = $1', [id]);
  if (!rule.rows.length) throw ApiError.notFound('Automation rule not found');

  const conditions = await query(
    'SELECT * FROM automation_conditions WHERE rule_id = $1 ORDER BY sort_order ASC',
    [id]
  );
  const actions = await query(
    'SELECT * FROM automation_actions WHERE rule_id = $1 ORDER BY sort_order ASC',
    [id]
  );

  res.json({ ...rule.rows[0], conditions: conditions.rows, actions: actions.rows });
});

const create = asyncHandler(async (req, res) => {
  const { name, description, trigger_event, condition_match = 'all', conditions = [], actions = [] } = req.body;
  if (!name) throw ApiError.badRequest('Name is required');
  if (!trigger_event) throw ApiError.badRequest('Trigger event is required');
  if (!['ticket_created', 'ticket_updated'].includes(trigger_event)) {
    throw ApiError.badRequest('Invalid trigger_event. Use ticket_created or ticket_updated');
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const ruleResult = await client.query(
      `INSERT INTO automation_rules (name, description, trigger_event, condition_match)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description, trigger_event, condition_match]
    );
    const rule = ruleResult.rows[0];

    for (let i = 0; i < conditions.length; i++) {
      const { field, operator, value } = conditions[i];
      await client.query(
        `INSERT INTO automation_conditions (rule_id, field, operator, value, sort_order)
         VALUES ($1, $2, $3, $4, $5)`,
        [rule.id, field, operator, value || null, i]
      );
    }

    for (let i = 0; i < actions.length; i++) {
      const { action_type, action_value } = actions[i];
      await client.query(
        `INSERT INTO automation_actions (rule_id, action_type, action_value, sort_order)
         VALUES ($1, $2, $3, $4)`,
        [rule.id, action_type, JSON.stringify(action_value), i]
      );
    }

    await client.query('COMMIT');

    const full = await query('SELECT * FROM automation_rules WHERE id = $1', [rule.id]);
    const fullConds = await query('SELECT * FROM automation_conditions WHERE rule_id = $1 ORDER BY sort_order', [rule.id]);
    const fullActs = await query('SELECT * FROM automation_actions WHERE rule_id = $1 ORDER BY sort_order', [rule.id]);
    res.status(201).json({ ...full.rows[0], conditions: fullConds.rows, actions: fullActs.rows });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, trigger_event, condition_match, is_active, sort_order, conditions, actions } = req.body;

  const existing = await query('SELECT * FROM automation_rules WHERE id = $1', [id]);
  if (!existing.rows.length) throw ApiError.notFound('Automation rule not found');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const setClauses = [];
    const params = [];
    let p = 0;
    if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
    if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
    if (trigger_event !== undefined) { setClauses.push(`trigger_event = $${++p}`); params.push(trigger_event); }
    if (condition_match !== undefined) { setClauses.push(`condition_match = $${++p}`); params.push(condition_match); }
    if (is_active !== undefined) { setClauses.push(`is_active = $${++p}`); params.push(is_active); }
    if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

    if (setClauses.length) {
      params.push(id);
      await client.query(`UPDATE automation_rules SET ${setClauses.join(', ')} WHERE id = $${++p}`, params);
    }

    if (conditions !== undefined) {
      await client.query('DELETE FROM automation_conditions WHERE rule_id = $1', [id]);
      for (let i = 0; i < conditions.length; i++) {
        const { field, operator, value } = conditions[i];
        await client.query(
          `INSERT INTO automation_conditions (rule_id, field, operator, value, sort_order) VALUES ($1, $2, $3, $4, $5)`,
          [id, field, operator, value || null, i]
        );
      }
    }

    if (actions !== undefined) {
      await client.query('DELETE FROM automation_actions WHERE rule_id = $1', [id]);
      for (let i = 0; i < actions.length; i++) {
        const { action_type, action_value } = actions[i];
        await client.query(
          `INSERT INTO automation_actions (rule_id, action_type, action_value, sort_order) VALUES ($1, $2, $3, $4)`,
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

  const rule = await query('SELECT * FROM automation_rules WHERE id = $1', [id]);
  const conds = await query('SELECT * FROM automation_conditions WHERE rule_id = $1 ORDER BY sort_order', [id]);
  const acts = await query('SELECT * FROM automation_actions WHERE rule_id = $1 ORDER BY sort_order', [id]);
  res.json({ ...rule.rows[0], conditions: conds.rows, actions: acts.rows });
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM automation_rules WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Automation rule not found');
  res.status(204).end();
});

const toggle = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `UPDATE automation_rules SET is_active = NOT is_active WHERE id = $1 RETURNING *`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Automation rule not found');
  res.json(result.rows[0]);
});

module.exports = { list, getOne, create, update, remove, toggle };
