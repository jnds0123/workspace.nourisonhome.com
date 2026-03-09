/**
 * Email Reply Service — sends agent replies to customers via Graph API.
 *
 * When an agent posts a non-internal reply on an IT Support ticket,
 * this service emails the reply to the requester from itsupport@nourison.com.
 */
const { query } = require('../config/database');
const { sendMail } = require('../integrations/outlook/outlook.service');

const MAILBOX = 'itsupport@nourison.com';
const IT_SUPPORT_DEPT_ID = 1;

/**
 * Send agent reply email to the ticket requester (fire-and-forget).
 * Only sends for IT Support department tickets with a requester_email.
 */
async function sendAgentReply(ticketId, messageBody, agentName) {
  try {
    const result = await query(
      `SELECT t.ticket_number, t.subject, t.requester_email, t.requester_name, t.department_id
       FROM tickets t WHERE t.id = $1`,
      [ticketId]
    );
    const ticket = result.rows[0];
    if (!ticket) return;

    // Only IT Support tickets
    if (ticket.department_id !== IT_SUPPORT_DEPT_ID) return;

    // Must have a requester email
    if (!ticket.requester_email) return;

    const subject = `Re: [${ticket.ticket_number}] ${ticket.subject}`;

    const html = `
      <div>
        <p style="margin: 0 0 16px;">${messageBody.replace(/\n/g, '<br>')}</p>
        <hr style="border: none; border-top: 1px solid currentColor; opacity: 0.25; margin: 20px 0;">
        <p style="font-size: 12px; opacity: 0.6;">
          Reply from <strong>${agentName}</strong> — Nourison IT Support<br>
          Ticket: ${ticket.ticket_number}<br>
          <em>Please reply to this email to update your ticket.</em>
        </p>
      </div>
    `.trim();

    await sendMail(MAILBOX, {
      to: [ticket.requester_email],
      subject,
      body: html,
      contentType: 'HTML',
    });

    console.log(`[EmailReply] Sent reply for ${ticket.ticket_number} to ${ticket.requester_email}`);
  } catch (err) {
    console.error(`[EmailReply] Failed to send reply for ticket ${ticketId}:`, err.message);
  }
}

module.exports = { sendAgentReply };
