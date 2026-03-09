const fs = require('fs');
const path = require('path');
const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { logAdminAction } = require('../utils/adminAudit');

// --- Departments ---
const listDepartments = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM departments ORDER BY name');
  res.json(result.rows);
});

const createDepartment = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  const result = await query('INSERT INTO departments (name, description) VALUES ($1, $2) RETURNING *', [name, description || null]);
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Department', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description } = req.body;
  const result = await query('UPDATE departments SET name = $1, description = $2 WHERE id = $3 RETURNING *', [name, description || null, id]);
  if (!result.rows.length) throw ApiError.notFound('Department not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Department', entityId: id, targetLabel: name, ip: req.ip });
  res.json(result.rows[0]);
});

const deleteDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM departments WHERE id = $1', [id]);
  const result = await query('DELETE FROM departments WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Department not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Department', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

// --- Statuses ---
const listStatuses = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM ticket_statuses ORDER BY sort_order');
  res.json(result.rows);
});

const createStatus = asyncHandler(async (req, res) => {
  const { name, color, is_resolved = false, sort_order = 0 } = req.body;
  const result = await query(
    'INSERT INTO ticket_statuses (name, color, is_resolved, sort_order) VALUES ($1,$2,$3,$4) RETURNING *',
    [name, color, is_resolved, sort_order]
  );
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Status', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, color, is_resolved, sort_order } = req.body;
  const result = await query(
    'UPDATE ticket_statuses SET name=$1, color=$2, is_resolved=$3, sort_order=$4 WHERE id=$5 RETURNING *',
    [name, color, is_resolved, sort_order, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Status not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Status', entityId: id, targetLabel: name, ip: req.ip });
  res.json(result.rows[0]);
});

const deleteStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM ticket_statuses WHERE id = $1', [id]);
  const result = await query('DELETE FROM ticket_statuses WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Status not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Status', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

// --- Urgency ---
const listUrgency = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM urgency_levels ORDER BY sort_order');
  res.json(result.rows);
});

const createUrgency = asyncHandler(async (req, res) => {
  const { name, color, sort_order = 0 } = req.body;
  const result = await query(
    'INSERT INTO urgency_levels (name, color, sort_order) VALUES ($1,$2,$3) RETURNING *',
    [name, color, sort_order]
  );
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Urgency Level', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateUrgency = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, color, sort_order } = req.body;
  const result = await query(
    'UPDATE urgency_levels SET name=$1, color=$2, sort_order=$3 WHERE id=$4 RETURNING *',
    [name, color, sort_order, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Urgency level not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Urgency Level', entityId: id, targetLabel: name, ip: req.ip });
  res.json(result.rows[0]);
});

const deleteUrgency = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM urgency_levels WHERE id = $1', [id]);
  const result = await query('DELETE FROM urgency_levels WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Urgency level not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Urgency Level', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

// --- Labels ---
const listLabels = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM labels ORDER BY name');
  res.json(result.rows);
});

const createLabel = asyncHandler(async (req, res) => {
  const { name, color } = req.body;
  const result = await query(
    'INSERT INTO labels (name, color) VALUES ($1,$2) RETURNING *',
    [name, color]
  );
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Label', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateLabel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, color } = req.body;
  const result = await query(
    'UPDATE labels SET name=$1, color=$2 WHERE id=$3 RETURNING *',
    [name, color, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Label not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Label', entityId: id, targetLabel: name, ip: req.ip });
  res.json(result.rows[0]);
});

const deleteLabel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM labels WHERE id = $1', [id]);
  const result = await query('DELETE FROM labels WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Label not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Label', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

// --- Custom Fields ---
const listFields = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM ticket_fields WHERE is_active = TRUE ORDER BY sort_order');
  res.json(result.rows);
});

const createField = asyncHandler(async (req, res) => {
  const { name, field_key, field_type, options, is_required, sort_order } = req.body;
  const result = await query(
    `INSERT INTO ticket_fields (name, field_key, field_type, options, is_required, sort_order)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, field_key, field_type, options ? JSON.stringify(options) : null, is_required, sort_order]
  );
  res.status(201).json(result.rows[0]);
});

const updateField = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, options, is_required, is_active, sort_order } = req.body;
  const result = await query(
    `UPDATE ticket_fields SET name=$1, options=$2, is_required=$3, is_active=$4, sort_order=$5
     WHERE id=$6 RETURNING *`,
    [name, options ? JSON.stringify(options) : null, is_required, is_active, sort_order, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Field not found');
  res.json(result.rows[0]);
});

const deleteField = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('UPDATE ticket_fields SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Field not found');
  res.json({ message: 'Deactivated' });
});

// --- Teams ---
const listTeams = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT t.*, d.name AS department_name, COUNT(tm.agent_id)::int AS member_count
     FROM teams t
     LEFT JOIN team_members tm ON tm.team_id = t.id
     LEFT JOIN departments d ON d.id = t.department_id
     GROUP BY t.id, d.name
     ORDER BY t.name`
  );
  res.json(result.rows);
});

const createTeam = asyncHandler(async (req, res) => {
  const { name, description, department_id } = req.body;
  const result = await query(
    'INSERT INTO teams (name, description, department_id) VALUES ($1, $2, $3) RETURNING *',
    [name, description || null, department_id || null]
  );
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Team', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateTeam = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, department_id } = req.body;
  const result = await query(
    'UPDATE teams SET name=$1, description=$2, department_id=$3, updated_at=NOW() WHERE id=$4 RETURNING *',
    [name, description || null, department_id || null, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Team not found');
  res.json(result.rows[0]);
});

const deleteTeam = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM teams WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Team not found');
  res.json({ message: 'Deleted' });
});

// --- Permission Groups ---
const listPermissionGroups = asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM permission_groups ORDER BY name');
  res.json(result.rows);
});

const createPermissionGroup = asyncHandler(async (req, res) => {
  const { name, description, can_manage_tickets, can_manage_users, can_view_reports, can_manage_kb, can_admin } = req.body;
  const result = await query(
    `INSERT INTO permission_groups (name, description, can_manage_tickets, can_manage_users, can_view_reports, can_manage_kb, can_admin)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [name, description || null, !!can_manage_tickets, !!can_manage_users, !!can_view_reports, !!can_manage_kb, !!can_admin]
  );
  res.status(201).json(result.rows[0]);
});

const updatePermissionGroup = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, can_manage_tickets, can_manage_users, can_view_reports, can_manage_kb, can_admin } = req.body;
  const result = await query(
    `UPDATE permission_groups SET name=$1, description=$2, can_manage_tickets=$3, can_manage_users=$4,
     can_view_reports=$5, can_manage_kb=$6, can_admin=$7, updated_at=NOW()
     WHERE id=$8 RETURNING *`,
    [name, description || null, !!can_manage_tickets, !!can_manage_users, !!can_view_reports, !!can_manage_kb, !!can_admin, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Permission group not found');
  res.json(result.rows[0]);
});

const deletePermissionGroup = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM permission_groups WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Permission group not found');
  res.json({ message: 'Deleted' });
});

// --- Email Channels ---

function sanitizeChannel(channel) {
  const { imap_password_encrypted, ...safe } = channel;
  return { ...safe, has_credentials: !!(channel.imap_username && channel.imap_password_encrypted) };
}

const listEmailChannels = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT ec.*, d.name AS department_name,
      (SELECT COUNT(*) FROM tickets t
       WHERE t.source_email_channel_id = ec.id
       AND t.created_at >= CURRENT_DATE) AS tickets_today
    FROM email_channels ec
    LEFT JOIN departments d ON d.id = ec.default_department_id
    ORDER BY ec.name
  `);
  res.json(result.rows.map(sanitizeChannel));
});

const createEmailChannel = asyncHandler(async (req, res) => {
  const { name, description, email, imap_server, port, encryption, imap_username, imap_password, default_department_id, delete_after_import } = req.body;
  const { encrypt } = require('../utils/encryption');
  const encryptedPassword = imap_password ? encrypt(imap_password) : null;

  const result = await query(
    `INSERT INTO email_channels (name, description, email, imap_server, port, encryption, imap_username, imap_password_encrypted, default_department_id, delete_after_import)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [name, description || null, email, imap_server || null, port || 993, encryption || 'SSL/TLS',
     imap_username || null, encryptedPassword, default_department_id || null, !!delete_after_import]
  );

  if (imap_username) {
    const emailIngestion = require('../services/emailIngestion');
    setImmediate(() => emailIngestion.addChannel(result.rows[0].id));
  }

  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Email Channel', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(sanitizeChannel(result.rows[0]));
});

const updateEmailChannel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, email, imap_server, port, encryption, status, imap_username, imap_password, default_department_id, delete_after_import } = req.body;
  const { encrypt } = require('../utils/encryption');

  let encPasswordClause = '';
  const params = [name, description || null, email, imap_server || null, port || 993,
                  encryption || 'SSL/TLS', status || 'active', imap_username || null, default_department_id || null,
                  delete_after_import !== undefined ? !!delete_after_import : false];
  let nextParam = 11;

  if (imap_password && imap_password !== '••••••••') {
    encPasswordClause = `, imap_password_encrypted = $${nextParam}`;
    params.push(encrypt(imap_password));
    nextParam++;
  }

  params.push(id);
  const result = await query(
    `UPDATE email_channels SET name=$1, description=$2, email=$3, imap_server=$4, port=$5,
     encryption=$6, status=$7, imap_username=$8, default_department_id=$9, delete_after_import=$10${encPasswordClause}, updated_at=NOW()
     WHERE id=$${nextParam} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Email channel not found');

  // Reconnect with updated settings
  const emailIngestion = require('../services/emailIngestion');
  const ch = result.rows[0];
  if (ch.status === 'active' && ch.imap_username) {
    setImmediate(() => emailIngestion.addChannel(ch.id));
  } else {
    setImmediate(() => emailIngestion.removeChannel(parseInt(id)));
  }

  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Email Channel', entityId: id, targetLabel: name, ip: req.ip });
  res.json(sanitizeChannel(ch));
});

const deleteEmailChannel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM email_channels WHERE id = $1', [id]);
  const emailIngestion = require('../services/emailIngestion');
  await emailIngestion.removeChannel(parseInt(id));

  const result = await query('DELETE FROM email_channels WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Email channel not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Email Channel', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

const testEmailChannel = asyncHandler(async (req, res) => {
  const { imap_server, port, encryption } = req.body;
  if (!imap_server) return res.json({ ok: false, error: 'IMAP server is required' });

  const tls = require('tls');
  const net = require('net');
  const usePort = parseInt(port) || 993;
  const useTls = encryption !== 'STARTTLS';

  const result = await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      socket.destroy();
      resolve({ ok: false, error: 'Connection timed out after 10s' });
    }, 10000);

    let socket;
    const onConnect = () => {
      socket.once('data', (data) => {
        const greeting = data.toString().trim();
        clearTimeout(timeout);
        socket.destroy();
        if (greeting.startsWith('* OK')) {
          resolve({ ok: true, message: `Connected successfully: ${greeting.substring(0, 120)}` });
        } else {
          resolve({ ok: false, error: `Unexpected response: ${greeting.substring(0, 120)}` });
        }
      });
    };

    try {
      if (useTls) {
        socket = tls.connect({ host: imap_server, port: usePort, rejectUnauthorized: false }, onConnect);
      } else {
        socket = net.connect({ host: imap_server, port: usePort }, onConnect);
      }
      socket.on('error', (err) => {
        clearTimeout(timeout);
        resolve({ ok: false, error: err.message });
      });
    } catch (err) {
      clearTimeout(timeout);
      resolve({ ok: false, error: err.message });
    }
  });

  res.json(result);
});

