-- 007_maintenance_chat_notifications_managers_admin.sql
-- Rollback note: Drop maintenance_comments, recurring_services, notification_preferences, notification_templates,
-- manager_approvals, support_tickets, platform_settings, job_runs, and triggers.

-- Maintenance alignment
ALTER TABLE maintenance_requests
  ADD COLUMN IF NOT EXISTS category VARCHAR(60) DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS urgency VARCHAR(30) DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS assigned_to_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS estimated_cost_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS actual_cost_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reopened_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS auto_close_at TIMESTAMPTZ;

UPDATE maintenance_requests
SET
  estimated_cost_kobo = COALESCE(NULLIF(estimated_cost_kobo, 0), ROUND(COALESCE(estimated_cost, 0) * 100)::bigint),
  actual_cost_kobo = COALESCE(NULLIF(actual_cost_kobo, 0), ROUND(COALESCE(actual_cost, 0) * 100)::bigint)
WHERE estimated_cost_kobo = 0 OR actual_cost_kobo = 0;

CREATE INDEX IF NOT EXISTS idx_maintenance_property ON maintenance_requests (property_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_tenant ON maintenance_requests (tenant_id);

CREATE TABLE IF NOT EXISTS maintenance_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_comments_req ON maintenance_comments (request_id, created_at);

CREATE TABLE IF NOT EXISTS recurring_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'General',
  frequency VARCHAR(30) NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'quarterly', 'annual')),
  estimated_cost_kobo BIGINT NOT NULL DEFAULT 0,
  next_due_date DATE NOT NULL,
  paused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recurring_services_landlord ON recurring_services (landlord_id);

-- Chat alignment
ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_manager_private BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS landlord_added_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS muted_by UUID[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS reported_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Notifications alignment
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS channel VARCHAR(30) NOT NULL DEFAULT 'in_app',
  ADD COLUMN IF NOT EXISTS event_type VARCHAR(60),
  ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  channels JSONB NOT NULL DEFAULT '{"in_app":true,"email":true,"sms":false,"whatsapp":false}'::jsonb,
  events JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_templates (
  key VARCHAR(80) PRIMARY KEY,
  title_template TEXT NOT NULL,
  body_template TEXT NOT NULL,
  variables TEXT[] NOT NULL DEFAULT '{}'::text[],
  updated_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Managers alignment (align with schema-proposal + existing manager_access)
ALTER TABLE manager_access
  ADD COLUMN IF NOT EXISTS property_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cost_limit_kobo BIGINT NOT NULL DEFAULT 5000000,
  ADD COLUMN IF NOT EXISTS exclusive BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_manager_access_landlord ON manager_access (landlord_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_manager_access_manager ON manager_access (manager_user_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS manager_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  manager_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_type VARCHAR(60) NOT NULL,
  target_id UUID,
  title VARCHAR(200) NOT NULL,
  amount_kobo BIGINT NOT NULL DEFAULT 0,
  note TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved_once', 'granted', 'declined', 'consumed')),
  decided_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_manager_approvals_landlord ON manager_approvals (landlord_id, status);

-- Ratings alignment (double-blind, reply, flag)
ALTER TABLE ratings
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reply_text TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS flagged_reason TEXT,
  ADD COLUMN IF NOT EXISTS flagged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revealed_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_ratings_one_per_side_per_lease
  ON ratings (lease_id, rater_id)
  WHERE lease_id IS NOT NULL AND rater_id IS NOT NULL;

-- Support tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject VARCHAR(200) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  internal_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Platform settings (versioned + 2nd-admin approval)
CREATE TABLE IF NOT EXISTS platform_settings (
  section VARCHAR(60) PRIMARY KEY,
  current_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  versions JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_change JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Audit logs alignment + append-only trigger
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS actor_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS actor_role VARCHAR(30),
  ADD COLUMN IF NOT EXISTS target VARCHAR(255),
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS before_state JSONB,
  ADD COLUMN IF NOT EXISTS after_state JSONB,
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- Job runs table (for PostgreSQL advisory-lock worker)
CREATE TABLE IF NOT EXISTS job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  processed_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_job_runs_name_started ON job_runs (job_name, started_at DESC);

-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['users','properties','property_units','leases','rent_invoices','payment_transactions','maintenance_requests','documents','support_tickets']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', tbl, tbl);
  END LOOP;
END $$;

