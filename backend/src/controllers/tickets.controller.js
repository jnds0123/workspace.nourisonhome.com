const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const { triggerAutomation } = require('../services/automationEngine');
const { assignSLA, recordFirstResponse, recordResolution } = require('../services/slaEngine');
const { notifyTicketCreated, notifyTicketAssigned, notifyStatusChanged, notifyUrgencyEscalated } = require('../services/teamsNotifier');
const { sendAgentReply } = require('../services/emailReplyService');

const list = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const {
    status, urgency, assigned_agent_id,
    label_id, q, sort = 'created_at', order = 'desc'
  } = req.query;

  const conditions = ['1=1'];
  const params = [];
  let paramCount = 0;

  // Department-scoped visibility: non-super_admin only sees tickets in their department
  if (req.agent.role !== 'super_admin' && req.agent.department_id) {
    conditions.push(`t.department_id = $${++paramCount}`);
    params.push(req.agent.department_id);
  }

  if (status) {
    const statuses = status.split(',').map(s => parseInt(s)).filter(Boolean);
    if (statuses.length) {
      conditions.push(`t.status_id = ANY($${++paramCount}::int[])`);
      params.push(statuses);
    }
  }
  if (urgency) {
    conditions.push(`t.urgency_id = $${++paramCount}`);
    params.push(parseInt(urgency));
  }
  if (assigned_agent_id === 'me') {
    conditions.push(`t.assigned_agent_id = $${++paramCount}`);
    params.push(req.agent.id);
  } else if (assigned_agent_id === 'unassigned') {
    conditions.push(`t.assigned_agent_id IS NULL`);
  } else if (assigned_agent_id) {
    conditions.push(`t.assigned_agent_id = $${++paramCount}`);
    params.push(parseInt(assigned_agent_id));
  }
  if (label_id) {
    conditions.push(`EXISTS (SELECT 1 FROM ticket_labels tl WHERE tl.ticket_id = t.id AND tl.label_id = $${++paramCount})`);
    params.push(parseInt(label_id));
  }
  if (q) {
    conditions.push(`t.search_vector @@ plainto_tsquery('english', $${++paramCount})`);
    params.push(q);
  }

  const validSorts = ['created_at', 'updated_at', 'ticket_number', 'urgency_id', 'status_id'];
  const validOrders = ['asc', 'desc'];
  const sortCol = validSorts.includes(sort) ? `t.${sort}` : 't.created_at';
  const sortDir = validOrders.includes(order.toLowerCase()) ? order.toUpperCase() : 'DESC';

  const whereClause = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*) FROM tickets t WHERE ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count);

  const ticketsResult = await query(
    `SELECT t.id, t.ticket_number, t.subject, t.created_at, t.updated_at,
            ts.name as status_name, ts.color as status_color,
            ul.name as urgency_name, ul.color as urgency_color,
            a.display_name as assigned_agent_name,
            t.requester_name as requester_name_manual,
            t.requester_email as requester_email_manual,
            (SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color))
             FROM ticket_labels tl JOIN labels l ON l.id = tl.label_id
             WHERE tl.ticket_id = t.id) as labels
     FROM tickets t
     JOIN ticket_statuses ts ON ts.id = t.status_id
     JOIN urgency_levels ul ON ul.id = t.urgency_id
     LEFT JOIN agents a ON a.id = t.assigned_agent_id
     WHERE ${whereClause}
     ORDER BY ${sortCol} ${sortDir}
     LIMIT $${++paramCount} OFFSET $${++paramCount}`,
    [...params, limit, offset]
  );

  res.setHeader('X-Total-Count', total);
  res.json({
    data: ticketsResult.rows,
    meta: paginationMeta(total, page, limit),
  });
});

