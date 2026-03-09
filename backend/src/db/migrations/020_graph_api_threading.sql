-- Add conversation_id column for Graph API email threading
ALTER TABLE email_ingestion_log ADD COLUMN IF NOT EXISTS conversation_id VARCHAR(500);
CREATE INDEX IF NOT EXISTS idx_email_ingestion_conversation ON email_ingestion_log(conversation_id) WHERE conversation_id IS NOT NULL;
