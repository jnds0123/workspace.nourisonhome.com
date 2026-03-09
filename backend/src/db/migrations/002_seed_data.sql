-- Migration 002: Seed Data
-- Default labels and initial configuration

BEGIN;

INSERT INTO labels (name, color) VALUES
  ('Hardware', '#dc2626'),
  ('Software', '#2563eb'),
  ('Network', '#16a34a'),
  ('Email', '#7c3aed'),
  ('Printer', '#ea580c'),
  ('Access Request', '#0e7490'),
  ('VPN', '#6366f1'),
  ('New Employee', '#d97706'),
  ('Password Reset', '#be185d'),
  ('Urgent Follow-up', '#dc2626');

COMMIT;
