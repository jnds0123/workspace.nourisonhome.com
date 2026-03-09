const { query } = require('../config/database');
const { testConnection, refreshPool } = require('../config/customerDb');
const { testConnection: testCamsConnection, refreshPool: refreshCamsPool } = require('../config/camsDb');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { logAdminAction } = require('../utils/adminAudit');

const ALLOWED_GROUPS = ['3cx', 'customer_db', 'cams', 'teams'];

// Mask sensitive keys in responses
function maskValue(key, value) {
  if (!value) return value;
  if (key === 'password' || key.endsWith('_secret')) return '••••••••';
  return value;
}

// ─── GET /api/settings/:grp ──────────────────────────────────────────────────

const getGroup = asyncHandler(async (req, res) => {
  const { grp } = req.params;

  if (!ALLOWED_GROUPS.includes(grp)) {
    throw ApiError.badRequest(`Unknown settings group: ${grp}`);
  }

  const result = await query(
    'SELECT key, value, updated_at FROM settings WHERE grp = $1',
    [grp]
  );

  const settings = {};
  for (const row of result.rows) {
    settings[row.key] = maskValue(row.key, row.value);
  }

  res.json(settings);
});

// ─── PUT /api/settings/:grp ──────────────────────────────────────────────────

const updateGroup = asyncHandler(async (req, res) => {
  const { grp } = req.params;

  if (!ALLOWED_GROUPS.includes(grp)) {
    throw ApiError.badRequest(`Unknown settings group: ${grp}`);
  }

  const updates = req.body;
  if (!updates || typeof updates !== 'object') {
    throw ApiError.badRequest('Request body must be a key/value object');
  }

  for (const [key, value] of Object.entries(updates)) {
    // Skip masked placeholder — don't overwrite with the mask
    if (value === '••••••••') continue;

    await query(
      `INSERT INTO settings (grp, key, value, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (grp, key) DO UPDATE
         SET value = EXCLUDED.value, updated_at = NOW()`,
      [grp, key, value === '' ? null : String(value)]
    );
  }

  // Side-effects after saving
  if (grp === 'customer_db') {
    await refreshPool();
  } else if (grp === 'cams') {
    await refreshCamsPool();
  }

  const grpLabels = { '3cx': '3CX / Telephony', customer_db: 'Database', cams: 'CAMS', teams: 'Teams Notifications' };
  logAdminAction({ agentId: req.agent.id, action: 'Updated', entityType: 'Settings', targetLabel: grpLabels[grp] || grp, ip: req.ip });

  // Return updated settings (masked)
  const result = await query(
    'SELECT key, value, updated_at FROM settings WHERE grp = $1',
    [grp]
  );
  const settings = {};
  for (const row of result.rows) {
    settings[row.key] = maskValue(row.key, row.value);
  }

  res.json(settings);
});

// ─── POST /api/settings/customer_db/test ─────────────────────────────────────

const testCustomerDb = asyncHandler(async (req, res) => {
  const { ok, error } = await testConnection();
  res.json({ ok, error: error || null });
});

// ─── POST /api/settings/cams/test ────────────────────────────────────────────

const testCams = asyncHandler(async (req, res) => {
  const { ok, error } = await testCamsConnection();
  res.json({ ok, error: error || null });
});

const get3cxStatus = asyncHandler(async (req, res) => {
  const settingsResult = await query("SELECT key, value FROM settings WHERE grp = '3cx'");
  const s = {};
  for (const row of settingsResult.rows) s[row.key] = row.value;

  const enabled = s.enabled === 'true';
  const hasConfig = !!(s.server_url);

  if (!enabled) {
    return res.json({ status: 'disabled', label: 'Disabled', lastActivity: null });
  }

  // Check last webhook activity (last call_log entry)
  const lastCall = await query('SELECT created_at FROM call_logs ORDER BY created_at DESC LIMIT 1');
  const lastActivity = lastCall.rows[0]?.created_at || null;

  // Enabled + configured = connected; enabled but no server_url = disconnected
  const isConnected = hasConfig;

  res.json({
    status: isConnected ? 'connected' : 'disconnected',
    label: isConnected ? 'Active / Connected' : 'Active / Disconnected',
    lastActivity,
  });
});

const getCustomerDbStatus = asyncHandler(async (req, res) => {
  const settingsResult = await query("SELECT key, value FROM settings WHERE grp = 'customer_db'");
  const s = {};
  for (const row of settingsResult.rows) s[row.key] = row.value;

  if (s.enabled !== 'true') {
    return res.json({ status: 'disabled', label: 'Disabled' });
  }

  const { ok } = await testConnection();
  res.json({
    status: ok ? 'connected' : 'disconnected',
    label: ok ? 'Active / Connected' : 'Active / Disconnected',
  });
});

const getCamsStatus = asyncHandler(async (req, res) => {
  const settingsResult = await query("SELECT key, value FROM settings WHERE grp = 'cams'");
  const s = {};
  for (const row of settingsResult.rows) s[row.key] = row.value;

  if (s.enabled !== 'true') {
    return res.json({ status: 'disabled', label: 'Disabled' });
  }

  const { ok } = await testCamsConnection();
  res.json({
    status: ok ? 'connected' : 'disconnected',
    label: ok ? 'Active / Connected' : 'Active / Disconnected',
  });
});

// Public endpoint: only returns enabled + server_url (no secrets)
const get3cxPhoneConfig = asyncHandler(async (req, res) => {
  const result = await query(
    "SELECT key, value FROM settings WHERE grp = '3cx' AND key IN ('enabled', 'server_url')"
  );
  const config = {};
  for (const row of result.rows) config[row.key] = row.value;
  res.json(config);
});

module.exports = { getGroup, updateGroup, testCustomerDb, testCams, get3cxStatus, getCustomerDbStatus, getCamsStatus, get3cxPhoneConfig };
