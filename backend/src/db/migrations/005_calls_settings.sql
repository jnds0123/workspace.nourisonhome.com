-- Migration 005: 3CX call integration — settings + call_logs tables

-- Settings key/value store
CREATE TABLE IF NOT EXISTS settings (
  id         SERIAL PRIMARY KEY,
  grp        VARCHAR(50)  NOT NULL,
  key        VARCHAR(100) NOT NULL,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (grp, key)
);

-- Seed default settings
INSERT INTO settings (grp, key, value) VALUES
  ('3cx', 'server_url',      NULL),
  ('3cx', 'webhook_secret',  NULL),
  ('3cx', 'enabled',         'false'),
  ('customer_db', 'host',     NULL),
  ('customer_db', 'port',     '5432'),
  ('customer_db', 'database', NULL),
  ('customer_db', 'user',     NULL),
  ('customer_db', 'password', NULL),
  ('customer_db', 'enabled',  'false')
ON CONFLICT (grp, key) DO NOTHING;

-- Call logs
CREATE TABLE IF NOT EXISTS call_logs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id          VARCHAR(100) UNIQUE,
  direction        VARCHAR(10),
  phone_number     VARCHAR(50),
  caller_name      VARCHAR(200),
  customer_account VARCHAR(100),
  agent_id         INTEGER REFERENCES agents(id),
  ticket_id        INTEGER REFERENCES tickets(id),
  status           VARCHAR(20),
  started_at       TIMESTAMPTZ,
  answered_at      TIMESTAMPTZ,
  ended_at         TIMESTAMPTZ,
  duration_secs    INTEGER,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS call_logs_phone_idx ON call_logs(phone_number);
CREATE INDEX IF NOT EXISTS call_logs_agent_idx ON call_logs(agent_id);
