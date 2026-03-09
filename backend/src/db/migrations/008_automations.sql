-- Migration 008: Business Rules / Automation Engine

CREATE TABLE IF NOT EXISTS automation_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  trigger_event VARCHAR(50) NOT NULL,   -- ticket_created | ticket_updated
  condition_match VARCHAR(10) DEFAULT 'all',  -- all | any
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS automation_conditions (
  id SERIAL PRIMARY KEY,
  rule_id INTEGER REFERENCES automation_rules(id) ON DELETE CASCADE,
  field VARCHAR(100) NOT NULL,
  -- field values: subject, description, urgency_id, department_id,
  --               requester_email, status_id, label_id, assigned_agent_id
  operator VARCHAR(50) NOT NULL,
  -- operator values: contains, not_contains, equals, not_equals, is_set, is_not_set
  value TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS automation_actions (
  id SERIAL PRIMARY KEY,
  rule_id INTEGER REFERENCES automation_rules(id) ON DELETE CASCADE,
  action_type VARCHAR(50) NOT NULL,
  -- action_type values: assign_agent, assign_department, set_status,
  --                     set_urgency, add_label, send_reply
  action_value JSONB NOT NULL,
  sort_order INTEGER DEFAULT 0
);

-- Sample starter rule: auto-assign password-related tickets
INSERT INTO automation_rules (name, description, trigger_event, condition_match, is_active, sort_order)
VALUES (
  'Auto-assign: Password Resets',
  'Automatically assigns tickets about password resets to the IT Help Desk queue',
  'ticket_created',
  'any',
  false,
  1
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_automation_conditions_rule ON automation_conditions(rule_id);
CREATE INDEX IF NOT EXISTS idx_automation_actions_rule ON automation_actions(rule_id);
CREATE INDEX IF NOT EXISTS idx_automation_rules_active ON automation_rules(is_active, trigger_event);
