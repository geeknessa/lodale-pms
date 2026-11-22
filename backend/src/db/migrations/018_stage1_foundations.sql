-- 018_stage1_foundations.sql
-- Stage 1 Foundations: admin_profiles, email_verifications, used_identity_tokens,
-- landlord_rent_rules, invoice_branding, notification_deliveries, scheduled_jobs,
-- platform_settings_versions, plus additive columns/indexes/triggers on core tables.
-- Rollback note: DROP new tables (platform_settings_versions, scheduled_jobs,
-- notification_deliveries, invoice_branding, landlord_rent_rules, used_identity_tokens,
-- email_verifications, admin_profiles) and drop added columns/indexes.

-- Shared updated_at trigger helper (idempotent)
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. admin_profiles (4.1)
CREATE TABLE IF NOT EXISTS admin_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  admin_role VARCHAR(20) NOT NULL DEFAULT 'senior' CHECK (admin_role IN ('senior', 'support')),
  invited_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO admin_profiles (user_id, admin_role)
SELECT id,
       CASE WHEN LOWER(COALESCE(admin_role_level, 'senior')) = 'support' THEN 'support' ELSE 'senior' END
FROM users
WHERE LOWER(COALESCE(primary_role, role::text, '')) = 'admin'
ON CONFLICT (user_id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_admin_profiles_updated_at ON admin_profiles;
CREATE TRIGGER trg_admin_profiles_updated_at
  BEFORE UPDATE ON admin_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 2. email_verifications (4.1)
CREATE TABLE IF NOT EXISTS email_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_email_verifications_user_id ON email_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verifications_expires_at ON email_verifications(expires_at);

-- 3. used_identity_tokens (4.1 — persistent single-use NIN identity token JTI store)
CREATE TABLE IF NOT EXISTS used_identity_tokens (
  jti TEXT PRIMARY KEY,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_used_identity_tokens_used_at ON used_identity_tokens(used_at);

-- 4. landlord_rent_rules (4.2)
CREATE TABLE IF NOT EXISTS landlord_rent_rules (
  landlord_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  due_day SMALLINT NOT NULL DEFAULT 1 CHECK (due_day BETWEEN 1 AND 28),
  grace_days SMALLINT NOT NULL DEFAULT 3 CHECK (grace_days >= 0),
  late_fee_type VARCHAR(20) NOT NULL DEFAULT 'none' CHECK (late_fee_type IN ('none', 'flat', 'percent')),
  late_fee_value BIGINT NOT NULL DEFAULT 0 CHECK (late_fee_value >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_landlord_rent_rules_updated_at ON landlord_rent_rules;
CREATE TRIGGER trg_landlord_rent_rules_updated_at
  BEFORE UPDATE ON landlord_rent_rules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 5. invoice_branding (4.2)
CREATE TABLE IF NOT EXISTS invoice_branding (
  landlord_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  logo_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  signature_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  footer_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_invoice_branding_updated_at ON invoice_branding;
CREATE TRIGGER trg_invoice_branding_updated_at
  BEFORE UPDATE ON invoice_branding
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 6. notification_deliveries (4.11)
CREATE TABLE IF NOT EXISTS notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID REFERENCES notifications(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'whatsapp')),
  recipient_contact TEXT,
  subject TEXT,
  body TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed', 'skipped_by_preference', 'held_quiet_hours')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  provider_id TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notif_deliveries_notification_id ON notification_deliveries(notification_id);
CREATE INDEX IF NOT EXISTS idx_notif_deliveries_status_retry ON notification_deliveries(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_notif_deliveries_user_channel_created ON notification_deliveries(user_id, channel, created_at DESC);

DROP TRIGGER IF EXISTS trg_notification_deliveries_updated_at ON notification_deliveries;
CREATE TRIGGER trg_notification_deliveries_updated_at
  BEFORE UPDATE ON notification_deliveries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 7. scheduled_jobs (4.11 & Section 8)
CREATE TABLE IF NOT EXISTS scheduled_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60),
  entity_id UUID,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  due_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'done', 'cancelled', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_due ON scheduled_jobs(status, due_at);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_entity ON scheduled_jobs(entity_type, entity_id);

DROP TRIGGER IF EXISTS trg_scheduled_jobs_updated_at ON scheduled_jobs;
CREATE TRIGGER trg_scheduled_jobs_updated_at
  BEFORE UPDATE ON scheduled_jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 8. platform_settings_versions (4.12)
CREATE TABLE IF NOT EXISTS platform_settings_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(80) NOT NULL,
  version INTEGER NOT NULL,
  value JSONB NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (key, version)
);
CREATE INDEX IF NOT EXISTS idx_platform_settings_versions_key ON platform_settings_versions(key, version DESC);

INSERT INTO platform_settings_versions (key, version, value)
SELECT section,
       COALESCE((current_value->>'version')::int, 1),
       current_value
FROM platform_settings
WHERE current_value IS NOT NULL
ON CONFLICT (key, version) DO NOTHING;

-- 9. Extend users (4.1)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspend_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS photo_file_id UUID REFERENCES files(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nin_role_unique
  ON users (nin_hash, primary_role)
  WHERE nin_hash IS NOT NULL AND deleted_at IS NULL;

-- 10. Extend refresh_tokens (4.1)
ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS user_agent_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id ON refresh_tokens(family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);

-- 11. Extend audit_logs (4.12 — append-only trigger already exists)
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS actor_type VARCHAR(20) NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS target_type VARCHAR(60),
  ADD COLUMN IF NOT EXISTS target_id TEXT,
  ADD COLUMN IF NOT EXISTS outcome VARCHAR(20) NOT NULL DEFAULT 'success',
  ADD COLUMN IF NOT EXISTS user_agent_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs(actor_id);

-- 12. Extend files (4.12 & Section 5)
ALTER TABLE files
  ALTER COLUMN purpose TYPE VARCHAR(60) USING purpose::text;
ALTER TABLE files
  ADD COLUMN IF NOT EXISTS original_name TEXT,
  ADD COLUMN IF NOT EXISTS size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS sha256 TEXT,
  ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
  ADD COLUMN IF NOT EXISTS scan_status VARCHAR(20) NOT NULL DEFAULT 'clean' CHECK (scan_status IN ('pending', 'clean', 'infected')),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delete_reason TEXT,
  ADD COLUMN IF NOT EXISTS attached_at TIMESTAMPTZ;

UPDATE files SET size_bytes = size WHERE size_bytes IS NULL AND size IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_files_storage_key_unique ON files(storage_key);
CREATE INDEX IF NOT EXISTS idx_files_owner_id ON files(owner_id);
CREATE INDEX IF NOT EXISTS idx_files_sha256 ON files(sha256) WHERE sha256 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_files_orphan_cleanup ON files(created_at) WHERE attached_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_files_deleted_at ON files(deleted_at) WHERE deleted_at IS NOT NULL;

-- 13. Extend notifications & notification_preferences (4.2 & 4.11)
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS event_key VARCHAR(80),
  ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(160),
  ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_notifications_user_dedupe ON notifications(user_id, dedupe_key, created_at DESC) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, resolved_at, seen_at) WHERE deleted_at IS NULL;

ALTER TABLE notification_preferences
  ADD COLUMN IF NOT EXISTS quiet_hours_start VARCHAR(5) NOT NULL DEFAULT '21:00',
  ADD COLUMN IF NOT EXISTS quiet_hours_end VARCHAR(5) NOT NULL DEFAULT '07:00',
  ADD COLUMN IF NOT EXISTS chat_digest BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS sound BOOLEAN NOT NULL DEFAULT TRUE;

-- 14. Extend verification_requests & idempotency_keys (4.1 & 4.6)
ALTER TABLE verification_requests
  ADD COLUMN IF NOT EXISTS document_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS document_kind VARCHAR(40);

ALTER TABLE idempotency_keys
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours');
CREATE UNIQUE INDEX IF NOT EXISTS idx_idempotency_keys_unique ON idempotency_keys(key, user_id, route);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys(expires_at);

-- 15. Extend tenant_profiles & landlord_profiles (4.2)
ALTER TABLE tenant_profiles
  ADD COLUMN IF NOT EXISTS monthly_income_kobo BIGINT CHECK (monthly_income_kobo IS NULL OR monthly_income_kobo >= 0);

ALTER TABLE landlord_profiles
  ADD COLUMN IF NOT EXISTS approx_properties INTEGER,
  ADD COLUMN IF NOT EXISTS display_name VARCHAR(120);
