CREATE TABLE IF NOT EXISTS escalation_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  trigger_type VARCHAR(50) NOT NULL,
  trigger_duration_minutes INT,
  escalate_to_agent_id INT REFERENCES agents(id) ON DELETE SET NULL,
  escalate_to_department_id INT REFERENCES departments(id) ON DELETE SET NULL,
  send_email BOOLEAN DEFAULT TRUE,
  notify_email VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
