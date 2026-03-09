-- Migration 006: Ticket Queues, Macros, Snippets

-- Ticket Queues (saved filter presets visible in sidebar)
CREATE TABLE IF NOT EXISTS ticket_queues (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  filters JSONB DEFAULT '{}',
  sort_order INTEGER DEFAULT 0,
  is_system BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed system queues
INSERT INTO ticket_queues (name, description, filters, sort_order, is_system) VALUES
  ('All Open',     'All open tickets',           '{"exclude_resolved": true}',                                  1, true),
  ('Unassigned',   'Tickets not yet assigned',   '{"unassigned": true, "exclude_resolved": true}',              2, true),
  ('My Open',      'Tickets assigned to me',     '{"assigned_to_me": true, "exclude_resolved": true}',          3, true),
  ('High Urgency', 'Critical and high priority', '{"urgency_names": ["Critical", "High"], "exclude_resolved": true}', 4, true)
ON CONFLICT DO NOTHING;

-- Macros (multi-action sequences applied to a ticket)
CREATE TABLE IF NOT EXISTS macros (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  is_shared BOOLEAN DEFAULT TRUE,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS macro_actions (
  id SERIAL PRIMARY KEY,
  macro_id INTEGER REFERENCES macros(id) ON DELETE CASCADE,
  action_type VARCHAR(50) NOT NULL,
  -- action_type values: set_status, set_urgency, assign_agent, assign_department,
  --                     add_label, remove_label, send_reply, add_note
  action_value JSONB NOT NULL,
  sort_order INTEGER DEFAULT 0
);

-- Snippets / Canned Responses
CREATE TABLE IF NOT EXISTS snippets (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  shortcode VARCHAR(100) UNIQUE,
  body TEXT NOT NULL,
  is_shared BOOLEAN DEFAULT TRUE,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_macro_actions_macro_id ON macro_actions(macro_id);
CREATE INDEX IF NOT EXISTS idx_snippets_shortcode ON snippets(shortcode);
CREATE INDEX IF NOT EXISTS idx_ticket_queues_sort ON ticket_queues(sort_order);