const testImapAuth = asyncHandler(async (req, res) => {
  const { imap_server, port, encryption, imap_username, imap_password, auth_method } = req.body;
  if (!imap_username) {
    return res.json({ ok: false, error: 'Email/username is required' });
  }

  if (auth_method === 'oauth2') {
    // Test via Microsoft Graph API
    const { getOAuth2Token } = require('../utils/oauth2Token');
    let token;
    try {
      token = await getOAuth2Token();
    } catch (err) {
      return res.json({ ok: false, error: `OAuth2 token error: ${err.message}` });
    }

    const url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(imap_username)}/mailFolders/inbox?$select=totalItemCount,unreadItemCount`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return res.json({ ok: false, error: `Graph API error: ${errData.error?.message || response.statusText}` });
    }

    const folder = await response.json();
    return res.json({ ok: true, message: `Authenticated via Graph API. INBOX has ${folder.totalItemCount} messages (${folder.unreadItemCount} unread).` });
  }

  // Password-based IMAP test
  if (!imap_server) return res.json({ ok: false, error: 'IMAP server is required for password auth' });
  if (!imap_password) return res.json({ ok: false, error: 'Password is required for basic auth' });

  const { ImapFlow } = require('imapflow');
  const client = new ImapFlow({
    host: imap_server,
    port: parseInt(port) || 993,
    secure: encryption !== 'STARTTLS',
    auth: { user: imap_username, pass: imap_password },
    logger: false,
  });

  try {
    await client.connect();
    const mailbox = await client.status('INBOX', { messages: true, unseen: true });
    await client.logout();
    res.json({ ok: true, message: `Authenticated successfully. INBOX has ${mailbox.messages} messages (${mailbox.unseen} unseen).` });
  } catch (err) {
    res.json({ ok: false, error: err.authenticationFailed ? 'Authentication failed. Check credentials.' : err.message });
  }
});

// --- API Logs ---
const listApiLogs = asyncHandler(async (req, res) => {
  const { page = 1, limit = 25, search, sort = 'created_at', dir = 'desc', method, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const allowedSorts = ['id', 'method', 'status', 'created_at', 'duration_ms'];
  const sortCol = allowedSorts.includes(sort) ? sort : 'created_at';
  const sortDir = dir === 'asc' ? 'ASC' : 'DESC';

  const conditions = [];
  const params = [];
  let paramCount = 0;

  if (search) {
    conditions.push(`(url ILIKE $${++paramCount} OR request_id ILIKE $${paramCount})`);
    params.push(`%${search}%`);
  }
  if (method) {
    conditions.push(`method = $${++paramCount}`);
    params.push(method.toUpperCase());
  }
  if (status) {
    const statusMap = { '2xx': [200, 299], '3xx': [300, 399], '4xx': [400, 499], '5xx': [500, 599] };
    const range = statusMap[status];
    if (range) {
      conditions.push(`status BETWEEN $${++paramCount} AND $${++paramCount}`);
      params.push(range[0], range[1]);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(`SELECT COUNT(*) FROM api_logs ${where}`, params);
  const total = parseInt(countResult.rows[0].count);

  const dataParams = [...params, parseInt(limit), offset];
  const result = await query(
    `SELECT id, request_id, method, url, status, duration_ms, auth_mode, agent_id, ip, created_at
     FROM api_logs ${where}
     ORDER BY ${sortCol} ${sortDir}
     LIMIT $${++paramCount} OFFSET $${++paramCount}`,
    dataParams
  );

  res.json({ rows: result.rows, total });
});

// --- System Issues (Bug/Feature Tracker) ---
const listSystemIssues = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT si.*,
      r.display_name AS reported_by_name,
      a.display_name AS assigned_to_name,
      (SELECT json_agg(json_build_object(
        'id', att.id, 'filename', att.filename, 'original_filename', att.original_filename,
        'mimetype', att.mimetype, 'size_bytes', att.size_bytes
      ) ORDER BY att.created_at)
       FROM system_issue_attachments att WHERE att.issue_id = si.id) AS attachments
    FROM system_issues si
    LEFT JOIN agents r ON r.id = si.reported_by
    LEFT JOIN agents a ON a.id = si.assigned_to
    ORDER BY
      CASE si.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'deferred' THEN 2 WHEN 'resolved' THEN 3 WHEN 'closed' THEN 4 END,
      CASE si.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 END,
      si.created_at DESC
  `);
  res.json(result.rows);
});

