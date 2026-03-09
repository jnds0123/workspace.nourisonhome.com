-- Migration 012: Add department to teams
BEGIN;

ALTER TABLE teams ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;

GRANT ALL PRIVILEGES ON TABLE teams TO helpdesk;

COMMIT;
