-- 020_stage3_applications_leases_documents.sql
-- Stage 3: Viewings, Applications State Machine, Guarantor, Tenancies, Leases, Versions, Signatures, Addenda, Checklists, Inspections, Deposit Settlements & Documents.

-- 1. Normalize enum columns on viewings and tenancies to flexible VARCHAR(40)
DO $$
DECLARE
  idx RECORD;
BEGIN
  -- Drop any partial/conditional indexes on viewings or tenancies that reference old enum predicates
  FOR idx IN
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND tablename IN ('viewings', 'tenancies')
      AND indexdef ~* '(ViewingStatus|ViewingParty|TenancyStatus|TenancySource|ClaimStatus)'
  LOOP
    EXECUTE 'DROP INDEX IF EXISTS public.' || quote_ident(idx.indexname);
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='viewings' AND column_name='status' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE viewings ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE viewings ALTER COLUMN status TYPE VARCHAR(40) USING LOWER(status::text);
    ALTER TABLE viewings ALTER COLUMN status SET DEFAULT 'requested';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='viewings' AND column_name='proposed_by' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE viewings ALTER COLUMN proposed_by DROP DEFAULT;
    ALTER TABLE viewings ALTER COLUMN proposed_by TYPE VARCHAR(40) USING LOWER(proposed_by::text);
    ALTER TABLE viewings ALTER COLUMN proposed_by SET DEFAULT 'tenant';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='tenancies' AND column_name='status' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE tenancies ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE tenancies ALTER COLUMN status TYPE VARCHAR(40) USING LOWER(status::text);
    ALTER TABLE tenancies ALTER COLUMN status SET DEFAULT 'pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='tenancies' AND column_name='source' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE tenancies ALTER COLUMN source DROP DEFAULT;
    ALTER TABLE tenancies ALTER COLUMN source TYPE VARCHAR(40) USING LOWER(source::text);
    ALTER TABLE tenancies ALTER COLUMN source SET DEFAULT 'marketplace';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='tenancies' AND column_name='claim_status' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE tenancies ALTER COLUMN claim_status DROP DEFAULT;
    ALTER TABLE tenancies ALTER COLUMN claim_status TYPE VARCHAR(40) USING LOWER(claim_status::text);
    ALTER TABLE tenancies ALTER COLUMN claim_status SET DEFAULT 'claimed';
  END IF;
END $$;

-- Re-point legacy FKs on viewings.listing_id and tenancies.unit_id if they reference unused Prisma tables
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
    WHERE tc.table_schema = 'public' AND tc.table_name = 'viewings' AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'listing_id' AND ccu.table_name = 'listings'
  LOOP
    EXECUTE 'ALTER TABLE viewings DROP CONSTRAINT ' || quote_ident(r.constraint_name);
  END LOOP;

  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
    WHERE tc.table_schema = 'public' AND tc.table_name = 'tenancies' AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'unit_id' AND ccu.table_name = 'units'
  LOOP
    EXECUTE 'ALTER TABLE tenancies DROP CONSTRAINT ' || quote_ident(r.constraint_name);
  END LOOP;

  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
    WHERE tc.table_schema = 'public' AND tc.table_name = 'tenancies' AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'application_id' AND ccu.table_name = 'applications'
  LOOP
    EXECUTE 'ALTER TABLE tenancies DROP CONSTRAINT ' || quote_ident(r.constraint_name);
  END LOOP;

  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
    WHERE tc.table_schema = 'public' AND tc.table_name = 'tenancies' AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'listing_id' AND ccu.table_name = 'listings'
  LOOP
    EXECUTE 'ALTER TABLE tenancies DROP CONSTRAINT ' || quote_ident(r.constraint_name);
  END LOOP;
END $$;

