const { query, getClient } = require('../config/database');

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ─── Extensions ──────────────────────────────────────────────────────────────

const listExtensions = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const params = [];
  let where = '';
  if (search) {
    params.push(`%${search}%`);
    where = `WHERE e.extension ILIKE $1 OR e.display_name ILIKE $1 OR a.display_name ILIKE $1`;
  }
  const result = await query(
    `SELECT e.*, a.display_name AS agent_name
     FROM pbx_extensions e
     LEFT JOIN agents a ON a.id = e.agent_id
     ${where}
     ORDER BY e.extension ASC`,
    params
  );
  res.json(result.rows);
});

const getExtension = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT e.*, a.display_name AS agent_name
     FROM pbx_extensions e
     LEFT JOIN agents a ON a.id = e.agent_id
     WHERE e.id = $1`,
    [id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Extension not found' });
  res.json(result.rows[0]);
});

const createExtension = asyncHandler(async (req, res) => {
  const {
    extension, password, agent_id, display_name, context, transport,
    codec_prefs, max_registrations, voicemail_enabled, voicemail_pin,
    call_recording, caller_id_name, caller_id_number, enabled, notes
  } = req.body;
  const result = await query(
    `INSERT INTO pbx_extensions
       (extension, password, agent_id, display_name, context, transport,
        codec_prefs, max_registrations, voicemail_enabled, voicemail_pin,
        call_recording, caller_id_name, caller_id_number, enabled, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING *`,
    [extension, password, agent_id, display_name, context || 'default',
     transport || 'udp', codec_prefs, max_registrations || 1,
     voicemail_enabled ?? false, voicemail_pin, call_recording ?? false,
     caller_id_name, caller_id_number, enabled ?? true, notes]
  );
  res.status(201).json(result.rows[0]);
});

const updateExtension = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const allowed = [
    'extension', 'password', 'agent_id', 'display_name', 'context', 'transport',
    'codec_prefs', 'max_registrations', 'voicemail_enabled', 'voicemail_pin',
    'call_recording', 'caller_id_name', 'caller_id_number', 'enabled', 'notes'
  ];
  const sets = [];
  const params = [];
  let p = 0;
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      sets.push(`${key} = $${++p}`);
      params.push(req.body[key]);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
  sets.push(`updated_at = NOW()`);
  params.push(id);
  const result = await query(
    `UPDATE pbx_extensions SET ${sets.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Extension not found' });
  res.json(result.rows[0]);
});

const deleteExtension = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM pbx_extensions WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Extension not found' });
  res.json({ message: 'Extension deleted' });
});

// ─── Ring Groups ─────────────────────────────────────────────────────────────

