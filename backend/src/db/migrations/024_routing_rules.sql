-- Routing rules for smart ticket assignment
CREATE TABLE IF NOT EXISTS routing_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  criteria_type VARCHAR(50) NOT NULL,
  criteria_value VARCHAR(500) NOT NULL DEFAULT '',
  target_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  target_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routing_rules_active ON routing_rules(is_active, sort_order);