const createSystemIssue = asyncHandler(async (req, res) => {
  const { title, description, type, priority, assigned_to } = req.body;
  if (!title) throw ApiError.badRequest('Title is required');
  const result = await query(
    `INSERT INTO system_issues (title, description, type, priority, reported_by, assigned_to)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [title, description || null, type || 'bug', priority || 'medium', req.agent?.id || null, assigned_to || null]
  );
  res.status(201).json(result.rows[0]);
});

const updateSystemIssue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, description, type, priority, status, assigned_to, resolution_notes } = req.body;

  const resolvedClause = status === 'resolved' || status === 'closed'
    ? ', resolved_at = COALESCE(resolved_at, NOW())'
    : status === 'open' || status === 'in_progress' ? ', resolved_at = NULL' : '';

  const result = await query(
    `UPDATE system_issues SET title=$1, description=$2, type=$3, priority=$4, status=$5,
     assigned_to=$6, resolution_notes=$7, updated_at=NOW()${resolvedClause}
     WHERE id=$8 RETURNING *`,
    [title, description || null, type || 'bug', priority || 'medium', status || 'open',
     assigned_to || null, resolution_notes || null, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Issue not found');
  res.json(result.rows[0]);
});

const deleteSystemIssue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM system_issues WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Issue not found');
  res.json({ message: 'Deleted' });
});

const uploadIssueAttachments = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const issue = await query('SELECT id FROM system_issues WHERE id = $1', [id]);
  if (!issue.rows.length) throw ApiError.notFound('Issue not found');
  if (!req.files || !req.files.length) throw ApiError.badRequest('No files uploaded');

  const inserted = [];
  for (const file of req.files) {
    const result = await query(
      `INSERT INTO system_issue_attachments (issue_id, filename, original_filename, mimetype, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, file.filename, file.originalname, file.mimetype, file.size, req.agent?.id || null]
    );
    inserted.push(result.rows[0]);
  }
  res.status(201).json(inserted);
});

