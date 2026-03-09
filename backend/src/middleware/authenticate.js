const jwt = require('jsonwebtoken');
const jwksRsa = require('jwks-rsa');
const { query } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { securityLog } = require('./securityLogger');

// JWKS client for Microsoft token verification
const jwksClient = jwksRsa({
  jwksUri: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/discovery/v2.0/keys`,
  cache: true,
  cacheMaxEntries: 10,
  cacheMaxAge: 600000, // 10 minutes
});

function getSigningKey(header, callback) {
  jwksClient.getSigningKey(header.kid, (err, key) => {
    if (err) return callback(err);
    callback(null, key.getPublicKey());
  });
}

/**
 * Verify a Microsoft id_token and extract claims
 */
function verifyMsalToken(idToken) {
  return new Promise((resolve, reject) => {
    jwt.verify(
      idToken,
      getSigningKey,
      {
        algorithms: ['RS256'],
        audience: process.env.AZURE_CLIENT_ID,
        issuer: [
          `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/v2.0`,
          `https://sts.windows.net/${process.env.AZURE_TENANT_ID}/`,
        ],
      },
      (err, decoded) => {
        if (err) reject(err);
        else resolve(decoded);
      }
    );
  });
}

/**
 * Middleware: authenticate requests using our own JWT
 */
async function authenticate(req, res, next) {
  try {
    // Accept Bearer header or ?token= query param (needed for EventSource/SSE)
    const authHeader = req.headers.authorization;
    let token;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.query.token) {
      token = req.query.token;
    } else {
      throw ApiError.unauthorized('No token provided');
    }
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      throw ApiError.unauthorized('Invalid or expired token');
    }

    const result = await query(
      'SELECT id, email, display_name, role, is_active, presence, department_id FROM agents WHERE id = $1',
      [decoded.agentId]
    );

    if (!result.rows.length || !result.rows[0].is_active) {
      throw ApiError.unauthorized('Agent not found or inactive');
    }

    req.agent = result.rows[0];
    next();
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 401) {
      securityLog('AUTH_FAILURE', req, { reason: err.message });
    }
    next(err);
  }
}

module.exports = { authenticate, verifyMsalToken };
