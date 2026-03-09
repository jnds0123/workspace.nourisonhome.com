-- Microsoft Teams integration settings
INSERT INTO settings (grp, key, value) VALUES
  ('teams', 'enabled',                  'false'),
  ('teams', 'incoming_webhook_url',     NULL),
  ('teams', 'outgoing_webhook_secret',  NULL),
  ('teams', 'events_ticket_created',    'true'),
  ('teams', 'events_ticket_assigned',   'true'),
  ('teams', 'events_status_changed',    'true'),
  ('teams', 'events_urgency_escalated', 'true'),
  ('teams', 'events_sla_breach',        'true')
ON CONFLICT (grp, key) DO NOTHING;
