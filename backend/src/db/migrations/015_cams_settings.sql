-- CAMS (IBMi) connection settings
INSERT INTO settings (grp, key, value) VALUES
  ('cams', 'host',     NULL),
  ('cams', 'port',     '446'),
  ('cams', 'database', NULL),
  ('cams', 'user',     NULL),
  ('cams', 'password', NULL),
  ('cams', 'enabled',  'false')
ON CONFLICT (grp, key) DO NOTHING;
