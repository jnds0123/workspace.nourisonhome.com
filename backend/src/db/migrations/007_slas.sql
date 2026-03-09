-- Migration 007: SLA Policies

CREATE TABLE IF NOT EXISTS sla_policies (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  response_time_hours NUMERIC(6,2),    -- first agent reply within X hours
  resolution_time_hours NUMERIC(6,2),  -- ticket resolved within X hours
  urgency_id INTEGER REFERENCES urgency_levels(id) ON DELETE SET NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sla_ticket_tracking (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
  sla_policy_id INTEGER REFERENCES sla_policies(id) ON DELETE SET NULL,
  first_response_due_at TIMESTAMPTZ,
  resolution_due_at TIMESTAMPTZ,
  first_response_at TIMESTAMPTZ,        -- set when first non-internal agent message is added
  resolved_at TIMESTAMPTZ,              -- set when ticket is moved to a resolved status
  first_response_breached BOOLEAN DEFAULT FALSE,
  resolution_breached BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sla_tracking_ticket ON sla_ticket_tracking(ticket_id);
CREATE INDEX IF NOT EXISTS idx_sla_policies_urgency ON sla_policies(urgency_id);
CREATE INDEX IF NOT EXISTS idx_sla_policies_dept ON sla_policies(department_id);
