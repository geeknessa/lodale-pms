-- 003_identity_and_verification.sql
-- Rollback note: Drop newly added tables (password_reset_tokens, otp_verifications, invite_tokens, verification_requests)
-- and drop added columns on users, refresh_tokens, nin_lookup_logs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Align users table
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS verified_full_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consent_policy_version VARCHAR(40),
  ADD COLUMN IF NOT EXISTS over_18_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS two_factor_secret_enc TEXT,
  ADD COLUMN IF NOT EXISTS deleted_by UUID,
  ADD COLUMN IF NOT EXISTS delete_reason TEXT,
  ADD COLUMN IF NOT EXISTS restoration_fee_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;

-- Backfill primary_role from legacy role and restoration_fee_kobo from restoration_fee_amount
UPDATE users
SET primary_role = LOWER(COALESCE(primary_role, role::text, 'tenant'))
WHERE primary_role IS NULL OR primary_role <> LOWER(primary_role);

UPDATE users
SET restoration_fee_kobo = ROUND(COALESCE(restoration_fee_amount, 0) * 100)::bigint
WHERE restoration_fee_kobo = 0 AND COALESCE(restoration_fee_amount, 0) > 0;

UPDATE users
SET verified_full_name = TRIM(CONCAT(first_name, ' ', last_name))
WHERE verified_full_name IS NULL AND id_verification_status::text = 'verified';

DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT chk_users_primary_role
    CHECK (primary_role IN ('tenant', 'landlord', 'manager', 'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT chk_users_restoration_fee_kobo
    CHECK (restoration_fee_kobo >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Unique NIN hash per role (allows same NIN to hold e.g. tenant and landlord accounts if needed, blocks duplicate same-role)
DROP INDEX IF EXISTS users_nin_hash_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nin_hash_role
  ON users (nin_hash, primary_role)
  WHERE nin_hash IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_active
  ON users (LOWER(email))
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_role_status
  ON users (primary_role, account_status)
  WHERE deleted_at IS NULL;

-- Refresh tokens alignment
ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS family_id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS revoked_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens (token_hash);

-- Password reset tokens
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens (user_id);

-- Phone OTP verifications
CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  phone VARCHAR(50) NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_verifications_phone ON otp_verifications (phone, created_at DESC);

-- Invitations (single-use, 7-day expiry, role locked to manager or tenant)
CREATE TABLE IF NOT EXISTS invite_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('manager', 'tenant')),
  email VARCHAR(255) NOT NULL,
  inviter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID,
  unit_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  accepted_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  declined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invite_tokens_email ON invite_tokens (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_invite_tokens_inviter ON invite_tokens (inviter_id);

-- NIN lookup logs (rate limit 3/day per device, IP, NIN hash + cost tracking)
ALTER TABLE nin_lookup_logs
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nin_hash TEXT,
  ADD COLUMN IF NOT EXISTS device_hash TEXT,
  ADD COLUMN IF NOT EXISTS cost_kobo BIGINT NOT NULL DEFAULT 5000;

CREATE INDEX IF NOT EXISTS idx_nin_lookup_logs_ip_created ON nin_lookup_logs (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nin_lookup_logs_nin_created ON nin_lookup_logs (nin_hash, created_at DESC) WHERE nin_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nin_lookup_logs_device_created ON nin_lookup_logs (device_hash, created_at DESC) WHERE device_hash IS NOT NULL;

-- Verification requests (alternative ID uploads)
CREATE TABLE IF NOT EXISTS verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL CHECK (type IN ('alternative_id', 'name_correction')),
  document_type VARCHAR(80),
  document_url TEXT,
  returned_name VARCHAR(200),
  requested_name VARCHAR(200),
  reason TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
  review_note TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON verification_requests (user_id);