const deleteIssueAttachment = asyncHandler(async (req, res) => {
  const { attId } = req.params;
  const result = await query('DELETE FROM system_issue_attachments WHERE id = $1 RETURNING filename', [attId]);
  if (!result.rows.length) throw ApiError.notFound('Attachment not found');
  const filePath = path.join(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'), result.rows[0].filename);
  fs.unlink(filePath, () => {});
  res.json({ message: 'Deleted' });
});

// --- Routing Rules ---
const listRoutingRules = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT r.*, d.name AS department_name, a.display_name AS agent_name
    FROM routing_rules r
    LEFT JOIN departments d ON d.id = r.target_department_id
    LEFT JOIN agents a ON a.id = r.target_agent_id
    ORDER BY r.sort_order, r.id
  `);
  res.json(result.rows);
});

const createRoutingRule = asyncHandler(async (req, res) => {
  const { name, criteria_type, criteria_value, target_department_id, target_agent_id } = req.body;
  if (!name || !criteria_type) throw ApiError.badRequest('Name and criteria type are required');
  const result = await query(
    `INSERT INTO routing_rules (name, criteria_type, criteria_value, target_department_id, target_agent_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name, criteria_type, criteria_value || '', target_department_id || null, target_agent_id || null]
  );
  logAdminAction({ agentId: req.agent.id, action: 'Created', entityType: 'Routing Rule', entityId: result.rows[0].id, targetLabel: name, ip: req.ip });
  res.status(201).json(result.rows[0]);
});

