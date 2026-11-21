-- 001_reconcile_js_backend_schema.sql
-- Purely ADDITIVE and IDEMPOTENT migration reconciling the live database
-- with everything required by the Lodale JS backend.
-- Never drops or truncates any existing tables, columns, or data.

-- 0. Additive enum values for JS backend compatibility
ALTER TYPE "IdVerificationStatus" ADD VALUE IF NOT EXISTS 'verified';
ALTER TYPE "IdVerificationStatus" ADD VALUE IF NOT EXISTS 'unverified';

-- 1. Missing columns + safe defaults on shared tables

-- users
ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'TENANT';
ALTER TABLE users ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);
ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_role VARCHAR(20) NOT NULL DEFAULT 'tenant';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status VARCHAR(50) DEFAULT 'active';
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deletion_reason TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS restoration_fee_amount NUMERIC(15, 2);
ALTER TABLE users ADD COLUMN IF NOT EXISTS restoration_fee_status VARCHAR(50) DEFAULT 'none';
ALTER TABLE users ADD COLUMN IF NOT EXISTS restoration_fee_paid_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS restoration_payment_reference TEXT;

-- properties
ALTER TABLE properties ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE properties ALTER COLUMN type SET DEFAULT 'SINGLE_HOUSE';
ALTER TABLE properties ALTER COLUMN address SET DEFAULT '';
ALTER TABLE properties ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE properties ADD COLUMN IF NOT EXISTS slug VARCHAR(255);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS address_line1 VARCHAR(255);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_type TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS bedrooms INTEGER DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS bathrooms INTEGER DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS rent_amount NUMERIC(20, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS rent_period VARCHAR(20) DEFAULT 'annually';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pending_review';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS cover_image TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS ownership_doc TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS ownership_doc_url TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS ownership_doc_type TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS rules TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS house_rules TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS images TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS latitude NUMERIC(10, 7);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS longitude NUMERIC(10, 7);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS is_occupied BOOLEAN DEFAULT false;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS tenant_name VARCHAR(255);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS tenant_contact VARCHAR(255);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lease_start_date DATE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS available_from DATE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS deletion_reason TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS restoration_fee_amount NUMERIC(15, 2);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS restoration_fee_status VARCHAR(50) DEFAULT 'none';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS minimum_income_required TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS employment_requirement TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS requires_guarantor BOOLEAN DEFAULT true;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS auto_approve_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS verification_score NUMERIC;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS approval_type VARCHAR(20);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS risk_level VARCHAR(20);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS verification_results JSONB;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

-- landlord_profiles
ALTER TABLE landlord_profiles ALTER COLUMN address SET DEFAULT '';
ALTER TABLE landlord_profiles ALTER COLUMN city SET DEFAULT '';
ALTER TABLE landlord_profiles ALTER COLUMN state SET DEFAULT '';
ALTER TABLE landlord_profiles ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS business_type VARCHAR(100);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS tax_id VARCHAR(100);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS bank_name VARCHAR(150);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(50);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS bank_account_name VARCHAR(150);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS total_properties_managed INTEGER DEFAULT 0;
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS years_in_business INTEGER;
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS professional_license VARCHAR(100);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(50);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS location VARCHAR(255);
ALTER TABLE landlord_profiles ADD COLUMN IF NOT EXISTS postal_code VARCHAR(50);

-- tenant_profiles
ALTER TABLE tenant_profiles ALTER COLUMN occupation SET DEFAULT '';
ALTER TABLE tenant_profiles ALTER COLUMN employment_status SET DEFAULT 'EMPLOYED';
ALTER TABLE tenant_profiles ALTER COLUMN income_range SET DEFAULT 'UNDER_500K';
ALTER TABLE tenant_profiles ALTER COLUMN emergency_name SET DEFAULT '';
ALTER TABLE tenant_profiles ALTER COLUMN emergency_phone SET DEFAULT '';
ALTER TABLE tenant_profiles ALTER COLUMN emergency_relationship SET DEFAULT '';
ALTER TABLE tenant_profiles ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS nationality VARCHAR(100);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS employer_name VARCHAR(255);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS monthly_income TEXT;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS marital_status VARCHAR(50);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS number_of_dependants SMALLINT DEFAULT 0;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(255);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(50);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS emergency_contact_relationship VARCHAR(100);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS preferred_move_in_date DATE;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS max_budget TEXT;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(50);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS location VARCHAR(255);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS postal_code VARCHAR(50);
ALTER TABLE tenant_profiles ADD COLUMN IF NOT EXISTS bio TEXT;

-- notifications
ALTER TABLE notifications ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE notifications ALTER COLUMN body SET DEFAULT '';
ALTER TABLE notifications ALTER COLUMN link SET DEFAULT '';
ALTER TABLE notifications ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS reference_type VARCHAR(50);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS reference_id TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;

-- support_messages
ALTER TABLE support_messages ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE support_messages ALTER COLUMN thread_id SET DEFAULT '';
ALTER TABLE support_messages ALTER COLUMN author_id SET DEFAULT '';
ALTER TABLE support_messages ALTER COLUMN body SET DEFAULT '';
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS sender_role VARCHAR(50);
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;

-- 2. Missing tables (using TEXT FKs matching live users.id / properties.id)

CREATE TABLE IF NOT EXISTS property_amenities (
    property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
    amenity VARCHAR(100) NOT NULL,
    PRIMARY KEY (property_id, amenity)
);

CREATE TABLE IF NOT EXISTS property_blocks (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS property_units (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    block_id TEXT REFERENCES property_blocks(id) ON DELETE SET NULL,
    unit_name VARCHAR(100) NOT NULL,
    bedrooms SMALLINT NOT NULL DEFAULT 1,
    bathrooms SMALLINT NOT NULL DEFAULT 1,
    rent_amount NUMERIC(20, 2) NOT NULL DEFAULT 0.00,
    rent_period VARCHAR(20) NOT NULL DEFAULT 'annually',
    status VARCHAR(30) NOT NULL DEFAULT 'vacant',
    description TEXT,
    amenities TEXT,
    rules TEXT,
    images TEXT[] DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_properties (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS listing_approval_queue (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    submitted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    queue_status VARCHAR(50) DEFAULT 'queued',
    rejection_reason TEXT,
    submitted_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS property_applications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(50) DEFAULT 'pending',
    notes TEXT,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(property_id, tenant_id)
);

-- leases (table exists from Prisma, add missing JS columns + defaults)
ALTER TABLE leases ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE leases ALTER COLUMN tenancy_id SET DEFAULT '';
ALTER TABLE leases ALTER COLUMN rent_kobo SET DEFAULT 0;
ALTER TABLE leases ALTER COLUMN period SET DEFAULT 'ANNUAL';
ALTER TABLE leases ALTER COLUMN periods_upfront SET DEFAULT 1;
ALTER TABLE leases ALTER COLUMN terms_hash SET DEFAULT '';
ALTER TABLE leases ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE leases ALTER COLUMN letting_fee_bps SET DEFAULT 250;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS property_id TEXT REFERENCES properties(id) ON DELETE RESTRICT;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS landlord_id TEXT REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS application_id TEXT REFERENCES property_applications(id) ON DELETE SET NULL;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS end_date DATE;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS rent_amount NUMERIC(20, 2);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS rent_period VARCHAR(20);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(20, 2) DEFAULT 0.00;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS custom_clauses TEXT;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS include_pets BOOLEAN DEFAULT false;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS include_smoking BOOLEAN DEFAULT false;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS include_late_fee BOOLEAN DEFAULT false;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'draft';
ALTER TABLE leases ADD COLUMN IF NOT EXISTS tenant_signature_ip VARCHAR(50);
ALTER TABLE leases ADD COLUMN IF NOT EXISTS landlord_signature_ip VARCHAR(50);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rent_invoices (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    lease_id TEXT REFERENCES leases(id) ON DELETE CASCADE,
    application_id TEXT REFERENCES property_applications(id) ON DELETE CASCADE,
    property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    landlord_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    invoice_number VARCHAR(100),
    amount NUMERIC(20, 2) NOT NULL,
    subtotal NUMERIC(20, 2),
    lodale_fee NUMERIC(20, 2),
    grand_total NUMERIC(20, 2),
    due_date DATE NOT NULL,
    issue_date DATE DEFAULT CURRENT_DATE,
    status VARCHAR(50) DEFAULT 'unpaid',
    billing_period_start DATE,
    billing_period_end DATE,
    bank_name VARCHAR(150),
    bank_account_number VARCHAR(100),
    bank_account_name VARCHAR(150),
    items JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    payment_reference VARCHAR(150),
    payment_proof_url TEXT,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rent_payments (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    invoice_id TEXT REFERENCES rent_invoices(id) ON DELETE SET NULL,
    lease_id TEXT REFERENCES leases(id) ON DELETE CASCADE,
    application_id TEXT REFERENCES property_applications(id) ON DELETE CASCADE,
    property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(20, 2) NOT NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method VARCHAR(50) NOT NULL,
    reference_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_requests (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lease_id TEXT REFERENCES leases(id) ON DELETE SET NULL,
    reported_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(30) DEFAULT 'medium',
    status VARCHAR(50) DEFAULT 'pending',
    notes TEXT,
    tenant_handled BOOLEAN DEFAULT FALSE,
    actual_cost NUMERIC(15, 2),
    estimated_cost NUMERIC(15, 2),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS property_inspections (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    application_id TEXT REFERENCES property_applications(id) ON DELETE SET NULL,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    landlord_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    time VARCHAR(20) NOT NULL,
    location TEXT,
    notes TEXT,
    status VARCHAR(50) DEFAULT 'Scheduled',
    created_by VARCHAR(50) DEFAULT 'landlord',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    rater_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ratee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating_type VARCHAR(30) NOT NULL CHECK (rating_type IN ('landlord_rates_tenant', 'tenant_rates_landlord')),
    property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
    lease_id TEXT REFERENCES leases(id) ON DELETE SET NULL,
    rating NUMERIC(2, 1) NOT NULL CHECK (rating >= 1.0 AND rating <= 5.0),
    comment TEXT,
    would_recommend BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(rater_id, ratee_id, rating_type)
);

-- 3. Helpful indexes
CREATE INDEX IF NOT EXISTS idx_rent_invoices_application_id ON rent_invoices(application_id);
CREATE INDEX IF NOT EXISTS idx_rent_invoices_tenant_id ON rent_invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rent_invoices_landlord_id ON rent_invoices(landlord_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_leases_application_id_unique ON leases(application_id) WHERE application_id IS NOT NULL;

-- 4. Sync primary_role from Prisma role enum for existing users (non-destructive)
UPDATE users SET primary_role = LOWER(role::text) WHERE role IS NOT NULL AND primary_role = 'tenant' AND role::text <> 'TENANT';
