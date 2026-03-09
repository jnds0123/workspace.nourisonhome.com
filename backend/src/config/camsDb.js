/**
 * Dynamic connection pool for the CAMS IBM i DB2 database.
 * Uses JT400 (JDBC) to connect via DRDA protocol.
 * Reads connection config from the settings table at runtime.
 */
const jt400 = require('node-jt400');
const { query } = require('./database');

let camsPool = null;

async function getSettings() {
  const result = await query(
    "SELECT key, value FROM settings WHERE grp = 'cams'"
  );
  const settings = {};
  for (const row of result.rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

async function refreshPool() {
  const s = await getSettings();

  if (s.enabled !== 'true' || !s.host || !s.database || !s.user) {
    if (camsPool) {
      try { await camsPool.close(); } catch (_) {}
    }
    camsPool = null;
    return null;
  }

  if (camsPool) {
    try { await camsPool.close(); } catch (_) {}
  }

  camsPool = jt400.pool({
    host: s.host,
    user: s.user,
    password: s.password || '',
    naming: 'system',
    libraries: s.database,
    'translate binary': 'true',
  });

  return camsPool;
}

async function getPool() {
  if (camsPool) return camsPool;
  return refreshPool();
}

/**
 * Run a query against the CAMS DB2 database.
 * Returns array of row objects.
 */
async function camsQuery(sql, params = []) {
  const pool = await getPool();
  if (!pool) throw new Error('CAMS integration is not configured or disabled');
  return pool.query(sql, params);
}

/**
 * Test the connection with the current settings.
 * Returns { ok: true } or { ok: false, error: '...' }
 */
async function testConnection() {
  let testPool = null;
  try {
    const s = await getSettings();
    if (!s.host || !s.database || !s.user) {
      return { ok: false, error: 'Missing required fields (host, database, user)' };
    }

    testPool = jt400.pool({
      host: s.host,
      user: s.user,
      password: s.password || '',
      naming: 'system',
      libraries: s.database,
      'translate binary': 'true',
    });

    await testPool.query('SELECT 1 AS TEST FROM SYSIBM.SYSDUMMY1');
    await testPool.close();
    return { ok: true };
  } catch (err) {
    if (testPool) try { await testPool.close(); } catch (_) {}
    return { ok: false, error: err.message || String(err) };
  }
}

module.exports = { getPool, camsQuery, testConnection, refreshPool };
