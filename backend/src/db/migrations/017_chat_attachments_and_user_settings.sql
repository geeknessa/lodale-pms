-- Migration 017: Genuine chat attachment storage & persistent user settings/passport extras
-- Safe, additive, idempotent migration (never modifies migrations 000..016)

ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_storage_key TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_name TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_mime TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_size_bytes INTEGER;

ALTER TABLE users ADD COLUMN IF NOT EXISTS settings_json JSONB NOT NULL DEFAULT '{}'::jsonb;
