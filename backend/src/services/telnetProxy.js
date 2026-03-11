const pty = require('node-pty');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { query } = require('../config/database');

const TELNET_HOST = 'camspri.nourison.com';
const TERM_COLS = 80;
const TERM_ROWS = 24;
const SESSION_TIMEOUT_MS = 3 * 60 * 60 * 1000; // 3 hours max session
const WS_PING_INTERVAL_MS = 30 * 1000;         // ping every 30s to keep alive

// Per-agent sequential counter for unique IBM i device names
// Format: <initials><seq> e.g. JM0001, JM0002, AB0001
// Max 10 chars for IBM i device names; initials(2) + seq(4) = 6 chars
const agentSessionCounters = new Map(); // agentId -> next sequence number

function getDeviceName(agent) {
  // Extract first initial of first name + first initial of last name
  const parts = (agent.display_name || 'XX').trim().split(/\s+/);
  const first = (parts[0] || 'X')[0].toUpperCase();
  const last = (parts.length > 1 ? parts[parts.length - 1] : 'X')[0].toUpperCase();
  const initials = first + last;

  const seq = (agentSessionCounters.get(agent.id) || 0) + 1;
  agentSessionCounters.set(agent.id, seq);

  // Pad to 4 digits: JM0001, JM0002, etc.
  return `${initials}${String(seq).padStart(4, '0')}`;
}

function createTelnetProxy(server) {
  const wss = new WebSocket.Server({ noServer: true });

  server.on('upgrade', async (req, socket, head) => {
    if (!req.url.startsWith('/api/cams/terminal')) {
      socket.destroy();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');

    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const result = await query(
        'SELECT id, email, display_name, role, is_active FROM agents WHERE id = $1',
        [decoded.agentId]
      );

      if (!result.rows.length || !result.rows[0].is_active) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      req.agent = result.rows[0];
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch (err) {
      console.error('[TelnetProxy] Auth error:', err.message);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws, req) => {
    const agent = req.agent;
    // Unique device name per session: initials + sequential counter
    // e.g. John Mallari → JM0001, JM0002; Alice Brown → AB0001
    const devName = getDeviceName(agent);
    console.log(`[TelnetProxy] ${agent.display_name} connecting via tn5250 to ${TELNET_HOST} (dev: ${devName})`);

    // Spawn tn5250 in a pseudo-terminal
    // tn5250 handles the full 5250 data stream protocol and outputs VT100/ANSI
    const ptyProcess = pty.spawn('/usr/local/bin/tn5250', [
      'env.TERM=IBM-3179-2',
      `env.DEVNAME=${devName}`,
      `map=37`,
      TELNET_HOST,
    ], {
      name: 'xterm-256color',
      cols: TERM_COLS,
      rows: TERM_ROWS,
      cwd: '/tmp',
      env: {
        TERM: 'xterm-256color',
        HOME: '/tmp',
        LANG: 'en_US.UTF-8',
        PATH: '/usr/local/bin:/usr/bin:/bin',
        LD_LIBRARY_PATH: '/usr/local/lib',
      },
    });

    console.log(`[TelnetProxy] tn5250 spawned (pid: ${ptyProcess.pid}) for ${agent.display_name}`);

    // WebSocket keepalive ping every 30s — prevents nginx/proxy/network timeouts
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, WS_PING_INTERVAL_MS);

    // Hard session limit: 3 hours
    const sessionTimeout = setTimeout(() => {
      console.log(`[TelnetProxy] Session timeout (3h) for ${agent.display_name}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('\r\n*** Session timed out after 3 hours. Refresh to reconnect. ***\r\n');
        ws.close();
      }
      try { ptyProcess.kill(); } catch {}
    }, SESSION_TIMEOUT_MS);

    // tn5250 stdout -> WebSocket
    ptyProcess.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    });

    ptyProcess.onExit(({ exitCode, signal }) => {
      console.log(`[TelnetProxy] tn5250 exited (code: ${exitCode}, signal: ${signal}) for ${agent.display_name}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('\r\n*** Session ended ***\r\n');
        ws.close();
      }
    });

    // WebSocket -> tn5250 stdin
    ws.on('message', (data) => {
      const msg = data.toString();

      // Handle resize from frontend
      if (msg.startsWith('\x1b[RESIZE:')) {
        const match = msg.match(/RESIZE:(\d+):(\d+)/);
        if (match) {
          const cols = parseInt(match[1]);
          const rows = parseInt(match[2]);
          ptyProcess.resize(cols, rows);
        }
        return;
      }

      try {
        ptyProcess.write(msg);
      } catch (err) {
        console.error(`[TelnetProxy] Write error: ${err.message}`);
      }
    });

    function cleanup() {
      clearInterval(pingInterval);
      clearTimeout(sessionTimeout);
      try { ptyProcess.kill(); } catch {}
    }

    ws.on('close', () => {
      console.log(`[TelnetProxy] WebSocket closed for ${agent.display_name}`);
      cleanup();
    });

    ws.on('error', (err) => {
      console.error(`[TelnetProxy] WebSocket error: ${err.message}`);
      cleanup();
    });
  });

  return wss;
}

module.exports = { createTelnetProxy };
