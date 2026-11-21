-- 005_applications_leases_documents.sql
-- Rollback note: Drop application_drafts, documents, move_out_requests and added columns on property_applications and leases.

-- Property applications alignment
ALTER TABLE property_applications
  ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS occupants JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rental_history JSONB,
  ADD COLUMN IF NOT EXISTS guarantor_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS guarantor_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS guarantor_phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS guarantor_confirmation_status VARCHAR(30) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS guarantor_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS guarantor_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS offer_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_property_applications_property ON property_applications (property_id);
CREATE INDEX IF NOT EXISTS idx_property_applications_tenant ON property_applications (tenant_id);
CREATE INDEX IF NOT EXISTS idx_property_applications_unit ON property_applications (unit_id) WHERE unit_id IS NOT NULL;

-- Application drafts
CREATE TABLE IF NOT EXISTS application_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, property_id)
);

-- Leases alignment
ALTER TABLE leases
  ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS annual_rent_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_plan VARCHAR(20) NOT NULL DEFAULT 'annual',
  ADD COLUMN IF NOT EXISTS security_deposit_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tenant_user_agent_hash TEXT,
  ADD COLUMN IF NOT EXISTS landlord_user_agent_hash TEXT,
  ADD COLUMN IF NOT EXISTS addendums JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS termination_reason TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delete_reason TEXT;

UPDATE leases
SET annual_rent_kobo = COALESCE(NULLIF(rent_kobo, 0), ROUND(COALESCE(rent_amount, 0) * 100)::bigint)
WHERE annual_rent_kobo = 0 AND (COALESCE(rent_kobo, 0) > 0 OR COALESCE(rent_amount, 0) > 0);

UPDATE leases
SET security_deposit_kobo = COALESCE(NULLIF(caution_deposit_kobo, 0), ROUND(COALESCE(security_deposit, 0) * 100)::bigint)
WHERE security_deposit_kobo = 0 AND (COALESCE(caution_deposit_kobo, 0) > 0 OR COALESCE(security_deposit, 0) > 0);

DO $$ BEGIN
  ALTER TABLE leases ADD CONSTRAINT chk_leases_annual_rent_kobo CHECK (annual_rent_kobo >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- One active tenancy per unit
CREATE UNIQUE INDEX IF NOT EXISTS idx_leases_one_active_per_unit
  ON leases (unit_id)
  WHERE unit_id IS NOT NULL AND deleted_at IS NULL AND status IN ('active', 'fully_signed');

CREATE INDEX IF NOT EXISTS idx_leases_tenant ON leases (tenant_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leases_landlord ON leases (landlord_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leases_property ON leases (property_id) WHERE deleted_at IS NULL;

-- Documents (other landlord/tenant shared documents & reusable tenant uploads)
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
  lease_id UUID REFERENCES leases(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'general',
  mime_type VARCHAR(120),
  size_bytes BIGINT,
  storage_key TEXT NOT NULL,
  shared_with_tenant BOOLEAN NOT NULL DEFAULT FALSE,
  reuse_in_applications BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  delete_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents (owner_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_documents_property ON documents (property_id) WHERE deleted_at IS NULL;

-- Move-out requests
CREATE TABLE IF NOT EXISTS move_out_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_date DATE NOT NULL,
  reason TEXT,
  deductions_kobo BIGINT NOT NULL DEFAULT 0,
  refund_kobo BIGINT NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_move_out_requests_lease ON move_out_requests (lease_id);

