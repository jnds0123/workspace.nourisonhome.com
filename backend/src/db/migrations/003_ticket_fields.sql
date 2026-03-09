-- Migration 003: Default ticket fields

BEGIN;

INSERT INTO ticket_fields (name, field_key, field_type, options, is_required, sort_order) VALUES
  ('Asset Tag', 'asset_tag', 'text', NULL, FALSE, 1),
  ('Location', 'location', 'select', '["Head Office", "Warehouse", "Remote", "Other"]', FALSE, 2),
  ('Device Type', 'device_type', 'select', '["Desktop", "Laptop", "Phone", "Tablet", "Printer", "Server", "Network Device", "Other"]', FALSE, 3),
  ('Purchase Order Number', 'po_number', 'text', NULL, FALSE, 4),
  ('Vendor', 'vendor', 'text', NULL, FALSE, 5),
  ('Expected Resolution Date', 'expected_resolution_date', 'date', NULL, FALSE, 6);

COMMIT;
