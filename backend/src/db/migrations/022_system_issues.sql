-- System issue/bug tracker for internal feature requests and bug fixes
CREATE TABLE IF NOT EXISTS system_issues (
  id SERIAL PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  type VARCHAR(20) NOT NULL DEFAULT 'bug' CHECK (type IN ('bug', 'feature', 'improvement')),
  priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'deferred')),
  reported_by INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  assigned_to INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_system_issues_status ON system_issues(status);
CREATE INDEX IF NOT EXISTS idx_system_issues_type ON system_issues(type);
