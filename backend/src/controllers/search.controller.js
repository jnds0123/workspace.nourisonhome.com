const { query } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler');

const search = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) return res.json({ tickets: [] });

  const searchTerm = q.trim();

  const tickets = await query(
    `SELECT t.id, t.ticket_number, t.subject, t.created_at,
            ts.name as status_name, ts.color as status_color,
            ul.name as urgency_name, ul.color as urgency_color,
            ts_rank(t.search_vector, plainto_tsquery('english', $1)) as rank
     FROM tickets t
     JOIN ticket_statuses ts ON ts.id = t.status_id
     JOIN urgency_levels ul ON ul.id = t.urgency_id
     WHERE t.search_vector @@ plainto_tsquery('english', $1)
     ORDER BY rank DESC
     LIMIT 10`,
    [searchTerm]
  );

  res.json({
    tickets: tickets.rows,
  });
});

module.exports = { search };
