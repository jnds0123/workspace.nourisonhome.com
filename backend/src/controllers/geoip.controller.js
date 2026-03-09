const { query } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const list = asyncHandler(async (req, res) => {
  const result = await query('SELECT country_code, country_name, continent, is_allowed FROM geo_allowed_countries ORDER BY continent, country_name');
  // Group by continent
  const grouped = {};
  for (const row of result.rows) {
    if (!grouped[row.continent]) grouped[row.continent] = [];
    grouped[row.continent].push(row);
  }
  const allowedCount = result.rows.filter(r => r.is_allowed).length;
  res.json({ continents: grouped, total: result.rows.length, allowed: allowedCount });
});

const toggle = asyncHandler(async (req, res) => {
  const { code } = req.params;
  const { is_allowed } = req.body;
  const result = await query(
    'UPDATE geo_allowed_countries SET is_allowed = $1, updated_at = NOW() WHERE country_code = $2 RETURNING *',
    [is_allowed, code.toUpperCase()]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Country not found' });
  res.json(result.rows[0]);
});

const applyConfig = asyncHandler(async (req, res) => {
  const result = await query('SELECT country_code FROM geo_allowed_countries WHERE is_allowed = true');
  const allowed = result.rows.map(r => r.country_code);

  let conf = '# Auto-generated GeoIP config - do not edit manually\n';
  conf += 'map $geoip2_country_code $geo_blocked {\n';
  conf += '    default 1;\n';
  for (const code of allowed) {
    conf += `    ${code} 0;\n`;
  }
  conf += '}\n';

  fs.writeFileSync('/etc/nginx/geo-allowed.conf', conf);
  try {
    execSync('sudo nginx -t', { timeout: 5000 });
    execSync('sudo nginx -s reload', { timeout: 5000 });
    res.json({ status: 'applied', allowed_countries: allowed.length });
  } catch (err) {
    res.status(500).json({ error: 'Nginx config test failed', detail: err.message });
  }
});

module.exports = { list, toggle, applyConfig };
