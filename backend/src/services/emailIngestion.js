/**
 * Email Ingestion Service — Microsoft Graph API polling for email-to-ticket creation.
 *
 * Polls each active email channel every 15 seconds via Graph API for new messages.
 * Uses OAuth2 client credentials flow (Azure AD app registration).
 *
 * Required Azure AD permission: Mail.Read (Application) with admin consent.
 */
const { query, getClient } = require('../config/database');
const { getOAuth2Token } = require('../utils/oauth2Token');
const { triggerAutomation } = require('./automationEngine');
const { evaluateRouting } = require('./routingEngine');
const { assignSLA } = require('./slaEngine');
const { notifyTicketCreated } = require('./teamsNotifier');
const { notifyChannelAgents } = require('./agentNotifier');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const pollers = new Map(); // channelId -> { timer, channel, polling, consecutiveErrors }

const UPLOADS_DIR = process.env.UPLOAD_DIR || path.resolve(__dirname, '..', '..', '..', 'uploads');
const POLL_INTERVAL = 10_000; // 10 seconds

// ─── Startup ──────────────────────────────────────────────────────────────

async function start() {
  // Only run on PM2 worker 0 to prevent duplicates in cluster mode
  if (process.env.NODE_APP_INSTANCE && process.env.NODE_APP_INSTANCE !== '0') {
    console.log('[EmailIngestion] Skipping on PM2 worker', process.env.NODE_APP_INSTANCE);
    return;
  }

  console.log('[EmailIngestion] Starting Graph API email ingestion...');
  const result = await query(
    `SELECT * FROM email_channels
     WHERE status = 'active' AND imap_username IS NOT NULL`
  );

  for (const channel of result.rows) {
    startPolling(channel);
  }
  console.log(`[EmailIngestion] Initialized with ${result.rows.length} active channel(s)`);
}

// ─── Polling lifecycle ────────────────────────────────────────────────────

function startPolling(channel) {
  if (pollers.has(channel.id)) stopPolling(channel.id);

  const state = {
    channel,
    timer: null,
    polling: false,
    consecutiveErrors: 0,
  };
  pollers.set(channel.id, state);

  // Poll immediately, then on interval
  pollChannel(channel.id).catch(err =>
    console.error(`[EmailIngestion] Initial poll failed for ${channel.email}:`, err.message)
  );

  state.timer = setInterval(() => {
    if (!state.polling) {
      pollChannel(channel.id).catch(err =>
        console.error(`[EmailIngestion] Poll error for ${channel.email}:`, err.message)
      );
    }
  }, POLL_INTERVAL);
}

function stopPolling(channelId) {
  const state = pollers.get(channelId);
  if (state) {
    if (state.timer) clearInterval(state.timer);
    pollers.delete(channelId);
  }
}

// ─── Poll a single channel via Graph API ──────────────────────────────────