const updateRoutingRule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, criteria_type, criteria_value, target_department_id, target_agent_id, is_active, sort_order } = req.body;
  const result = await query(
    `UPDATE routing_rules SET name=$1, criteria_type=$2, criteria_value=$3,
     target_department_id=$4, target_agent_id=$5, is_active=$6, sort_order=$7, updated_at=NOW()
     WHERE id=$8 RETURNING *`,
    [name, criteria_type, criteria_value || '', target_department_id || null, target_agent_id || null,
     is_active !== undefined ? is_active : true, sort_order || 0, id]
  );
  if (!result.rows.length) throw ApiError.notFound('Rule not found');
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Routing Rule', entityId: id, targetLabel: name, ip: req.ip });
  res.json(result.rows[0]);
});

const deleteRoutingRule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const old = await query('SELECT name FROM routing_rules WHERE id = $1', [id]);
  const result = await query('DELETE FROM routing_rules WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Rule not found');
  logAdminAction({ agentId: req.agent.id, action: 'Deleted', entityType: 'Routing Rule', entityId: id, targetLabel: old.rows[0]?.name, ip: req.ip });
  res.json({ message: 'Deleted' });
});

// --- Email Channel Notifications ---
const listEmailNotifications = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT ec.id AS channel_id, ec.name AS channel_name, ec.email, ec.default_department_id,
           d.name AS department_name,
           COALESCE(json_agg(json_build_object(
             'agent_id', ecn.agent_id, 'agent_name', a.display_name,
             'notify_new_ticket', ecn.notify_new_ticket, 'notify_reply', ecn.notify_reply
           ) ORDER BY a.display_name) FILTER (WHERE ecn.agent_id IS NOT NULL), '[]') AS subscribers
    FROM email_channels ec
    LEFT JOIN departments d ON d.id = ec.default_department_id
    LEFT JOIN email_channel_notifications ecn ON ecn.channel_id = ec.id
    LEFT JOIN agents a ON a.id = ecn.agent_id
    WHERE ec.status = 'active'
    GROUP BY ec.id, ec.name, ec.email, ec.default_department_id, d.name
    ORDER BY ec.name
  `);
  res.json(result.rows);
});

const updateEmailNotifications = asyncHandler(async (req, res) => {
  const { id } = req.params; // channel_id
  const { agent_ids } = req.body; // array of agent IDs to subscribe
  if (!Array.isArray(agent_ids)) throw ApiError.badRequest('agent_ids must be an array');

  // Remove existing, re-insert
  await query('DELETE FROM email_channel_notifications WHERE channel_id = $1', [id]);
  for (const agentId of agent_ids) {
    await query(
      `INSERT INTO email_channel_notifications (channel_id, agent_id, notify_new_ticket) VALUES ($1, $2, true)`,
      [id, agentId]
    );
  }
  res.json({ message: 'Updated', count: agent_ids.length });
});

// --- Admin Audit Log ---
const listAuditLog = asyncHandler(async (req, res) => {
  const { agent_id, search, page = 1, limit = 50 } = req.query;
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];

  if (agent_id) {
    params.push(agent_id);
    conditions.push(`l.agent_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(l.action ILIKE $${params.length} OR l.entity_type ILIKE $${params.length} OR l.target_label ILIKE $${params.length})`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const countResult = await query(`SELECT COUNT(*) FROM admin_audit_log l ${where}`, params.slice(0, -2));
  const total = parseInt(countResult.rows[0].count, 10);

  const result = await query(
    `SELECT l.*, a.display_name as agent_name
     FROM admin_audit_log l
     LEFT JOIN agents a ON a.id = l.agent_id
     ${where}
     ORDER BY l.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ data: result.rows, meta: { total, page: +page, totalPages: Math.ceil(total / limit) } });
});

module.exports = {
  listDepartments, createDepartment, updateDepartment, deleteDepartment,
  listStatuses, createStatus, updateStatus, deleteStatus,
  listUrgency, createUrgency, updateUrgency, deleteUrgency,
  listLabels, createLabel, updateLabel, deleteLabel,
  listFields, createField, updateField, deleteField,
  listTeams, createTeam, updateTeam, deleteTeam,
  listPermissionGroups, createPermissionGroup, updatePermissionGroup, deletePermissionGroup,
  listEmailChannels, createEmailChannel, updateEmailChannel, deleteEmailChannel, testEmailChannel, testImapAuth,
  listApiLogs, listAuditLog,
  listSystemIssues, createSystemIssue, updateSystemIssue, deleteSystemIssue,
  uploadIssueAttachments, deleteIssueAttachment,
  listRoutingRules, createRoutingRule, updateRoutingRule, deleteRoutingRule,
  listEmailNotifications, updateEmailNotifications,
};
