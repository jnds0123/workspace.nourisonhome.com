-- Add super_admin role and promote existing admins
BEGIN;

-- Drop and re-add the CHECK constraint to include super_admin
ALTER TABLE agents DROP CONSTRAINT IF EXISTS agents_role_check;
ALTER TABLE agents ADD CONSTRAINT agents_role_check
  CHECK (role IN ('agent', 'admin', 'supervisor', 'super_admin'));

-- Promote all current admins to super_admin
UPDATE agents SET role = 'super_admin' WHERE role = 'admin';

COMMIT;