const listRingGroups = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT rg.*,
       (SELECT COUNT(*)::int FROM pbx_ring_group_members m WHERE m.ring_group_id = rg.id) AS member_count
     FROM pbx_ring_groups rg
     ORDER BY rg.name ASC`
  );
  res.json(result.rows);
});

const getRingGroup = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const groupResult = await query('SELECT * FROM pbx_ring_groups WHERE id = $1', [id]);
  if (!groupResult.rows.length) return res.status(404).json({ error: 'Ring group not found' });

  const members = await query(
    `SELECT m.*, e.extension, e.display_name AS extension_name
     FROM pbx_ring_group_members m
     LEFT JOIN pbx_extensions e ON e.id = m.extension_id
     WHERE m.ring_group_id = $1
     ORDER BY m.sort_order ASC`,
    [id]
  );
  res.json({ ...groupResult.rows[0], members: members.rows });
});

const createRingGroup = asyncHandler(async (req, res) => {
  const {
    name, extension, strategy, ring_timeout, caller_id_type, caller_id_name,
    caller_id_number, timeout_destination_type, timeout_destination, enabled,
    description, members
  } = req.body;
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const groupResult = await client.query(
      `INSERT INTO pbx_ring_groups
         (name, extension, strategy, ring_timeout, caller_id_type, caller_id_name,
          caller_id_number, timeout_destination_type, timeout_destination, enabled, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [name, extension, strategy || 'simultaneous', ring_timeout || 30,
       caller_id_type, caller_id_name, caller_id_number,
       timeout_destination_type, timeout_destination, enabled ?? true, description]
    );
    const group = groupResult.rows[0];
    if (members && members.length) {
      for (const m of members) {
        await client.query(
          `INSERT INTO pbx_ring_group_members (ring_group_id, extension_id, delay_secs, sort_order)
           VALUES ($1, $2, $3, $4)`,
          [group.id, m.extension_id, m.delay_secs || 0, m.sort_order || 0]
        );
      }
    }
    await client.query('COMMIT');
    res.status(201).json(group);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const updateRingGroup = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { members, ...fields } = req.body;
  const allowed = [
    'name', 'extension', 'strategy', 'ring_timeout', 'caller_id_type',
    'caller_id_name', 'caller_id_number', 'timeout_destination_type',
    'timeout_destination', 'enabled', 'description'
  ];
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const sets = [];
    const params = [];
    let p = 0;
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        sets.push(`${key} = $${++p}`);
        params.push(fields[key]);
      }
    }
    if (sets.length) {
      params.push(id);
      const result = await client.query(
        `UPDATE pbx_ring_groups SET ${sets.join(', ')} WHERE id = $${++p} RETURNING *`,
        params
      );
      if (!result.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Ring group not found' });
      }
    }
    if (members !== undefined) {
      await client.query('DELETE FROM pbx_ring_group_members WHERE ring_group_id = $1', [id]);
      for (const m of members) {
        await client.query(
          `INSERT INTO pbx_ring_group_members (ring_group_id, extension_id, delay_secs, sort_order)
           VALUES ($1, $2, $3, $4)`,
          [id, m.extension_id, m.delay_secs || 0, m.sort_order || 0]
        );
      }
    }
    await client.query('COMMIT');
    const updated = await query('SELECT * FROM pbx_ring_groups WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const deleteRingGroup = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM pbx_ring_groups WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Ring group not found' });
  res.json({ message: 'Ring group deleted' });
});

// ─── Call Queues ─────────────────────────────────────────────────────────────

