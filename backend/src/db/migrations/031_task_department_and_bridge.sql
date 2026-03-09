-- Add department_id to tasks for cross-department task management
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;

-- Backfill: set department_id from the assigned agent's department
UPDATE tasks t
  SET department_id = a.department_id
  FROM agents a
  WHERE t.assigned_to_agent_id = a.id AND t.department_id IS NULL AND a.department_id IS NOT NULL;

-- Track origin for converted items
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS converted_from_ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS converted_from_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
