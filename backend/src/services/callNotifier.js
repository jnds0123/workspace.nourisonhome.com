/**
 * SSE (Server-Sent Events) connection manager.
 * Broadcasts call events to all connected agent clients.
 */

const clients = new Map(); // agentId (or random id) → res

function addClient(clientId, res) {
  clients.set(clientId, res);
  console.log(`[SSE] Client connected: ${clientId}. Total: ${clients.size}`);
}

function removeClient(clientId) {
  clients.delete(clientId);
  console.log(`[SSE] Client disconnected: ${clientId}. Total: ${clients.size}`);
}

/**
 * Broadcast an SSE event to all connected clients.
 * @param {string} event  — SSE event name (e.g. 'call_ringing')
 * @param {object} data   — JSON-serialisable payload
 */
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  let sent = 0;
  for (const [clientId, res] of clients) {
    try {
      res.write(payload);
      sent++;
    } catch (err) {
      console.error(`[SSE] Failed to write to client ${clientId}:`, err.message);
      clients.delete(clientId);
    }
  }
  console.log(`[SSE] Broadcast '${event}' to ${sent} client(s)`);
}

module.exports = { addClient, removeClient, broadcast };