const listQueues = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT q.*,
       (SELECT COUNT(*)::int FROM pbx_queue_agents qa WHERE qa.queue_id = q.id) AS agent_count
     FROM pbx_call_queues q
     ORDER BY q.name ASC`
  );
  res.json(result.rows);
});

const getQueue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const queueResult = await query('SELECT * FROM pbx_call_queues WHERE id = $1', [id]);
  if (!queueResult.rows.length) return res.status(404).json({ error: 'Queue not found' });

  const agents = await query(
    `SELECT qa.*, e.extension, e.display_name AS extension_name
     FROM pbx_queue_agents qa
     LEFT JOIN pbx_extensions e ON e.id = qa.extension_id
     WHERE qa.queue_id = $1
     ORDER BY qa.tier_level ASC, qa.tier_position ASC`,
    [id]
  );
  res.json({ ...queueResult.rows[0], agents: agents.rows });
});

const createQueue = asyncHandler(async (req, res) => {
  const {
    name, extension, strategy, moh_sound, announce_sound, announce_frequency,
    max_wait_time, max_wait_callers, tier_rules_apply, tier_rule_wait_sec,
    time_base_score, record_calls, caller_id_type, timeout_action, enabled,
    description, agents
  } = req.body;
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const queueResult = await client.query(
      `INSERT INTO pbx_call_queues
         (name, extension, strategy, moh_sound, announce_sound, announce_frequency,
          max_wait_time, max_wait_callers, tier_rules_apply, tier_rule_wait_sec,
          time_base_score, record_calls, caller_id_type, timeout_action, enabled, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING *`,
      [name, extension, strategy || 'ring_all', moh_sound, announce_sound,
       announce_frequency, max_wait_time, max_wait_callers, tier_rules_apply ?? false,
       tier_rule_wait_sec, time_base_score || 'queue', record_calls ?? false,
       caller_id_type, timeout_action, enabled ?? true, description]
    );
    const q = queueResult.rows[0];
    if (agents && agents.length) {
      for (const a of agents) {
        await client.query(
          `INSERT INTO pbx_queue_agents (queue_id, extension_id, tier_level, tier_position)
           VALUES ($1, $2, $3, $4)`,
          [q.id, a.extension_id, a.tier_level || 1, a.tier_position || 1]
        );
      }
    }
    await client.query('COMMIT');
    res.status(201).json(q);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const updateQueue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { agents, ...fields } = req.body;
  const allowed = [
    'name', 'extension', 'strategy', 'moh_sound', 'announce_sound',
    'announce_frequency', 'max_wait_time', 'max_wait_callers', 'tier_rules_apply',
    'tier_rule_wait_sec', 'time_base_score', 'record_calls', 'caller_id_type',
    'timeout_action', 'enabled', 'description'
  ];
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const sets = [];
    const params = [];
    let p = 0;
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        sets.push(`${key} = $${++p}`);
        params.push(fields[key]);
      }
    }
    if (sets.length) {
      params.push(id);
      const result = await client.query(
        `UPDATE pbx_call_queues SET ${sets.join(', ')} WHERE id = $${++p} RETURNING *`,
        params
      );
      if (!result.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Queue not found' });
      }
    }
    if (agents !== undefined) {
      await client.query('DELETE FROM pbx_queue_agents WHERE queue_id = $1', [id]);
      for (const a of agents) {
        await client.query(
          `INSERT INTO pbx_queue_agents (queue_id, extension_id, tier_level, tier_position)
           VALUES ($1, $2, $3, $4)`,
          [id, a.extension_id, a.tier_level || 1, a.tier_position || 1]
        );
      }
    }
    await client.query('COMMIT');
    const updated = await query('SELECT * FROM pbx_call_queues WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const deleteQueue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM pbx_call_queues WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Queue not found' });
  res.json({ message: 'Queue deleted' });
});

// ─── IVR Menus ───────────────────────────────────────────────────────────────

const listIVRMenus = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT iv.*,
       (SELECT COUNT(*)::int FROM pbx_ivr_options o WHERE o.ivr_menu_id = iv.id) AS option_count
     FROM pbx_ivr_menus iv
     ORDER BY iv.name ASC`
  );
  res.json(result.rows);
});

const getIVRMenu = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const menuResult = await query('SELECT * FROM pbx_ivr_menus WHERE id = $1', [id]);
  if (!menuResult.rows.length) return res.status(404).json({ error: 'IVR menu not found' });

  const options = await query(
    `SELECT * FROM pbx_ivr_options WHERE ivr_menu_id = $1 ORDER BY sort_order ASC`,
    [id]
  );
  res.json({ ...menuResult.rows[0], options: options.rows });
});