const create = asyncHandler(async (req, res) => {
  const {
    subject, description, status_id, urgency_id, department_id,
    assigned_agent_id, requester_email, requester_name,
    custom_fields = {}, due_date, label_ids = []
  } = req.body;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const statusId = status_id || (await client.query("SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1")).rows[0]?.id;
    const urgencyId = urgency_id || (await client.query("SELECT id FROM urgency_levels WHERE name = 'Medium' LIMIT 1")).rows[0]?.id;

    const result = await client.query(
      `INSERT INTO tickets
         (subject, description, status_id, urgency_id, department_id,
          assigned_agent_id, requester_email, requester_name,
          custom_fields, due_date, created_by_agent_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [subject, description, statusId, urgencyId, department_id,
       assigned_agent_id, requester_email, requester_name,
       JSON.stringify(custom_fields), due_date, req.agent.id]
    );

    const ticket = result.rows[0];

    if (label_ids.length) {
      const labelValues = label_ids.map((lid, i) => `($1, $${i + 2})`).join(', ');
      await client.query(
        `INSERT INTO ticket_labels (ticket_id, label_id) VALUES ${labelValues}`,
        [ticket.id, ...label_ids]
      );
    }

    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, metadata)
       VALUES ($1, $2, 'created', $3)`,
      [ticket.id, req.agent.id, JSON.stringify({ ticket_number: ticket.ticket_number })]
    );

    await client.query('COMMIT');

    // Enrich ticket with names for notifications
    const enriched = await query(
      `SELECT t.*, ts.name as status_name, ul.name as urgency_name,
              a.display_name as assigned_agent_name, d.name as department_name
       FROM tickets t
       JOIN ticket_statuses ts ON ts.id = t.status_id
       JOIN urgency_levels ul ON ul.id = t.urgency_id
       LEFT JOIN agents a ON a.id = t.assigned_agent_id
       LEFT JOIN departments d ON d.id = t.department_id
       WHERE t.id = $1`,
      [ticket.id]
    );
    const enrichedTicket = enriched.rows[0] || ticket;

    // Post-create hooks (non-fatal)
    setImmediate(() => {
      triggerAutomation('ticket_created', enrichedTicket);
      assignSLA(enrichedTicket);
      notifyTicketCreated(enrichedTicket);
    });

    res.status(201).json(ticket);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT t.*,
            ts.name as status_name, ts.color as status_color, ts.is_resolved,
            ul.name as urgency_name, ul.color as urgency_color,
            a.display_name as assigned_agent_name, a.email as assigned_agent_email,
            a.presence as assigned_agent_presence,
            d.name as department_name,
            (SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color))
             FROM ticket_labels tl JOIN labels l ON l.id = tl.label_id
             WHERE tl.ticket_id = t.id) as labels,
            (SELECT json_agg(json_build_object(
              'id', att.id, 'filename', att.filename, 'original_filename', att.original_filename,
              'mimetype', att.mimetype, 'size_bytes', att.size_bytes))
             FROM ticket_attachments att
             WHERE att.ticket_id = t.id AND att.message_id IS NULL) as attachments
     FROM tickets t
     JOIN ticket_statuses ts ON ts.id = t.status_id
     JOIN urgency_levels ul ON ul.id = t.urgency_id
     LEFT JOIN agents a ON a.id = t.assigned_agent_id
     LEFT JOIN departments d ON d.id = t.department_id
     WHERE t.id = $1`,
    [id]
  );

  if (!result.rows.length) throw ApiError.notFound('Ticket not found');
  res.json(result.rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  const existing = await query('SELECT * FROM tickets WHERE id = $1', [id]);
  if (!existing.rows.length) throw ApiError.notFound('Ticket not found');

  const ticket = existing.rows[0];
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const fields = ['subject', 'description', 'status_id', 'urgency_id', 'department_id',
                    'assigned_agent_id', 'requester_email', 'requester_name',
                    'custom_fields', 'due_date'];

    const setClauses = [];
    const params = [];
    let paramCount = 0;

    for (const field of fields) {
      if (field in updates) {
        const value = field === 'custom_fields' ? JSON.stringify(updates[field]) : updates[field];
        setClauses.push(`${field} = $${++paramCount}`);
        params.push(value);
      }
    }

    // Handle resolved/closed timestamps
    if (updates.status_id) {
      const statusResult = await client.query('SELECT is_resolved FROM ticket_statuses WHERE id = $1', [updates.status_id]);
      if (statusResult.rows[0]?.is_resolved && !ticket.resolved_at) {
        setClauses.push(`resolved_at = NOW()`);
      }
    }

    if (setClauses.length) {
      params.push(id);
      await client.query(
        `UPDATE tickets SET ${setClauses.join(', ')} WHERE id = $${++paramCount}`,
        params
      );
    }

    // Handle label updates
    if ('label_ids' in updates) {
      await client.query('DELETE FROM ticket_labels WHERE ticket_id = $1', [id]);
      if (updates.label_ids.length) {
        const labelValues = updates.label_ids.map((lid, i) => `($1, $${i + 2})`).join(', ');
        await client.query(
          `INSERT INTO ticket_labels (ticket_id, label_id) VALUES ${labelValues}`,
          [id, ...updates.label_ids]
        );
      }
    }

    // Audit log for key field changes
    const auditFields = ['status_id', 'urgency_id', 'assigned_agent_id'];
    for (const field of auditFields) {
      if (field in updates && updates[field] !== ticket[field]) {
        await client.query(
          `INSERT INTO ticket_audit_log (ticket_id, agent_id, action, field_name, old_value, new_value)
           VALUES ($1, $2, 'updated', $3, $4, $5)`,
          [id, req.agent.id, field, String(ticket[field]), String(updates[field])]
        );
      }
    }

    await client.query('COMMIT');

    // Check SLA resolution if status changed
    if (updates.status_id) {
      const statusResult = await query('SELECT is_resolved FROM ticket_statuses WHERE id = $1', [updates.status_id]);
      if (statusResult.rows[0]?.is_resolved) {
        setImmediate(() => recordResolution(parseInt(id)));
      }
    }

    const updated = await query(
      `SELECT t.*, ts.name as status_name, ts.color as status_color,
              ul.name as urgency_name, ul.color as urgency_color,
              a.display_name as assigned_agent_name
       FROM tickets t
       JOIN ticket_statuses ts ON ts.id = t.status_id
       JOIN urgency_levels ul ON ul.id = t.urgency_id
       LEFT JOIN agents a ON a.id = t.assigned_agent_id
       WHERE t.id = $1`,
      [id]
    );

    const updatedTicket = updated.rows[0];

    // Post-update hooks (non-fatal)
    setImmediate(async () => {
      triggerAutomation('ticket_updated', updatedTicket);

      // Teams notifications for specific field changes
      if ('assigned_agent_id' in updates && updates.assigned_agent_id !== ticket.assigned_agent_id) {
        notifyTicketAssigned(updatedTicket);
      }
      if ('status_id' in updates && updates.status_id !== ticket.status_id) {
        // Get old status name
        const oldStatusResult = await query('SELECT name FROM ticket_statuses WHERE id = $1', [ticket.status_id]);
        notifyStatusChanged(updatedTicket, oldStatusResult.rows[0]?.name);
      }
      if ('urgency_id' in updates && updates.urgency_id !== ticket.urgency_id) {
        const oldUrgencyResult = await query('SELECT name FROM urgency_levels WHERE id = $1', [ticket.urgency_id]);
        notifyUrgencyEscalated(updatedTicket, oldUrgencyResult.rows[0]?.name);
      }
    });

    res.json(updatedTicket);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query('DELETE FROM tickets WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw ApiError.notFound('Ticket not found');
  res.json({ message: 'Ticket deleted', id });
});

// Messages
const listMessages = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const includeInternal = req.agent ? true : false;

  const result = await query(
    `SELECT m.*, a.display_name as author_agent_name, a.email as author_agent_email,
            (SELECT json_agg(json_build_object(
              'id', att.id, 'filename', att.filename, 'original_filename', att.original_filename,
              'mimetype', att.mimetype, 'size_bytes', att.size_bytes
            ))
             FROM ticket_attachments att WHERE att.message_id = m.id) as attachments
     FROM ticket_messages m
     LEFT JOIN agents a ON a.id = m.author_agent_id
     WHERE m.ticket_id = $1 ${includeInternal ? '' : 'AND m.is_internal = FALSE'}
     ORDER BY m.created_at ASC`,
    [id]
  );

  res.json(result.rows);
});

const createMessage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { body = '', is_internal = false } = req.body;
  const files = req.files || [];

  if (!body.trim() && files.length === 0) {
    throw ApiError.badRequest('Message body or at least one attachment is required');
  }

  const ticketExists = await query('SELECT id FROM tickets WHERE id = $1', [id]);
  if (!ticketExists.rows.length) throw ApiError.notFound('Ticket not found');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO ticket_messages (ticket_id, body, is_internal, author_agent_id, author_email, author_name)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id, body, is_internal, req.agent.id, req.agent.email, req.agent.display_name]
    );

    const messageId = result.rows[0].id;

    // Save attachments
    const attachments = [];
    for (const file of files) {
      const attResult = await client.query(
        `INSERT INTO ticket_attachments (ticket_id, message_id, filename, original_filename, mimetype, size_bytes, uploaded_by_agent_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [id, messageId, file.filename, file.originalname, file.mimetype, file.size, req.agent.id]
      );
      attachments.push(attResult.rows[0]);
    }

    // Update ticket updated_at
    await client.query('UPDATE tickets SET updated_at = NOW() WHERE id = $1', [id]);

    // If it's a reply, potentially change status to "Awaiting User"
    if (!is_internal) {
      const awaitingResult = await client.query(
        "SELECT id FROM ticket_statuses WHERE name = 'Awaiting User' LIMIT 1"
      );
      if (awaitingResult.rows.length) {
        await client.query(
          `UPDATE tickets SET status_id = $1 WHERE id = $2 AND status_id = (
             SELECT id FROM ticket_statuses WHERE name = 'Open' LIMIT 1
           )`,
          [awaitingResult.rows[0].id, id]
        );
      }
    }

    await client.query(
      `INSERT INTO ticket_audit_log (ticket_id, agent_id, action)
       VALUES ($1, $2, $3)`,
      [id, req.agent.id, is_internal ? 'internal_note' : 'replied']
    );

    await client.query('COMMIT');

    // Track SLA first response (non-fatal)
    if (!is_internal) {
      setImmediate(() => recordFirstResponse(parseInt(id)));
      setImmediate(() => sendAgentReply(parseInt(id), body, req.agent.display_name));
    }

    res.status(201).json({ ...result.rows[0], attachments });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

const listAudit = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT al.*, a.display_name as agent_name
     FROM ticket_audit_log al
     LEFT JOIN agents a ON a.id = al.agent_id
     WHERE al.ticket_id = $1
     ORDER BY al.created_at ASC`,
    [id]
  );
  res.json(result.rows);
});

module.exports = { list, create, getOne, update, remove, listMessages, createMessage, listAudit };
