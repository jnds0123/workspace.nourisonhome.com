-- Email channel notification subscriptions
-- Controls which agents get notified when a ticket arrives on a specific email channel
CREATE TABLE IF NOT EXISTS email_channel_notifications (
  id SERIAL PRIMARY KEY,
  channel_id INTEGER NOT NULL REFERENCES email_channels(id) ON DELETE CASCADE,
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  notify_new_ticket BOOLEAN NOT NULL DEFAULT true,
  notify_reply BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(channel_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_ecn_channel ON email_channel_notifications(channel_id);

-- General in-app notifications for agents
CREATE TABLE IF NOT EXISTS agent_notifications (
  id SERIAL PRIMARY KEY,
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL DEFAULT 'email_ticket',
  title VARCHAR(500) NOT NULL,
  body TEXT,
  ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_notif_agent ON agent_notifications(agent_id, is_read, created_at DESC);
