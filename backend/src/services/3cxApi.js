const https = require('https');
const http = require('http');
const { query } = require('../config/database');

let cachedToken = null;
let tokenExpiry = 0;

// Custom fetch that skips TLS verification for 3CX (self-signed certs)
function cxFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const isHttps = parsed.protocol === 'https:';
    const mod = isHttps ? https : http;

    const reqOptions = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      rejectUnauthorized: false,
    };

    const req = mod.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          text: () => Promise.resolve(data),
          json: () => Promise.resolve(JSON.parse(data)),
        });
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function getSettings() {
  const result = await query("SELECT key, value FROM settings WHERE grp = '3cx'");
  const map = {};
  for (const r of result.rows) map[r.key] = r.value;
  return map;
}

async function getToken(serverUrl, clientId, clientSecret) {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;

  const res = await cxFetch(`${serverUrl}/connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }).toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`3CX auth failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  // expires_in is in minutes for 3CX, refresh 5 min early
  tokenExpiry = Date.now() + ((data.expires_in || 60) - 5) * 60 * 1000;
  return cachedToken;
}

async function xapiGet(serverUrl, token, endpoint) {
  const res = await cxFetch(`${serverUrl}/xapi/v1/${endpoint}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    if (res.status === 401) {
      cachedToken = null;
      tokenExpiry = 0;
    }
    throw new Error(`3CX XAPI ${endpoint} failed (${res.status})`);
  }
  return res.json();
}

async function getLiveStatus() {
  const settings = await getSettings();
  const { server_url, api_client_id, api_client_secret, enabled } = settings;

  if (enabled !== 'true' || !server_url) {
    return { error: 'disabled', message: '3CX integration is disabled' };
  }
  if (!api_client_id || !api_client_secret) {
    return { error: 'no_credentials', message: '3CX API credentials not configured' };
  }

  const token = await getToken(server_url, api_client_id, api_client_secret);

  const [callsData, usersData, systemData, trunksData, queuesData] = await Promise.all([
    xapiGet(server_url, token, 'ActiveCalls').catch(() => ({ value: [] })),
    xapiGet(server_url, token, 'Users?$select=Id,FirstName,LastName,Number,CurrentProfileName,EmailAddress,IsRegistered,QueueStatus,Enabled').catch(() => ({ value: [] })),
    xapiGet(server_url, token, 'SystemStatus').catch(() => null),
    xapiGet(server_url, token, 'Trunks?$select=Number,IsOnline,SimultaneousCalls,Direction,Gateway').catch(() => ({ value: [] })),
    xapiGet(server_url, token, 'Queues?$select=Id,Name,Number,PollingStrategy,RingTimeout,MasterTimeout,IsRegistered').catch(() => ({ value: [] })),
  ]);

  const activeCalls = (callsData.value || []).map(c => ({
    id: c.Id,
    caller: c.Caller || '',
    callee: c.Callee || '',
    status: c.Status || '',
    establishedAt: c.EstablishedAt || null,
    serverNow: c.ServerNow || null,
    duration: c.EstablishedAt && c.ServerNow
      ? Math.round((new Date(c.ServerNow) - new Date(c.EstablishedAt)) / 1000)
      : 0,
  }));

  const allUsers = (usersData.value || []).filter(u => u.Enabled !== false);
  const users = allUsers.map(u => ({
    id: u.Id,
    name: [u.FirstName, u.LastName].filter(Boolean).join(' '),
    extension: u.Number || '',
    email: u.EmailAddress || '',
    status: u.CurrentProfileName || 'Unknown',
    isRegistered: !!u.IsRegistered,
    queueStatus: u.QueueStatus || '',
  }));

  // Build queue map for per-queue waiting call counts
  const rawQueues = queuesData.value || [];
  const queueNumberMap = {};
  for (const q of rawQueues) { if (q.Number) queueNumberMap[q.Number] = q; }

  // Count calls per queue
  const queueCallCounts = {};
  for (const c of activeCalls) {
    const calleeNum = c.callee?.replace(/[^0-9]/g, '');
    if (calleeNum && queueNumberMap[calleeNum]) {
      queueCallCounts[calleeNum] = (queueCallCounts[calleeNum] || 0) + 1;
    }
  }

  const queues = rawQueues.map(q => ({
    name: q.Name,
    number: q.Number,
    strategy: q.PollingStrategy || '',
    callsWaiting: queueCallCounts[q.Number] || 0,
  }));

  const totalQueueWaiting = Object.values(queueCallCounts).reduce((a, b) => a + b, 0);

  // Trunks
  const trunks = (trunksData.value || []).map(t => ({
    number: t.Number,
    name: t.Gateway?.Name || `Trunk ${t.Number}`,
    isOnline: !!t.IsOnline,
    maxCalls: t.SimultaneousCalls || 0,
  }));

  // System health from SystemStatus
  const system = systemData ? {
    version: systemData.Version,
    fqdn: systemData.FQDN,
    callsActive: systemData.CallsActive || 0,
    maxSimCalls: systemData.MaxSimCalls || 0,
    extensionsRegistered: systemData.ExtensionsRegistered || 0,
    extensionsTotal: systemData.ExtensionsTotal || 0,
    trunksRegistered: systemData.TrunksRegistered || 0,
    trunksTotal: systemData.TrunksTotal || 0,
    diskUsagePercent: systemData.DiskUsage || 0,
    licenseExpiry: systemData.MaintenanceExpiresAt || null,
    licenseActive: !!systemData.LicenseActive,
    lastBackup: systemData.LastBackupDateTime || null,
  } : null;

  return {
    users,
    activeCalls,
    queues,
    queueWaiting: totalQueueWaiting,
    trunks,
    system,
  };
}

async function testConnection() {
  const settings = await getSettings();
  const { server_url, api_client_id, api_client_secret } = settings;

  if (!server_url || !api_client_id || !api_client_secret) {
    throw new Error('3CX API credentials not configured');
  }

  cachedToken = null;
  tokenExpiry = 0;

  const token = await getToken(server_url, api_client_id, api_client_secret);

  // Try SystemStatus first, fall back to Users if 403
  try {
    const status = await xapiGet(server_url, token, 'SystemStatus');
    return { connected: true, version: status.Version, fqdn: status.FQDN };
  } catch (e) {
    // SystemStatus may be restricted, try a simpler endpoint
    try {
      const users = await xapiGet(server_url, token, 'Users?$top=1&$select=Id,FirstName');
      return { connected: true, message: `Authenticated — found ${users.value?.length ?? 0} user(s)` };
    } catch (e2) {
      if (e2.message?.includes('403')) {
        return { connected: true, message: 'Authenticated but XAPI access denied (403). Ensure the API client has System Owner role in 3CX Admin > Integrations > API.' };
      }
      throw e2;
    }
  }
}

// Parse ISO 8601 duration (PT7.33428S) to seconds
function parseDuration(iso) {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/);
  if (!m) return 0;
  return Math.round((parseFloat(m[1] || 0) * 3600) + (parseFloat(m[2] || 0) * 60) + parseFloat(m[3] || 0));
}

async function getCallHistory({ page = 1, limit = 25 } = {}) {
  const settings = await getSettings();
  const { server_url, api_client_id, api_client_secret, enabled } = settings;

  if (enabled !== 'true' || !server_url) {
    return { error: 'disabled' };
  }
  if (!api_client_id || !api_client_secret) {
    return { error: 'no_credentials' };
  }

  const token = await getToken(server_url, api_client_id, api_client_secret);

  const skip = (page - 1) * limit;

  const pageData = await xapiGet(server_url, token, `CallHistoryView?$top=${limit}&$skip=${skip}&$orderby=SegmentId desc&$count=true`).catch(() => ({ value: [] }));

  const total = pageData['@odata.count'] || pageData.value?.length || 0;
  const visiblePage = pageData.value || [];

  const calls = visiblePage.map(c => {
    const direction = c.SrcExternal ? 'inbound' : c.DstExternal ? 'outbound' : 'internal';
    const answered = c.CallAnswered;

    return {
      id: c.SegmentId,
      startTime: c.SegmentStartTime,
      endTime: c.SegmentEndTime,
      direction,
      answered,
      status: answered ? 'answered' : 'missed',
      duration: parseDuration(c.CallTime),
      srcName: c.SrcDisplayName || '',
      srcNumber: c.SrcCallerNumber || c.SrcDn || '',
      srcExtension: c.SrcDn || '',
      dstName: c.DstDisplayName || '',
      dstNumber: c.DstCallerNumber || c.DstDn || '',
      dstExtension: c.DstDn || '',
      isInternal: c.SrcInternal && c.DstInternal,
    };
  });

  const totalPages = Math.ceil(total / limit);

  return {
    data: calls,
    meta: {
      total,
      page,
      limit,
      totalPages,
      hasPrevPage: page > 1,
      hasNextPage: page < totalPages,
    },
  };
}

module.exports = { getLiveStatus, testConnection, getCallHistory };
