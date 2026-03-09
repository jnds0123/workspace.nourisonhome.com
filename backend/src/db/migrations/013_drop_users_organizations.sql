BEGIN;

-- Remove FK columns from tickets first (before dropping referenced tables)
ALTER TABLE tickets DROP COLUMN IF EXISTS requester_user_id;
ALTER TABLE tickets DROP COLUMN IF EXISTS organization_id;

-- Drop the tables (indexes and triggers drop automatically with CASCADE)
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS organizations CASCADE;

COMMIT;