const createIVRMenu = asyncHandler(async (req, res) => {
  const {
    name, extension, greet_long, greet_short, invalid_sound, exit_sound,
    timeout, max_failures, max_timeouts, digit_len, inter_digit_timeout,
    confirm_macro, enabled, description, options
  } = req.body;
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const menuResult = await client.query(
      `INSERT INTO pbx_ivr_menus
         (name, extension, greet_long, greet_short, invalid_sound, exit_sound,
          timeout, max_failures, max_timeouts, digit_len, inter_digit_timeout,
          confirm_macro, enabled, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [name, extension, greet_long, greet_short, invalid_sound, exit_sound,
       timeout || 10000, max_failures || 3, max_timeouts || 3, digit_len || 4,
       inter_digit_timeout || 2000, confirm_macro, enabled ?? true, description]
    );
    const menu = menuResult.rows[0];
    if (options && options.length) {
      for (const o of options) {
        await client.query(
          `INSERT INTO pbx_ivr_options (ivr_menu_id, digits, action, destination, label, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [menu.id, o.digits, o.action, o.destination, o.label, o.sort_order || 0]
        );
      }
    }
    await client.query('COMMIT');
    res.status(201).json(menu);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const updateIVRMenu = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { options, ...fields } = req.body;
  const allowed = [
    'name', 'extension', 'greet_long', 'greet_short', 'invalid_sound',
    'exit_sound', 'timeout', 'max_failures', 'max_timeouts', 'digit_len',
    'inter_digit_timeout', 'confirm_macro', 'enabled', 'description'
  ];
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const sets = [];
    const params = [];
    let p = 0;
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        sets.push(`${key} = $${++p}`);
        params.push(fields[key]);
      }
    }
    if (sets.length) {
      params.push(id);
      const result = await client.query(
        `UPDATE pbx_ivr_menus SET ${sets.join(', ')} WHERE id = $${++p} RETURNING *`,
        params
      );
      if (!result.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'IVR menu not found' });
      }
    }
    if (options !== undefined) {
      await client.query('DELETE FROM pbx_ivr_options WHERE ivr_menu_id = $1', [id]);
      for (const o of options) {
        await client.query(
          `INSERT INTO pbx_ivr_options (ivr_menu_id, digits, action, destination, label, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, o.digits, o.action, o.destination, o.label, o.sort_order || 0]
        );
      }
    }
    await client.query('COMMIT');
    const updated = await query('SELECT * FROM pbx_ivr_menus WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const deleteIVRMenu = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM pbx_ivr_menus WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) return res.status(404).json({ error: 'IVR menu not found' });
  res.json({ message: 'IVR menu deleted' });
});

// ─── Time Conditions ─────────────────────────────────────────────────────────

const listTimeConditions = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM pbx_time_conditions ORDER BY name ASC');
  res.json(result.rows);
});

const createTimeCondition = asyncHandler(async (req, res) => {
  const {
    name, extension, time_zone, match_action, match_destination,
    nomatch_action, nomatch_destination, conditions, enabled, description
  } = req.body;
  const result = await query(
    `INSERT INTO pbx_time_conditions
       (name, extension, time_zone, match_action, match_destination,
        nomatch_action, nomatch_destination, conditions, enabled, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [name, extension, time_zone, match_action, match_destination,
     nomatch_action, nomatch_destination, JSON.stringify(conditions || []),
     enabled ?? true, description]
  );
  res.status(201).json(result.rows[0]);
});

const updateTimeCondition = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const allowed = [
    'name', 'extension', 'time_zone', 'match_action', 'match_destination',
    'nomatch_action', 'nomatch_destination', 'conditions', 'enabled', 'description'
  ];
  const sets = [];
  const params = [];
  let p = 0;
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      sets.push(`${key} = $${++p}`);
      params.push(key === 'conditions' ? JSON.stringify(req.body[key]) : req.body[key]);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
  params.push(id);
  const result = await query(
    `UPDATE pbx_time_conditions SET ${sets.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Time condition not found' });
  res.json(result.rows[0]);
});

const deleteTimeCondition = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM pbx_time_conditions WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Time condition not found' });
  res.json({ message: 'Time condition deleted' });
});

// ─── CDR ─────────────────────────────────────────────────────────────────────

const listCDR = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
  const offset = Math.max(0, parseInt(req.query.offset) || 0);
  const { direction, agent_id, date_from, date_to, search } = req.query;

  const conditions = [];
  const params = [];
  let p = 0;

  if (direction) {
    conditions.push(`c.direction = $${++p}`);
    params.push(direction);
  }
  if (agent_id) {
    conditions.push(`c.agent_id = $${++p}`);
    params.push(agent_id);
  }
  if (date_from) {
    conditions.push(`c.start_stamp >= $${++p}`);
    params.push(date_from);
  }
  if (date_to) {
    conditions.push(`c.start_stamp <= $${++p}`);
    params.push(date_to);
  }
  if (search) {
    conditions.push(`(c.caller_id_number ILIKE $${++p} OR c.destination_number ILIKE $${p})`);
    params.push(`%${search}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM pbx_cdr c ${where}`,
    params
  );

  params.push(limit);
  params.push(offset);
  const result = await query(
    `SELECT c.*, a.display_name AS agent_name, e.extension AS ext_number
     FROM pbx_cdr c
     LEFT JOIN agents a ON a.id = c.agent_id
     LEFT JOIN pbx_extensions e ON e.id = c.extension_id
     ${where}
     ORDER BY c.start_stamp DESC
     LIMIT $${++p} OFFSET $${++p}`,
    params
  );

  res.json({ rows: result.rows, total: countResult.rows[0].total });
});

const getCDR = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const cdrResult = await query(
    `SELECT c.*, a.display_name AS agent_name, e.extension AS ext_number
     FROM pbx_cdr c
     LEFT JOIN agents a ON a.id = c.agent_id
     LEFT JOIN pbx_extensions e ON e.id = c.extension_id
     WHERE c.id = $1`,
    [id]
  );
  if (!cdrResult.rows.length) return res.status(404).json({ error: 'CDR record not found' });

  const recordings = await query(
    'SELECT * FROM pbx_recordings WHERE cdr_id = $1',
    [id]
  );
  res.json({ ...cdrResult.rows[0], recordings: recordings.rows });
});

const linkTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { ticket_id } = req.body;
  const result = await query(
    'UPDATE pbx_cdr SET ticket_id = $1 WHERE id = $2 RETURNING *',
    [ticket_id, id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'CDR record not found' });
  res.json(result.rows[0]);
});

// ─── Agent Status ────────────────────────────────────────────────────────────

const listAgentStatus = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT s.*, a.display_name AS agent_name, e.extension
     FROM pbx_agent_status s
     LEFT JOIN agents a ON a.id = s.agent_id
     LEFT JOIN pbx_extensions e ON e.id = s.extension_id
     ORDER BY a.display_name ASC`
  );
  res.json(result.rows);
});

