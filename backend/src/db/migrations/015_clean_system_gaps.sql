-- 015_clean_system_gaps.sql
-- Adds columns and constraints required for clean-system conformance across
-- invitations (including admin invites), notification indicators, F4 application/lease
-- lifecycle, F5 rent reminders, F6 maintenance fields, and F9 review moderation.

DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'invite_tokens'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE invite_tokens DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE invite_tokens
  ADD CONSTRAINT invite_tokens_role_check CHECK (role IN ('manager', 'tenant', 'admin'));

ALTER TABLE invite_tokens
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS invited_name TEXT,
  ADD COLUMN IF NOT EXISTS role_level VARCHAR(20);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS admin_role_level VARCHAR(20) DEFAULT 'senior';

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'update',
  ADD COLUMN IF NOT EXISTS category VARCHAR(40),
  ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS entity_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS entity_id TEXT;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unresolved
  ON notifications (user_id, category, kind)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_entity
  ON notifications (entity_type, entity_id)
  WHERE resolved_at IS NULL;

ALTER TABLE property_applications
  ADD COLUMN IF NOT EXISTS unit_id UUID,
  ADD COLUMN IF NOT EXISTS info_request_message TEXT,
  ADD COLUMN IF NOT EXISTS info_response TEXT,
  ADD COLUMN IF NOT EXISTS manager_recommendation VARCHAR(30),
  ADD COLUMN IF NOT EXISTS manager_recommendation_note TEXT,
  ADD COLUMN IF NOT EXISTS manager_recommended_by UUID;

ALTER TABLE leases
  ADD COLUMN IF NOT EXISTS change_requests JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS revisions JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS move_in_checklist JSONB,
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deposit_decision VARCHAR(30),
  ADD COLUMN IF NOT EXISTS deposit_deduction_kobo BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_note TEXT,
  ADD COLUMN IF NOT EXISTS waive_unpaid_reason TEXT;

ALTER TABLE maintenance_requests
  ADD COLUMN IF NOT EXISTS unit_id UUID,
  ADD COLUMN IF NOT EXISTS category VARCHAR(60),
  ADD COLUMN IF NOT EXISTS estimated_cost_kobo BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS actual_cost_kobo BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS assigned_contractor TEXT,
  ADD COLUMN IF NOT EXISTS resolution_note TEXT;

ALTER TABLE ratings
  ADD COLUMN IF NOT EXISTS moderation_action VARCHAR(30),
  ADD COLUMN IF NOT EXISTS moderation_note TEXT,
  ADD COLUMN IF NOT EXISTS moderated_by UUID,
  ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL,
  reminder_key VARCHAR(40) NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (invoice_id, reminder_key)
);
