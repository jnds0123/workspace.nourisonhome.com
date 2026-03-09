const net = require('net');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { query } = require('../config/database');

const TELNET_HOST = 'camspri.nourison.com';
const TELNET_PORT = 23;

// Telnet protocol constants
const IAC = 0xFF;
const WILL = 0xFB;
const WONT = 0xFC;
const DO = 0xFD;
const DONT = 0xFE;
const SB = 0xFA;
const SE = 0xF0;
const NAWS = 0x1F; // Negotiate About Window Size
const TTYPE = 0x18; // Terminal Type
const IS = 0x00;
const SEND = 0x01;

function createTelnetProxy(server) {
  const wss = new WebSocket.Server({ noServer: true });

  server.on('upgrade', async (req, socket, head) => {
    // Only handle /api/cams/terminal
    if (!req.url.startsWith('/api/cams/terminal')) {
      socket.destroy();
      return;
    }

    // Extract token from query string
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
    console.log(`[TelnetProxy] ${agent.display_name} connecting to ${TELNET_HOST}:${TELNET_PORT}`);

    const telnet = net.createConnection({ host: TELNET_HOST, port: TELNET_PORT }, () => {
      console.log(`[TelnetProxy] TCP connected to ${TELNET_HOST}`);
    });

    // Handle telnet negotiation
    let negotiationBuffer = Buffer.alloc(0);

    function processTelnetData(data) {
      const output = [];
      let i = 0;

      while (i < data.length) {
        if (data[i] === IAC && i + 1 < data.length) {
          const cmd = data[i + 1];

          if (cmd === IAC) {
            // Escaped 0xFF
            output.push(0xFF);
            i += 2;
          } else if (cmd === DO || cmd === DONT) {
            const option = data[i + 2];
            if (cmd === DO && option === NAWS) {
              // Accept NAWS, send window size
              telnet.write(Buffer.from([IAC, WILL, NAWS]));
              sendWindowSize(telnet, 132, 43);
            } else if (cmd === DO && option === TTYPE) {
              // Accept terminal type negotiation
              telnet.write(Buffer.from([IAC, WILL, TTYPE]));
            } else {
              // Refuse other DO requests
              telnet.write(Buffer.from([IAC, WONT, option]));
            }
            i += 3;
          } else if (cmd === WILL || cmd === WONT) {
            const option = data[i + 2];
            // Acknowledge WILL with DO for echo and suppress-go-ahead
            if (cmd === WILL && (option === 0x01 || option === 0x03)) {
              telnet.write(Buffer.from([IAC, DO, option]));
            } else {
              telnet.write(Buffer.from([IAC, DONT, option]));
            }
            i += 3;
          } else if (cmd === SB) {
            // Sub-negotiation
            let end = i + 2;
            while (end < data.length - 1) {
              if (data[end] === IAC && data[end + 1] === SE) break;
              end++;
            }

            const option = data[i + 2];
            if (option === TTYPE && data[i + 3] === SEND) {
              // Send terminal type
              const ttype = Buffer.from('IBM-3179-2');
              const response = Buffer.concat([
                Buffer.from([IAC, SB, TTYPE, IS]),
                ttype,
                Buffer.from([IAC, SE]),
              ]);
              telnet.write(response);
            }

            i = end + 2;
          } else {
            i += 2;
          }
        } else {
          output.push(data[i]);
          i++;
        }
      }

      return Buffer.from(output);
    }

    function sendWindowSize(socket, cols, rows) {
      const buf = Buffer.from([
        IAC, SB, NAWS,
        (cols >> 8) & 0xFF, cols & 0xFF,
        (rows >> 8) & 0xFF, rows & 0xFF,
        IAC, SE,
      ]);
      socket.write(buf);
    }

    telnet.on('data', (data) => {
      if (ws.readyState === WebSocket.OPEN) {
        const cleaned = processTelnetData(data);
        if (cleaned.length > 0) {
          ws.send(cleaned);
        }
      }
    });

    telnet.on('error', (err) => {
      console.error(`[TelnetProxy] Telnet error: ${err.message}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(`\r\n*** Connection error: ${err.message} ***\r\n`);
        ws.close();
      }
    });

    telnet.on('close', () => {
      console.log(`[TelnetProxy] Telnet connection closed for ${agent.display_name}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('\r\n*** Connection closed ***\r\n');
        ws.close();
      }
    });

    ws.on('message', (data) => {
      const msg = data.toString();

      // Handle resize command
      if (msg.startsWith('\x1b[RESIZE:')) {
        const match = msg.match(/RESIZE:(\d+):(\d+)/);
        if (match) {
          sendWindowSize(telnet, parseInt(match[1]), parseInt(match[2]));
        }
        return;
      }

      if (telnet.writable) {
        telnet.write(data);
      }
    });

    ws.on('close', () => {
      console.log(`[TelnetProxy] WebSocket closed for ${agent.display_name}`);
      telnet.destroy();
    });

    ws.on('error', (err) => {
      console.error(`[TelnetProxy] WebSocket error: ${err.message}`);
      telnet.destroy();
    });
  });

  return wss;
}

module.exports = { createTelnetProxy };