const updateAgentStatus = asyncHandler(async (req, res) => {
  const { agent_id } = req.params;
  const allowed = ['status', 'extension_id', 'current_call_uuid', 'break_reason'];
  const sets = [];
  const params = [];
  let p = 0;
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      sets.push(`${key} = $${++p}`);
      params.push(req.body[key]);
    }
  }
  if (req.body.status !== undefined) {
    sets.push(`status_since = NOW()`);
  }
  if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
  params.push(agent_id);
  const result = await query(
    `UPDATE pbx_agent_status SET ${sets.join(', ')} WHERE agent_id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Agent status not found' });
  res.json(result.rows[0]);
});

// ─── Dashboard ───────────────────────────────────────────────────────────────

const pbxDashboard = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM pbx_extensions WHERE enabled = true) AS total_extensions,
      (SELECT COUNT(*)::int FROM pbx_agent_status WHERE status = 'on_call') AS active_calls,
      (SELECT COUNT(*)::int FROM pbx_agent_status WHERE status = 'ringing') AS queued_calls,
      (SELECT COUNT(*)::int FROM pbx_cdr WHERE start_stamp >= CURRENT_DATE) AS total_cdr_today,
      (SELECT COALESCE(ROUND(AVG(duration)), 0)::int FROM pbx_cdr WHERE start_stamp >= CURRENT_DATE AND duration > 0) AS avg_duration_today
  `);

  const byDirection = await query(
    `SELECT direction, COUNT(*)::int AS count
     FROM pbx_cdr
     WHERE start_stamp >= CURRENT_DATE
     GROUP BY direction`
  );

  const directionMap = {};
  for (const row of byDirection.rows) {
    directionMap[row.direction] = row.count;
  }

  res.json({
    ...result.rows[0],
    calls_by_direction: directionMap
  });
});

module.exports = {
  listExtensions,
  getExtension,
  createExtension,
  updateExtension,
  deleteExtension,
  listRingGroups,
  getRingGroup,
  createRingGroup,
  updateRingGroup,
  deleteRingGroup,
  listQueues,
  getQueue,
  createQueue,
  updateQueue,
  deleteQueue,
  listIVRMenus,
  getIVRMenu,
  createIVRMenu,
  updateIVRMenu,
  deleteIVRMenu,
  listTimeConditions,
  createTimeCondition,
  updateTimeCondition,
  deleteTimeCondition,
  listCDR,
  getCDR,
  linkTicket,
  listAgentStatus,
  updateAgentStatus,
  pbxDashboard,
};