-- 2. Extend viewings for §4.4 / §6.5
ALTER TABLE viewings ALTER COLUMN listing_id DROP NOT NULL;
ALTER TABLE viewings ALTER COLUMN proposed_at DROP NOT NULL;
ALTER TABLE viewings ALTER COLUMN proposed_at SET DEFAULT NOW();
ALTER TABLE viewings ADD COLUMN IF NOT EXISTS property_id UUID REFERENCES properties(id) ON DELETE CASCADE;
ALTER TABLE viewings ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL;
ALTER TABLE viewings ADD COLUMN IF NOT EXISTS proposed_slots JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE viewings ADD COLUMN IF NOT EXISTS confirmed_slot TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_viewings_tenant ON viewings(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_viewings_landlord ON viewings(landlord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_viewings_property ON viewings(property_id);

-- 3. Extend property_applications for §4.4 / §7.1
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS listing_id UUID;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS form JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS under_review_at TIMESTAMPTZ;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS offer_sent_at TIMESTAMPTZ;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS offer_extended BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS decision_reason TEXT;
ALTER TABLE property_applications ADD COLUMN IF NOT EXISTS closed_reason TEXT;

-- Drop any legacy unique constraint on (property_id, tenant_id) so re-applying after rejection/withdrawal works
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    WHERE tc.table_schema = 'public' AND tc.table_name = 'property_applications' AND tc.constraint_type = 'UNIQUE'
  LOOP
    EXECUTE 'ALTER TABLE property_applications DROP CONSTRAINT ' || quote_ident(r.constraint_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_prop_apps_active_unit
  ON property_applications(tenant_id, unit_id)
  WHERE unit_id IS NOT NULL AND deleted_at IS NULL
    AND LOWER(COALESCE(status, '')) IN (
      'submitted', 'under_review', 'info_requested', 'shortlisted',
      'offer_sent', 'offer_accepted', 'lease_in_progress',
      'awaiting_move_in_payment', 'ready_for_move_in', 'pending', 'approved'
    );

CREATE INDEX IF NOT EXISTS idx_prop_apps_landlord_status ON property_applications(landlord_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_prop_apps_tenant_status ON property_applications(tenant_id, status) WHERE deleted_at IS NULL;

-- 4. Net-new §4.4 Application sub-tables
CREATE TABLE IF NOT EXISTS application_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  kind VARCHAR(60) NOT NULL DEFAULT 'supporting',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_docs_app ON application_documents(application_id);

CREATE TABLE IF NOT EXISTS application_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  type VARCHAR(60) NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_events_app ON application_events(application_id, created_at ASC);

-- Append-only guard for application_events
CREATE OR REPLACE FUNCTION prevent_application_events_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'application_events is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_application_events_append_only ON application_events;
CREATE TRIGGER trg_application_events_append_only
  BEFORE UPDATE OR DELETE ON application_events
  FOR EACH ROW EXECUTE FUNCTION prevent_application_events_mutation();

CREATE TABLE IF NOT EXISTS application_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_notes_app ON application_notes(application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS info_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  message TEXT,
  response TEXT,
  response_file_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(30) NOT NULL DEFAULT 'open',
  answered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_info_requests_app ON info_requests(application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS guarantor_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  token_hash TEXT NOT NULL UNIQUE,
  status VARCHAR(30) NOT NULL DEFAULT 'sent',
  expires_at TIMESTAMPTZ NOT NULL,
  reminded_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  identity_ref VARCHAR(120),
  consent_at TIMESTAMPTZ,
  signature_name VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_guarantor_requests_app ON guarantor_requests(application_id);
CREATE INDEX IF NOT EXISTS idx_guarantor_requests_status_exp ON guarantor_requests(status, expires_at);

CREATE TABLE IF NOT EXISTS recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES property_applications(id) ON DELETE CASCADE,
  manager_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recommendation VARCHAR(30) NOT NULL DEFAULT 'approve',
  note TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recommendations_app ON recommendations(application_id, created_at DESC);

-- 5. Extend tenancies for §4.5 / §7.9
ALTER TABLE tenancies ALTER COLUMN unit_id DROP NOT NULL;
ALTER TABLE tenancies ALTER COLUMN start_date DROP NOT NULL;
ALTER TABLE tenancies ALTER COLUMN end_date DROP NOT NULL;
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS property_id UUID REFERENCES properties(id) ON DELETE SET NULL;
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS payment_plan VARCHAR(30) NOT NULL DEFAULT 'annual';
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS annual_rent_kobo BIGINT NOT NULL DEFAULT 0;
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS service_charge_kobo BIGINT NOT NULL DEFAULT 0;
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS caution_deposit_kobo BIGINT NOT NULL DEFAULT 0;
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS move_out_requested_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenancies_one_active_per_unit
  ON tenancies(unit_id)
  WHERE unit_id IS NOT NULL AND LOWER(status) = 'active';
CREATE INDEX IF NOT EXISTS idx_tenancies_landlord ON tenancies(landlord_id, status);
CREATE INDEX IF NOT EXISTS idx_tenancies_tenant ON tenancies(tenant_id, status);

-- 6. Extend leases & create agreement_counters + §4.5 lease sub-tables
ALTER TABLE leases ALTER COLUMN rent_kobo SET DEFAULT 0;
ALTER TABLE leases ALTER COLUMN period SET DEFAULT 'ANNUAL'::"RentPeriod";
ALTER TABLE leases ALTER COLUMN periods_upfront SET DEFAULT 1;
ALTER TABLE leases ALTER COLUMN caution_deposit_kobo SET DEFAULT 0;
ALTER TABLE leases ALTER COLUMN service_charge_kobo SET DEFAULT 0;
ALTER TABLE leases ALTER COLUMN late_fee_type SET DEFAULT 'NONE'::"LateFeeType";
ALTER TABLE leases ALTER COLUMN terms_hash SET DEFAULT '';
ALTER TABLE leases ALTER COLUMN letting_fee_bps SET DEFAULT 300;
ALTER TABLE leases ALTER COLUMN annual_rent_kobo SET DEFAULT 0;
ALTER TABLE leases ALTER COLUMN payment_plan SET DEFAULT 'annual';
ALTER TABLE leases ALTER COLUMN security_deposit_kobo SET DEFAULT 0;

ALTER TABLE leases ADD COLUMN IF NOT EXISTS agreement_number VARCHAR(60);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS verification_code VARCHAR(40);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS current_version_id UUID;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS template_version VARCHAR(60) NOT NULL DEFAULT '1.0-pending-legal-review';
ALTER TABLE leases ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS fully_signed_at TIMESTAMPTZ;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS executed_pdf_file_id UUID REFERENCES files(id) ON DELETE SET NULL;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS executed_sha256 VARCHAR(64);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS notice_period_days INT NOT NULL DEFAULT 30;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS house_rules TEXT;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS special_conditions TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_leases_agreement_number ON leases(agreement_number) WHERE agreement_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leases_verification_code ON leases(verification_code) WHERE verification_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS agreement_counters (
  year INT PRIMARY KEY,
  last_number INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lease_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  version_no INT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  variables JSONB NOT NULL DEFAULT '{}'::jsonb,
  change_summary TEXT,
  diff JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  pdf_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  pdf_sha256 VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lease_id, version_no)
);
CREATE INDEX IF NOT EXISTS idx_lease_versions_lease ON lease_versions(lease_id, version_no ASC);

-- Immutability guard for lease_versions (only allows filling pdf_file_id/pdf_sha256 when previously NULL)
CREATE OR REPLACE FUNCTION prevent_lease_versions_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'lease_versions is immutable; DELETE is forbidden';
  END IF;
  IF OLD.content IS DISTINCT FROM NEW.content
     OR OLD.variables IS DISTINCT FROM NEW.variables
     OR OLD.version_no IS DISTINCT FROM NEW.version_no
     OR OLD.change_summary IS DISTINCT FROM NEW.change_summary
     OR (OLD.pdf_file_id IS NOT NULL AND OLD.pdf_file_id IS DISTINCT FROM NEW.pdf_file_id) THEN
    RAISE EXCEPTION 'lease_versions content is immutable once created';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_lease_versions_immutable ON lease_versions;
CREATE TRIGGER trg_lease_versions_immutable
  BEFORE UPDATE OR DELETE ON lease_versions
  FOR EACH ROW EXECUTE FUNCTION prevent_lease_versions_mutation();

CREATE TABLE IF NOT EXISTS lease_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  version_id UUID REFERENCES lease_versions(id) ON DELETE SET NULL,
  clause_id VARCHAR(60) NOT NULL,
  comment TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'open',
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resolved_in_version INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_lease_change_requests_lease ON lease_change_requests(lease_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lease_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  version_id UUID REFERENCES lease_versions(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signer_role VARCHAR(30) NOT NULL,
  method VARCHAR(30) NOT NULL DEFAULT 'typed_otp',
  typed_name VARCHAR(200) NOT NULL,
  declaration_accepted BOOLEAN NOT NULL DEFAULT TRUE,
  otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  on_behalf_of_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip VARCHAR(80),
  user_agent_hash VARCHAR(64)
);
CREATE INDEX IF NOT EXISTS idx_lease_signatures_lease ON lease_signatures(lease_id, signed_at ASC);

CREATE OR REPLACE FUNCTION prevent_lease_signatures_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'lease_signatures is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_lease_signatures_append_only ON lease_signatures;
CREATE TRIGGER trg_lease_signatures_append_only
  BEFORE UPDATE OR DELETE ON lease_signatures
  FOR EACH ROW EXECUTE FUNCTION prevent_lease_signatures_mutation();

CREATE TABLE IF NOT EXISTS lease_addenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL DEFAULT 'Lease Addendum',
  content TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'proposed',
  proposed_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_signed_at TIMESTAMPTZ,
  landlord_signed_at TIMESTAMPTZ,
  signatures JSONB NOT NULL DEFAULT '[]'::jsonb,
  pdf_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  pdf_sha256 VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lease_addenda_lease ON lease_addenda(lease_id, created_at ASC);

CREATE TABLE IF NOT EXISTS move_in_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL UNIQUE REFERENCES tenancies(id) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  meter_readings JSONB NOT NULL DEFAULT '{}'::jsonb,
  key_handover_date DATE,
  landlord_confirmed_at TIMESTAMPTZ,
  landlord_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  tenant_confirmed_at TIMESTAMPTZ,
  tenant_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deposit_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL UNIQUE REFERENCES tenancies(id) ON DELETE CASCADE,
  deposit_kobo BIGINT NOT NULL DEFAULT 0,
  deductions JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_deductions_kobo BIGINT NOT NULL DEFAULT 0,
  returned_kobo BIGINT NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  note TEXT,
  settled_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Extend property_inspections & documents
ALTER TABLE property_inspections ADD COLUMN IF NOT EXISTS tenancy_id UUID REFERENCES tenancies(id) ON DELETE CASCADE;
ALTER TABLE property_inspections ADD COLUMN IF NOT EXISTS type VARCHAR(30) NOT NULL DEFAULT 'move_in';
ALTER TABLE property_inspections ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE property_inspections ADD COLUMN IF NOT EXISTS created_by_id UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_inspections_tenancy ON property_inspections(tenancy_id);

ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_id UUID REFERENCES files(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS kind VARCHAR(40) NOT NULL DEFAULT 'other';
CREATE INDEX IF NOT EXISTS idx_documents_tenancy ON documents(tenancy_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_documents_file ON documents(file_id);
