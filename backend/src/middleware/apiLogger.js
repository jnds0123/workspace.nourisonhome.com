const { v4: uuidv4 } = require('uuid');
const { query } = require('../config/database');

/**
 * Middleware that logs API requests to the api_logs table.
 * Skips SSE streams, static assets, and health checks.
 */
function apiLogger(req, res, next) {
  // Skip paths we don't want to log (use originalUrl since middleware is mounted at /api)
  const skip = ['/api/calls/events', '/api/health', '/api/auth/refresh'];
  if (skip.some(p => req.originalUrl.startsWith(p))) return next();

  const requestId = uuidv4();
  const start = Date.now();

  // Attach request ID to response header
  res.setHeader('X-Request-Id', requestId);

  // Capture when response finishes
  res.on('finish', () => {
    const duration = Date.now() - start;
    const authMode = req.agent ? 'token' : (req.headers.authorization ? 'bearer' : 'none');

    query(
      `INSERT INTO api_logs (request_id, method, url, status, duration_ms, auth_mode, agent_id, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        requestId,
        req.method,
        req.originalUrl,
        res.statusCode,
        duration,
        authMode,
        req.agent?.id || null,
        req.ip || req.headers['x-forwarded-for'] || null,
        (req.headers['user-agent'] || '').substring(0, 500),
      ]
    ).catch(err => {
      console.error('API log insert error:', err.message);
    });
  });

  next();
}

module.exports = apiLogger;
