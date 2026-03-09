/**
 * Dynamic Postgres pool for the external customer database.
 * Reads connection config from the settings table at runtime.
 */
const { Pool } = require('pg');
const { query } = require('./database');

let customerPool = null;

async function getSettings() {
  const result = await query(
    "SELECT key, value FROM settings WHERE grp = 'customer_db'"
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
    customerPool = null;
    return null;
  }

  if (customerPool) {
    try { await customerPool.end(); } catch (_) {}
  }

  customerPool = new Pool({
    host: s.host,
    port: parseInt(s.port || '5432'),
    database: s.database,
    user: s.user,
    password: s.password || undefined,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 3000,
  });

  customerPool.on('error', (err) => {
    console.error('Customer DB pool error:', err.message);
  });

  return customerPool;
}

async function getPool() {
  if (customerPool) return customerPool;
  return refreshPool();
}

/**
 * Lookup a customer by phone number.
 * Returns { name, phone, email, account_number } or null.
 */
async function lookupByPhone(phone) {
  const pool = await getPool();
  if (!pool) return null;

  // Normalize: strip non-digits for flexible matching
  const digits = (phone || '').replace(/\D/g, '');

  try {
    // Attempt a generic lookup — adjust the query to match your customer DB schema
    const result = await pool.query(
      `SELECT
         COALESCE(contact_name, first_name || ' ' || last_name, company_name) AS name,
         phone,
         email,
         account_number
       FROM customers
       WHERE regexp_replace(phone, '[^0-9]', '', 'g') = $1
          OR regexp_replace(phone2, '[^0-9]', '', 'g') = $1
       LIMIT 1`,
      [digits]
    );
    return result.rows[0] || null;
  } catch (err) {
    console.error('Customer lookup error:', err.message);
    return null;
  }
}

/**
 * Test the connection with the current settings.
 * Returns { ok: true } or { ok: false, error: '...' }
 */
async function testConnection() {
  try {
    const s = await getSettings();
    if (!s.host || !s.database || !s.user) {
      return { ok: false, error: 'Missing required fields (host, database, user)' };
    }

    const testPool = new Pool({
      host: s.host,
      port: parseInt(s.port || '5432'),
      database: s.database,
      user: s.user,
      password: s.password || undefined,
      ssl: { rejectUnauthorized: false },
      max: 1,
      connectionTimeoutMillis: 5000,
    });

    await testPool.query('SELECT 1');
    await testPool.end();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = { lookupByPhone, testConnection, refreshPool };