async function pollChannel(channelId) {
  const state = pollers.get(channelId);
  if (!state || state.polling) return;
  state.polling = true;

  try {
    const token = await getOAuth2Token();
    const email = state.channel.imap_username || state.channel.email;

    // Get last_seen_uid from DB (stores epoch ms of last processed email)
    const chResult = await query('SELECT last_seen_uid FROM email_channels WHERE id = $1', [channelId]);
    const lastMs = Number(chResult.rows[0]?.last_seen_uid || 0);

    let filterDate;
    if (lastMs > 1_000_000_000_000) {
      // Overlap by 60 seconds to catch any stragglers (dedup prevents duplicates)
      filterDate = new Date(lastMs - 60_000).toISOString();
    } else {
      // First run: get emails from last 24 hours
      filterDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    }

    const filter = `receivedDateTime ge ${filterDate}`;
    const select = 'id,subject,from,body,receivedDateTime,internetMessageId,hasAttachments,conversationId';
    let url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(email)}/mailFolders/inbox/messages?$filter=${encodeURIComponent(filter)}&$orderby=receivedDateTime asc&$top=50&$select=${select}`;

    let latestReceivedMs = lastMs;
    let totalProcessed = 0;

    // Handle pagination
    while (url) {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(`Graph API ${response.status}: ${errData.error?.message || 'Unknown'}`);
      }

      const data = await response.json();

      for (const msg of data.value || []) {
        const uid = hashToUid(msg.id);

        // Dedup check
        const existing = await query(
          'SELECT id FROM email_ingestion_log WHERE channel_id = $1 AND uid = $2',
          [channelId, uid]
        );
        if (existing.rows.length) continue;

        try {
          await processGraphMessage(state.channel, msg, uid);
          totalProcessed++;
        } catch (err) {
          console.error(`[EmailIngestion] Process error on ${state.channel.email}:`, err.message);
        }

        // Track latest received time
        const receivedMs = new Date(msg.receivedDateTime).getTime();
        if (receivedMs > latestReceivedMs) {
          latestReceivedMs = receivedMs;
        }
      }

      url = data['@odata.nextLink'] || null;
    }

    // Update last_seen_uid with epoch ms
    if (latestReceivedMs > lastMs) {
      await query(
        'UPDATE email_channels SET last_seen_uid = $1 WHERE id = $2',
        [latestReceivedMs, channelId]
      );
    }

    if (totalProcessed > 0) {
      console.log(`[EmailIngestion] Processed ${totalProcessed} new message(s) from ${state.channel.email}`);
    }

    state.consecutiveErrors = 0;
    await updateChannelStatus(channelId, 'connected', null);

  } catch (err) {
    state.consecutiveErrors++;
    console.error(`[EmailIngestion] Poll failed for channel ${channelId}:`, err.message);

    if (state.consecutiveErrors >= 3) {
      await updateChannelStatus(channelId, 'error', err.message);
    }
  } finally {
    state.polling = false;
  }
}

// ─── Process a single Graph API message ────────────────────────────────────

async function processGraphMessage(channel, msg, uid) {
  const fromAddress = msg.from?.emailAddress?.address || '';
  const fromName = msg.from?.emailAddress?.name || fromAddress.split('@')[0] || 'Unknown';
  const subject = msg.subject || '(No Subject)';
  const messageIdHeader = msg.internetMessageId || '';
  const conversationId = msg.conversationId || '';

  // Extract body — keep HTML for rich rendering (logos, signatures, formatting)
  let body = (msg.body?.content || '').trim();

  // ── Thread detection ────────────────────────────────────────────
  let existingTicketId = null;

  // 1. Check subject for TKT-XXXXX pattern
  const ticketMatch = subject.match(/TKT-(\d{5,})/i);
  if (ticketMatch) {
    const ticketNumber = `TKT-${ticketMatch[1]}`;
    const r = await query('SELECT id FROM tickets WHERE ticket_number = $1', [ticketNumber]);
    if (r.rows.length) existingTicketId = r.rows[0].id;
  }

  // 2. Check conversationId against ingestion log (all emails in same thread share this)
  if (!existingTicketId && conversationId) {
    const r = await query(
      'SELECT ticket_id FROM email_ingestion_log WHERE conversation_id = $1 AND ticket_id IS NOT NULL LIMIT 1',
      [conversationId]
    );
    if (r.rows.length) existingTicketId = r.rows[0].ticket_id;
  }

  // 3. Check internetMessageId against ingestion log message_id_header
  if (!existingTicketId && messageIdHeader) {
    const r = await query(
      'SELECT ticket_id FROM email_ingestion_log WHERE message_id_header = $1 AND ticket_id IS NOT NULL LIMIT 1',
      [messageIdHeader]
    );
    if (r.rows.length) existingTicketId = r.rows[0].ticket_id;
  }

  // ── Fetch attachments from Graph API if present ──────────────────
  const attachments = [];
  const inlineMap = {}; // contentId -> URL (for rewriting cid: references in HTML body)
  // Always fetch if hasAttachments OR body contains cid: references (Graph sometimes
  // reports hasAttachments=false for inline-only images like logos/signatures)
  const hasCidRefs = body.includes('cid:');
  if (msg.hasAttachments || hasCidRefs) {
    try {
      const token = await getOAuth2Token();
      const email = channel.imap_username || channel.email;
      // List attachments (contentBytes/contentId not available in $select on list endpoint)
      const attListUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(email)}/messages/${msg.id}/attachments`;
      const attRes = await fetch(attListUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (!attRes.ok) {
        const errBody = await attRes.text().catch(() => '');
        console.error(`[EmailIngestion] Attachment list API ${attRes.status}: ${errBody.substring(0, 200)}`);
      }
      if (attRes.ok) {
        const attData = await attRes.json();
        for (const att of attData.value || []) {
          if (att['@odata.type'] !== '#microsoft.graph.fileAttachment' || !att.name) continue;

          // Fetch individual attachment content (contentBytes only available on single-get)
          const singleUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(email)}/messages/${msg.id}/attachments/${att.id}`;
          const singleRes = await fetch(singleUrl, { headers: { Authorization: `Bearer ${token}` } });
          if (!singleRes.ok) {
            console.error(`[EmailIngestion] Attachment content fetch failed: ${singleRes.status} for ${att.name}`);
            continue;
          }
          const attFull = await singleRes.json();
          if (!attFull.contentBytes) {
            console.warn(`[EmailIngestion] No contentBytes for attachment ${att.name}`);
            continue;
          }

          const ext = path.extname(att.name) || '';
          const storedFilename = `${crypto.randomUUID()}${ext}`;
          const buffer = Buffer.from(attFull.contentBytes, 'base64');
          fs.writeFileSync(path.join(UPLOADS_DIR, storedFilename), buffer);

          if (att.isInline && att.contentId) {
            // Inline image (logo, signature image) — map CID to URL for HTML rewriting
            // Strip angle brackets from contentId (Graph API returns <cid>, HTML uses just cid)
            const cleanCid = att.contentId.replace(/^<|>$/g, '');
            inlineMap[cleanCid] = `/uploads/${storedFilename}`;
          } else {
            // Regular file attachment
            attachments.push({
              filename: storedFilename,
              original_filename: att.name,
              mimetype: att.contentType || 'application/octet-stream',
              size_bytes: att.size || buffer.length,
            });
          }
        }
      }
    } catch (err) {
      console.error(`[EmailIngestion] Attachment fetch error:`, err.message);
    }
  }

  // Rewrite cid: references in HTML body to point to saved inline images
  for (const [cid, url] of Object.entries(inlineMap)) {
    const escaped = cid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    body = body.replace(new RegExp(`cid:${escaped}`, 'gi'), url);
  }

  // ── Create ticket or add reply ──────────────────────────────────
  const dbClient = await getClient();
  try {
    await dbClient.query('BEGIN');

    let ticketId;
    let action;

    if (existingTicketId) {
      // ─ ADD REPLY to existing ticket ─
      ticketId = existingTicketId;
      action = 'reply_added';

      const msgResult = await dbClient.query(
        `INSERT INTO ticket_messages (ticket_id, body, is_internal, author_email, author_name)
         VALUES ($1, $2, FALSE, $3, $4) RETURNING id`,
        [ticketId, body, fromAddress, fromName]
      );
      const messageId = msgResult.rows[0].id;

      for (const att of attachments) {
        await dbClient.query(
          `INSERT INTO ticket_attachments (ticket_id, message_id, filename, original_filename, mimetype, size_bytes)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [ticketId, messageId, att.filename, att.original_filename, att.mimetype, att.size_bytes]
        );
      }

      // Update timestamp
      await dbClient.query('UPDATE tickets SET updated_at = NOW() WHERE id = $1', [ticketId]);

      // Reopen if resolved
      const openStatus = await dbClient.query("SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1");
      if (openStatus.rows.length) {
        await dbClient.query(
          `UPDATE tickets SET status_id = $1, resolved_at = NULL
           WHERE id = $2 AND status_id IN (SELECT id FROM ticket_statuses WHERE is_resolved = TRUE)`,
          [openStatus.rows[0].id, ticketId]
        );
      }

      await dbClient.query(
        `INSERT INTO ticket_audit_log (ticket_id, action, metadata)
         VALUES ($1, 'email_reply_received', $2)`,
        [ticketId, JSON.stringify({ from: fromAddress, channel: channel.email })]
      );

    } else {
      // ─ CREATE NEW TICKET ─
      action = 'ticket_created';

      const statusId = (await dbClient.query("SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1")).rows[0]?.id;
      const urgencyId = (await dbClient.query("SELECT id FROM urgency_levels WHERE name = 'Medium' LIMIT 1")).rows[0]?.id;

      const ticketResult = await dbClient.query(
        `INSERT INTO tickets
           (subject, description, status_id, urgency_id,
            requester_email, requester_name,
            source_channel, source_email_channel_id, department_id)
         VALUES ($1, $2, $3, $4, $5, $6, 'email', $7, $8)
         RETURNING *`,
        [subject, body, statusId, urgencyId, fromAddress, fromName, channel.id, channel.default_department_id || null]
      );
      const ticket = ticketResult.rows[0];
      ticketId = ticket.id;

      for (const att of attachments) {
        await dbClient.query(
          `INSERT INTO ticket_attachments (ticket_id, filename, original_filename, mimetype, size_bytes)
           VALUES ($1, $2, $3, $4, $5)`,
          [ticketId, att.filename, att.original_filename, att.mimetype, att.size_bytes]
        );
      }

      await dbClient.query(
        `INSERT INTO ticket_audit_log (ticket_id, action, metadata)
         VALUES ($1, 'created', $2)`,
        [ticketId, JSON.stringify({
          ticket_number: ticket.ticket_number,
          source: 'email',
          channel: channel.email,
          from: fromAddress,
        })]
      );

      // Routing rules — evaluate and apply BEFORE automations
      try {
        const routingOverrides = await evaluateRouting({
          subject,
          requester_email: fromAddress,
          receiving_email: channel.email,
          department_id: ticket.department_id,
        });
        if (routingOverrides.department_id || routingOverrides.assigned_agent_id) {
          const sets = [];
          const vals = [];
          let idx = 1;
          if (routingOverrides.department_id) { sets.push(`department_id = $${idx++}`); vals.push(routingOverrides.department_id); }
          if (routingOverrides.assigned_agent_id) { sets.push(`assigned_agent_id = $${idx++}`); vals.push(routingOverrides.assigned_agent_id); }
          vals.push(ticketId);
          await dbClient.query(`UPDATE tickets SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
        }
      } catch (routeErr) {
        console.error('[EmailIngestion] Routing error:', routeErr.message);
      }

      // Post-create hooks (same as tickets.controller.js)
      setImmediate(async () => {
        try {
          const enriched = await query(
            `SELECT t.*, ts.name as status_name, ul.name as urgency_name,
                    a.display_name as assigned_agent_name, d.name as department_name
             FROM tickets t
             JOIN ticket_statuses ts ON ts.id = t.status_id
             JOIN urgency_levels ul ON ul.id = t.urgency_id
             LEFT JOIN agents a ON a.id = t.assigned_agent_id
             LEFT JOIN departments d ON d.id = t.department_id
             WHERE t.id = $1`,
            [ticketId]
          );
          const enrichedTicket = enriched.rows[0];
          if (enrichedTicket) {
            triggerAutomation('ticket_created', enrichedTicket);
            assignSLA(enrichedTicket);
            notifyTicketCreated(enrichedTicket);
            notifyChannelAgents(channel.id, enrichedTicket);
          }
        } catch (err) {
          console.error('[EmailIngestion] Post-create hook error:', err.message);
        }
      });
    }

    // Dedup log
    await dbClient.query(
      `INSERT INTO email_ingestion_log (channel_id, uid, message_id_header, conversation_id, ticket_id, action, from_address, subject)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (channel_id, uid) DO NOTHING`,
      [channel.id, uid, messageIdHeader, conversationId, ticketId, action, fromAddress, subject.substring(0, 500)]
    );

    await dbClient.query('COMMIT');
    console.log(`[EmailIngestion] ${action} on ${channel.email} → ticket ${ticketId} (${subject.substring(0, 60)})`);

    // Delete email from mailbox after successful import
    if (channel.delete_after_import) {
      try {
        const delToken = await getOAuth2Token();
        const delEmail = channel.imap_username || channel.email;
        const delRes = await fetch(
          `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(delEmail)}/messages/${msg.id}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${delToken}` } }
        );
        if (delRes.ok || delRes.status === 204) {
          console.log(`[EmailIngestion] Deleted email from ${channel.email} mailbox (${subject.substring(0, 40)})`);
        } else {
          console.warn(`[EmailIngestion] Failed to delete email: ${delRes.status}`);
        }
      } catch (delErr) {
        console.error(`[EmailIngestion] Delete email error:`, delErr.message);
      }
    }

  } catch (err) {
    await dbClient.query('ROLLBACK');
    for (const att of attachments) {
      try { fs.unlinkSync(path.join(UPLOADS_DIR, att.filename)); } catch {}
    }
    throw err;
  } finally {
    dbClient.release();
  }
}

// ─── Channel management (called from admin endpoints) ─────────────────────

async function addChannel(channelId) {
  const result = await query('SELECT * FROM email_channels WHERE id = $1', [channelId]);
  if (result.rows.length && result.rows[0].status === 'active' && result.rows[0].imap_username) {
    startPolling(result.rows[0]);
  }
}

async function removeChannel(channelId) {
  stopPolling(channelId);
  await updateChannelStatus(channelId, 'disconnected', null);
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function hashToUid(graphMessageId) {
  const hash = crypto.createHash('sha256').update(graphMessageId).digest();
  // Use first 6 bytes (48 bits) — ~281 trillion unique values, safe as JS Number
  return hash.readUIntBE(0, 6);
}

async function updateChannelStatus(channelId, status, error) {
  try {
    const setConnectedAt = status === 'connected' ? ', last_connected_at = NOW()' : '';
    if (error !== null && error !== undefined) {
      await query(
        `UPDATE email_channels SET connection_status = $1::varchar, last_error = $2${setConnectedAt} WHERE id = $3`,
        [status, error, channelId]
      );
    } else {
      await query(
        `UPDATE email_channels SET connection_status = $1::varchar, last_error = NULL${setConnectedAt} WHERE id = $2`,
        [status, channelId]
      );
    }
  } catch (err) {
    console.error(`[EmailIngestion] updateChannelStatus error:`, err.message);
  }
}

function getStatus() {
  const statuses = {};
  for (const [, state] of pollers) {
    statuses[state.channel.email] = {
      connected: !state.polling || state.consecutiveErrors === 0,
      consecutiveErrors: state.consecutiveErrors,
    };
  }
  return statuses;
}

async function stop() {
  console.log('[EmailIngestion] Shutting down...');
  for (const [channelId] of pollers) {
    stopPolling(channelId);
  }
  console.log('[EmailIngestion] All pollers stopped');
}

module.exports = { start, stop, addChannel, removeChannel, getStatus };
