const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { logAdminAction } = require('../utils/adminAudit');

const list = asyncHandler(async (req, res) => {
  const isSuperAdmin = req.agent.role === 'super_admin';
  const deptId = req.agent.department_id || null;
  // Non-super_admin: only see agents in their own department
  const deptClause = (!isSuperAdmin && deptId) ? 'AND a.department_id = ' + parseInt(deptId) : '';

  const result = await query(
    `SELECT a.id, a.email, a.display_name, a.role, a.presence, a.last_seen_at, a.is_active,
            a.department_id, a.sip_extension, d.name as department_name,
            COALESCE(
              (SELECT json_agg(json_build_object('id', t.id, 'name', t.name))
               FROM team_members tm JOIN teams t ON t.id = tm.team_id
               WHERE tm.agent_id = a.id), '[]'
            ) AS teams
     FROM agents a
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE a.is_hidden = FALSE ${deptClause}
     ORDER BY a.display_name ASC`
  );
  res.json(result.rows);
});

const getOnline = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, display_name, email, presence, last_seen_at
     FROM agents
     WHERE presence != 'offline' AND is_active = TRUE AND is_hidden = FALSE
     ORDER BY display_name ASC`
  );
  res.json(result.rows);
});

const updatePresence = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { presence } = req.body;

  // Agents can only update their own presence (or admins can update any)
  if (parseInt(id) !== req.agent.id && !['super_admin', 'admin', 'supervisor'].includes(req.agent.role)) {
    throw ApiError.forbidden('Cannot update another agent\'s presence');
  }

  const validPresence = ['online', 'away', 'offline'];
  if (!validPresence.includes(presence)) {
    throw ApiError.badRequest('Invalid presence value');
  }

  const result = await query(
    `UPDATE agents SET presence = $1, last_seen_at = NOW(), updated_at = NOW()
     WHERE id = $2
     RETURNING id, presence, last_seen_at`,
    [presence, id]
  );

  if (!result.rows.length) throw ApiError.notFound('Agent not found');
  res.json(result.rows[0]);
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT a.id, a.email, a.display_name, a.role, a.presence, a.last_seen_at, a.is_active,
            a.sip_extension, d.name as department_name,
            COUNT(t.id) FILTER (WHERE t.status_id NOT IN (
              SELECT id FROM ticket_statuses WHERE is_resolved = TRUE
            )) as open_tickets_count
     FROM agents a
     LEFT JOIN departments d ON d.id = a.department_id
     LEFT JOIN tickets t ON t.assigned_agent_id = a.id
     WHERE a.id = $1
     GROUP BY a.id, d.name`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Agent not found');
  res.json(result.rows[0]);
});

// Admin: create agent
const create = asyncHandler(async (req, res) => {
  const { email, display_name, role = 'agent', department_id, team_ids, sip_extension } = req.body;

  const existing = await query('SELECT id FROM agents WHERE email = $1', [email.toLowerCase()]);
  if (existing.rows.length) throw ApiError.conflict('Agent with this email already exists');

  const result = await query(
    `INSERT INTO agents (email, display_name, role, department_id, sip_extension)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [email.toLowerCase(), display_name, role, department_id || null, sip_extension || null]
  );

  const agentId = result.rows[0].id;

  // Assign teams if provided
  if (team_ids?.length) {
    for (const tid of team_ids) {
      await query('INSERT INTO team_members (team_id, agent_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [tid, agentId]);
    }
  }

  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Agent', entityId: agentId, targetLabel: display_name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

// Admin: update agent
const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { display_name, role, department_id, is_active, team_ids, sip_extension } = req.body;

  const setClauses = [];
  const params = [];
  let paramCount = 0;

  if (display_name !== undefined) { setClauses.push(`display_name = $${++paramCount}`); params.push(display_name); }
  if (role !== undefined) { setClauses.push(`role = $${++paramCount}`); params.push(role); }
  if (department_id !== undefined) { setClauses.push(`department_id = $${++paramCount}`); params.push(department_id || null); }
  if (is_active !== undefined) { setClauses.push(`is_active = $${++paramCount}`); params.push(is_active); }
  if (sip_extension !== undefined) { setClauses.push(`sip_extension = $${++paramCount}`); params.push(sip_extension || null); }

  if (setClauses.length) {
    params.push(id);
    await query(
      `UPDATE agents SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++paramCount} RETURNING *`,
      params
    );
  }

  // Sync team memberships if provided
  if (team_ids !== undefined) {
    await query('DELETE FROM team_members WHERE agent_id = $1', [id]);
    for (const tid of team_ids) {
      await query('INSERT INTO team_members (team_id, agent_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [tid, id]);
    }
  }

  // Return updated agent with teams
  const result = await query(
    `SELECT a.*, d.name as department_name,
            COALESCE(
              (SELECT json_agg(json_build_object('id', t.id, 'name', t.name))
               FROM team_members tm JOIN teams t ON t.id = tm.team_id
               WHERE tm.agent_id = a.id), '[]'
            ) AS teams
     FROM agents a
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE a.id = $1`,
    [id]
  );

  if (!result.rows.length) throw ApiError.notFound('Agent not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Agent', entityId: id, targetLabel: result.rows[0].display_name, details: { role, display_name, is_active }, ip: req.ip });
  res.json(result.rows[0]);
});

// Admin: delete agent
const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT display_name FROM agents WHERE id = $1', [id]);
  const result = await query('DELETE FROM agents WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Agent not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Agent', entityId: id, targetLabel: old.rows[0]?.display_name, ip: req.ip });
  res.json({ message: 'Agent deleted' });
});

module.exports = { list, getOnline, updatePresence, getOne, create, update, remove };
