-- Migration 011: Email Channels
BEGIN;

CREATE TABLE IF NOT EXISTS email_channels (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  imap_server VARCHAR(255),
  port INTEGER DEFAULT 993,
  encryption VARCHAR(20) DEFAULT 'SSL/TLS',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed the two existing accounts
INSERT INTO email_channels (name, email, imap_server) VALUES
  ('IT Helpdesk', 'helpdesk@nourison.com', 'imap.office365.com'),
  ('IT Alerts', 'it-alerts@nourison.com', 'imap.office365.com')
ON CONFLICT (email) DO NOTHING;

-- Grant permissions to helpdesk user
GRANT ALL PRIVILEGES ON TABLE email_channels TO helpdesk;
GRANT USAGE, SELECT ON SEQUENCE email_channels_id_seq TO helpdesk;

COMMIT;
