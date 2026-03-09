const fs = require('fs');
const path = require('path');

const LOG_PATH = path.join(__dirname, '../../../logs/security.log');

function securityLog(event, req, extra = {}) {
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    event,
    ip: req.ip,
    method: req.method,
    path: req.path,
    ua: req.headers['user-agent'] || '',
    ...extra,
  }) + '\n';

  fs.appendFile(LOG_PATH, entry, (err) => {
    if (err) console.error('[SecurityLog] Write error:', err.message);
  });
}

module.exports = { securityLog };
