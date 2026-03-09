-- Attachments for the system issue/bug tracker
CREATE TABLE IF NOT EXISTS system_issue_attachments (
  id SERIAL PRIMARY KEY,
  issue_id INTEGER NOT NULL REFERENCES system_issues(id) ON DELETE CASCADE,
  filename VARCHAR(500) NOT NULL,
  original_filename VARCHAR(500) NOT NULL,
  mimetype VARCHAR(255) NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_si_attachments_issue_id ON system_issue_attachments(issue_id);
