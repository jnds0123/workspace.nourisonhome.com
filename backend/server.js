require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const slowDown = require('express-slow-down');
const Redis = require('ioredis');
const cookieParser = require('cookie-parser');
const path = require('path');

const corsOptions = require('./src/config/cors');
const ApiError = require('./src/utils/ApiError');
const { securityLog } = require('./src/middleware/securityLogger');

const app = express();

// Trust nginx proxy (so rate limiter uses real client IP)
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
}));
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Redis client for shared rate limit state across PM2 cluster workers
const redisClient = new Redis({
  host: '127.0.0.1',
  port: 6379,
  enableOfflineQueue: true,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    return Math.min(times * 200, 2000);
  },
});
redisClient.on('error', (err) => {
  console.error('[Redis] Rate limiter client error:', err.message);
});
redisClient.on('connect', () => {
  console.log('[Redis] Rate limiter connected');
});

// Global rate limiter: shared across PM2 cluster workers via Redis
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/calls/live-status',
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
  handler: (req, res, next, options) => {
    securityLog('RATE_LIMIT_HIT', req, { zone: 'global', limit: options.max });
    res.status(429).json({ error: 'Too many requests.' });
  },
});

// Auth rate limiter: tight window on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
    prefix: 'rl:auth:',
  }),
  handler: (req, res, next, options) => {
    securityLog('RATE_LIMIT_HIT', req, { zone: 'auth', limit: options.max });
    res.status(429).json({ error: 'Too many auth requests, please try again later.' });
  },
});

// Progressive slowdown on auth: after 5 attempts, add 500ms delay per request
const authSlowDown = slowDown({
  windowMs: 15 * 60 * 1000,
  delayAfter: 20,
  delayMs: (hits) => (hits - 20) * 500,
  maxDelayMs: 10000,
});

app.use(limiter);

// Body parsing (capture raw body for Teams HMAC verification)
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => { req.rawBody = buf.toString(); },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// API request logging to database
const apiLogger = require('./src/middleware/apiLogger');
app.use('/api', apiLogger);

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Routes
app.use('/api/auth', authSlowDown, authLimiter, require('./src/routes/auth.routes'));
app.use('/api/tickets', require('./src/routes/tickets.routes'));
app.use('/api/agents', require('./src/routes/agents.routes'));
app.use('/api/admin', require('./src/routes/admin.routes'));
app.use('/api/stats', require('./src/routes/stats.routes'));
app.use('/api/search', require('./src/routes/search.routes'));
app.use('/api/calls', require('./src/routes/calls.routes'));
app.use('/api/settings', require('./src/routes/settings.routes'));
app.use('/api/queues', require('./src/routes/queues.routes'));
app.use('/api/macros', require('./src/routes/macros.routes'));
app.use('/api/snippets', require('./src/routes/snippets.routes'));
app.use('/api/slas', require('./src/routes/slas.routes'));
app.use('/api/automations', require('./src/routes/automations.routes'));
app.use('/api/tasks', require('./src/routes/tasks.routes'));
app.use('/api/kb', require('./src/routes/kb.routes'));
app.use('/api/geoip', require('./src/routes/geoip.routes'));
app.use('/api/teams', require('./src/routes/teams.routes'));
app.use('/api/notifications', require('./src/routes/notifications.routes'));
app.use('/api/escalations', require('./src/routes/escalations.routes'));
app.use('/api/mail', require('./src/integrations/outlook/outlook.routes'));
app.use('/api/projects', require('./src/routes/projects.routes'));
app.use('/api/crm', require('./src/routes/crm.routes'));
app.use('/api/pbx', require('./src/routes/pbx.routes'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.errors.length ? { errors: err.errors } : {}),
    });
  }

  // Log unexpected errors
  console.error('Unhandled error:', err);

  res.status(500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

const PORT = parseInt(process.env.PORT || '3001');
const server = app.listen(PORT, () => {
  console.log(`Helpdesk API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);

  // Start email ingestion service (IMAP IDLE)
  const emailIngestion = require('./src/services/emailIngestion');
  emailIngestion.start().catch(err => {
    console.error('[EmailIngestion] Failed to start:', err.message);
  });
});

// WebSocket: telnet proxy for CAMS/IBMi
const { createTelnetProxy } = require('./src/services/telnetProxy');
createTelnetProxy(server);

// Graceful shutdown
process.on('SIGTERM', async () => {
  try {
    const emailIngestion = require('./src/services/emailIngestion');
    await emailIngestion.stop();
  } catch {}
  process.exit(0);
});

module.exports = app;
