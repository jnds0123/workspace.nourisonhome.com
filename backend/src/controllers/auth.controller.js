const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../config/database');
const { verifyMsalToken } = require('../middleware/authenticate');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const REFRESH_EXPIRES_DAYS = 7;

function generateAccessToken(agentId) {
  return jwt.sign({ agentId }, process.env.JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const msalCallback = asyncHandler(async (req, res) => {
  const { idToken } = req.body;
  if (!idToken) throw ApiError.badRequest('idToken required');

  let claims;
  try {
    claims = await verifyMsalToken(idToken);
  } catch (err) {
    throw ApiError.unauthorized('Invalid Microsoft token: ' + err.message);
  }

  const oid = claims.oid || claims.sub;
  const email = claims.preferred_username || claims.email || claims.upn;
  const displayName = claims.name || email;

  if (!oid || !email) {
    throw ApiError.unauthorized('Token missing required claims');
  }

  // Look up agent by Azure OID, fall back to email
  let agentResult = await query(
    `SELECT a.*, d.name as department_name
     FROM agents a LEFT JOIN departments d ON d.id = a.department_id
     WHERE a.azure_object_id = $1 OR a.email = $2 LIMIT 1`,
    [oid, email.toLowerCase()]
  );

  let agent;
  if (!agentResult.rows.length) {
    throw ApiError.forbidden('Your account is not registered as a helpdesk agent. Contact your administrator.');
  }

  agent = agentResult.rows[0];

  // Update azure_object_id if not set
  if (!agent.azure_object_id) {
    await query('UPDATE agents SET azure_object_id = $1, updated_at = NOW() WHERE id = $2', [oid, agent.id]);
  }

  if (!agent.is_active) {
    throw ApiError.forbidden('Your account has been deactivated.');
  }

  // Update presence to online
  await query('UPDATE agents SET presence = $1, last_seen_at = NOW(), updated_at = NOW() WHERE id = $2', ['online', agent.id]);

  const accessToken = generateAccessToken(agent.id);
  const refreshToken = generateRefreshToken();
  const refreshHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  await query(
    'INSERT INTO agent_sessions (agent_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)',
    [agent.id, refreshHash, expiresAt]
  );

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });

  res.json({
    accessToken,
    agent: {
      id: agent.id,
      email: agent.email,
      displayName: agent.display_name,
      role: agent.role,
      presence: 'online',
      sipExtension: agent.sip_extension || null,
      departmentId: agent.department_id || null,
      departmentName: agent.department_name || null,
    },
  });
});

const refreshToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) throw ApiError.unauthorized('No refresh token');

  const hash = hashToken(token);
  const sessionResult = await query(
    `SELECT s.*, a.id as agent_id, a.email, a.display_name, a.role, a.is_active
     FROM agent_sessions s
     JOIN agents a ON a.id = s.agent_id
     WHERE s.refresh_token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
    [hash]
  );

  if (!sessionResult.rows.length) throw ApiError.unauthorized('Invalid or expired refresh token');

  const session = sessionResult.rows[0];
  if (!session.is_active) throw ApiError.forbidden('Account deactivated');

  // Rotate refresh token
  await query('UPDATE agent_sessions SET revoked_at = NOW() WHERE id = $1', [session.id]);

  const newRefreshToken = generateRefreshToken();
  const newHash = hashToken(newRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  await query(
    'INSERT INTO agent_sessions (agent_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)',
    [session.agent_id, newHash, expiresAt]
  );

  const accessToken = generateAccessToken(session.agent_id);

  res.cookie('refreshToken', newRefreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });

  res.json({ accessToken });
});

const me = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT a.id, a.email, a.display_name, a.role, a.presence, a.last_seen_at,
            a.sip_extension, a.department_id, d.name as department_name
     FROM agents a
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE a.id = $1`,
    [req.agent.id]
  );
  const a = result.rows[0];
  res.json({
    id: a.id,
    email: a.email,
    displayName: a.display_name,
    role: a.role,
    presence: a.presence,
    lastSeenAt: a.last_seen_at,
    departmentId: a.department_id,
    departmentName: a.department_name,
    sipExtension: a.sip_extension,
  });
});

const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    const hash = hashToken(token);
    await query(
      'UPDATE agent_sessions SET revoked_at = NOW() WHERE refresh_token_hash = $1',
      [hash]
    );
  }
  // Set presence offline
  if (req.agent?.id) {
    await query(
      'UPDATE agents SET presence = $1, updated_at = NOW() WHERE id = $2',
      ['offline', req.agent.id]
    );
  }
  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.json({ message: 'Logged out' });
});

module.exports = { msalCallback, refreshToken, me, logout };
