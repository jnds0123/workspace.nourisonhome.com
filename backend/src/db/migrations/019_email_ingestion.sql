-- Migration 019: Email Ingestion — IMAP IDLE credentials, dedup log, source tracking
BEGIN;

-- Add IMAP credentials and connection tracking to email_channels
ALTER TABLE email_channels
  ADD COLUMN IF NOT EXISTS imap_username VARCHAR(255),
  ADD COLUMN IF NOT EXISTS imap_password_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_uid BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS connection_status VARCHAR(30) DEFAULT 'disconnected'
    CHECK (connection_status IN ('connected', 'disconnected', 'error', 'connecting')),
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS last_connected_at TIMESTAMPTZ;

-- Deduplication / audit log for processed emails
CREATE TABLE IF NOT EXISTS email_ingestion_log (
  id SERIAL PRIMARY KEY,
  channel_id INTEGER NOT NULL REFERENCES email_channels(id) ON DELETE CASCADE,
  uid BIGINT NOT NULL,
  message_id_header VARCHAR(500),
  ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL,
  action VARCHAR(20) NOT NULL CHECK (action IN ('ticket_created', 'reply_added', 'skipped')),
  from_address VARCHAR(255),
  subject VARCHAR(500),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_ingestion_channel_uid
  ON email_ingestion_log(channel_id, uid);
CREATE INDEX IF NOT EXISTS idx_email_ingestion_message_id
  ON email_ingestion_log(message_id_header);
CREATE INDEX IF NOT EXISTS idx_email_ingestion_ticket
  ON email_ingestion_log(ticket_id);

-- Source tracking on tickets
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS source_channel VARCHAR(20) DEFAULT 'manual'
    CHECK (source_channel IN ('manual', 'email', 'phone', 'chat', 'api')),
  ADD COLUMN IF NOT EXISTS source_email_channel_id INTEGER REFERENCES email_channels(id) ON DELETE SET NULL;

-- Grant permissions
GRANT ALL PRIVILEGES ON TABLE email_ingestion_log TO helpdesk;
GRANT USAGE, SELECT ON SEQUENCE email_ingestion_log_id_seq TO helpdesk;

COMMIT;
