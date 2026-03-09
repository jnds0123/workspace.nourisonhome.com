-- Migration 030: Add delete_after_import option to email channels
ALTER TABLE email_channels ADD COLUMN IF NOT EXISTS delete_after_import BOOLEAN NOT NULL DEFAULT FALSE;
