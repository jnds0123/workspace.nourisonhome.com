-- Add default department assignment to email channels
ALTER TABLE email_channels ADD COLUMN IF NOT EXISTS default_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;
