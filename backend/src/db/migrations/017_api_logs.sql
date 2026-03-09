-- API request logging table
CREATE TABLE IF NOT EXISTS api_logs (
  id          SERIAL PRIMARY KEY,
  request_id  VARCHAR(36),
  method      VARCHAR(10) NOT NULL,
  url         TEXT NOT NULL,
  status      INTEGER,
  duration_ms INTEGER,
  auth_mode   VARCHAR(20),
  agent_id    INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  ip          VARCHAR(45),
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_logs_created_at ON api_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_method ON api_logs (method);
CREATE INDEX IF NOT EXISTS idx_api_logs_status ON api_logs (status);
