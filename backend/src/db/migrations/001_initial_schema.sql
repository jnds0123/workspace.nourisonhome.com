-- Migration 001: Initial Schema
-- Nourison IT Helpdesk

BEGIN;

-- Departments
CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO departments (name) VALUES ('IT Support');

-- Agents (Nourison IT team)
CREATE TABLE agents (
  id SERIAL PRIMARY KEY,
  azure_object_id VARCHAR(255) UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  display_name VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'agent' CHECK (role IN ('agent', 'admin', 'supervisor')),
  department_id INTEGER REFERENCES departments(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  presence VARCHAR(20) NOT NULL DEFAULT 'offline' CHECK (presence IN ('online', 'away', 'offline')),
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Agent sessions (for JWT revocation)
CREATE TABLE agent_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  refresh_token_hash VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_agent_sessions_agent_id ON agent_sessions(agent_id);
CREATE INDEX idx_agent_sessions_refresh_token ON agent_sessions(refresh_token_hash);

-- Urgency levels
CREATE TABLE urgency_levels (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  color VARCHAR(7) NOT NULL DEFAULT '#6b7280',
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO urgency_levels (name, color, sort_order) VALUES
  ('Critical', '#dc2626', 1),
  ('High', '#ea580c', 2),
  ('Medium', '#ca8a04', 3),
  ('Low', '#16a34a', 4);

-- Ticket statuses
CREATE TABLE ticket_statuses (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  color VARCHAR(7) NOT NULL DEFAULT '#6b7280',
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO ticket_statuses (name, color, is_resolved, sort_order) VALUES
  ('Open', '#2563eb', FALSE, 1),
  ('Awaiting User', '#7c3aed', FALSE, 2),
  ('Waiting for Parts', '#b45309', FALSE, 3),
  ('Waiting for PO Approval', '#0e7490', FALSE, 4),
  ('Resolved', '#16a34a', TRUE, 5),
  ('Completed', '#15803d', TRUE, 6),
  ('Spam', '#6b7280', TRUE, 7),
  ('Archived', '#374151', TRUE, 8);

-- Labels
CREATE TABLE labels (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  color VARCHAR(7) NOT NULL DEFAULT '#6b7280',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Organizations (CRM)
CREATE TABLE organizations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  domain VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organizations_name ON organizations(name);

-- Users (end-user requesters)
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  display_name VARCHAR(255) NOT NULL,
  azure_object_id VARCHAR(255) UNIQUE,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
  phone VARCHAR(50),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_organization ON users(organization_id);

-- Custom ticket field definitions
CREATE TABLE ticket_fields (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  field_key VARCHAR(100) NOT NULL UNIQUE,
  field_type VARCHAR(20) NOT NULL CHECK (field_type IN ('text', 'textarea', 'select', 'multiselect', 'date', 'checkbox', 'number')),
  options JSONB,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ticket number sequence
CREATE SEQUENCE ticket_number_seq START 1;

-- Tickets (core table)
CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  ticket_number VARCHAR(20) NOT NULL UNIQUE,
  subject VARCHAR(500) NOT NULL,
  description TEXT,
  status_id INTEGER NOT NULL REFERENCES ticket_statuses(id),
  urgency_id INTEGER NOT NULL REFERENCES urgency_levels(id),
  department_id INTEGER REFERENCES departments(id),
  assigned_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  requester_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  requester_email VARCHAR(255),
  requester_name VARCHAR(255),
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
  custom_fields JSONB NOT NULL DEFAULT '{}',
  due_date TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_vector TSVECTOR
);

-- Auto-generate ticket numbers
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS TRIGGER AS $$
DECLARE
  next_num INTEGER;
BEGIN
  SELECT nextval('ticket_number_seq') INTO next_num;
  NEW.ticket_number := 'TKT-' || LPAD(next_num::TEXT, 5, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_ticket_number
  BEFORE INSERT ON tickets
  FOR EACH ROW
  WHEN (NEW.ticket_number IS NULL OR NEW.ticket_number = '')
  EXECUTE FUNCTION generate_ticket_number();

-- Update search vector
CREATE OR REPLACE FUNCTION update_ticket_search_vector()
RETURNS TRIGGER AS $$
BEGIN
  NEW.search_vector := to_tsvector('english',
    COALESCE(NEW.subject, '') || ' ' ||
    COALESCE(NEW.description, '') || ' ' ||
    COALESCE(NEW.ticket_number, '') || ' ' ||
    COALESCE(NEW.requester_email, '') || ' ' ||
    COALESCE(NEW.requester_name, '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_tickets_search
  BEFORE INSERT OR UPDATE ON tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_ticket_search_vector();

CREATE INDEX idx_tickets_search_vector ON tickets USING GIN(search_vector);
CREATE INDEX idx_tickets_status ON tickets(status_id);
CREATE INDEX idx_tickets_urgency ON tickets(urgency_id);
CREATE INDEX idx_tickets_assigned_agent ON tickets(assigned_agent_id);
CREATE INDEX idx_tickets_requester_user ON tickets(requester_user_id);
CREATE INDEX idx_tickets_created_at ON tickets(created_at DESC);
CREATE INDEX idx_tickets_ticket_number ON tickets(ticket_number);

-- Ticket-Label pivot
CREATE TABLE ticket_labels (
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (ticket_id, label_id)
);

-- Ticket messages (replies + internal notes)
CREATE TABLE ticket_messages (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  author_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  author_email VARCHAR(255),
  author_name VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ticket_messages_ticket_id ON ticket_messages(ticket_id);
CREATE INDEX idx_ticket_messages_created_at ON ticket_messages(created_at);

-- Ticket audit log
CREATE TABLE ticket_audit_log (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  field_name VARCHAR(100),
  old_value TEXT,
  new_value TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_log_ticket_id ON ticket_audit_log(ticket_id);
CREATE INDEX idx_audit_log_created_at ON ticket_audit_log(created_at DESC);

-- Ticket attachments
CREATE TABLE ticket_attachments (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  message_id INTEGER REFERENCES ticket_messages(id) ON DELETE SET NULL,
  filename VARCHAR(500) NOT NULL,
  original_filename VARCHAR(500) NOT NULL,
  mimetype VARCHAR(255) NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attachments_ticket_id ON ticket_attachments(ticket_id);

-- Update updated_at triggers
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER agents_updated_at BEFORE UPDATE ON agents FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER organizations_updated_at BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tickets_updated_at BEFORE UPDATE ON tickets FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER ticket_messages_updated_at BEFORE UPDATE ON ticket_messages FOR EACH ROW EXECUTE FUNCTION update_updated_at();

COMMIT;
