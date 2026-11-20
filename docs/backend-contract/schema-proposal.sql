-- Target PostgreSQL Schema Proposal for Lodale PMS
-- Conventions:
--   1. UUID primary keys via gen_random_uuid()
--   2. Monetary values stored as BIGINT in kobo (NGN * 100)
--   3. TIMESTAMPTZ for all timestamps
--   4. Soft deletes via deleted_at TIMESTAMPTZ
--   5. Append-only audit_logs

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. USERS & PROFILES
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    phone_number VARCHAR(50),
    primary_role VARCHAR(20) NOT NULL DEFAULT 'tenant'
        CHECK (primary_role IN ('tenant', 'landlord', 'manager', 'admin')),
    id_verification_status VARCHAR(30) NOT NULL DEFAULT 'unverified'
        CHECK (id_verification_status IN ('unverified', 'pending', 'verified')),
    nin_hash VARCHAR(128) UNIQUE,
    account_status VARCHAR(40) NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'suspended', 'deactivated', 'pending_restoration_fee')),
    two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    avatar_url TEXT,
    deleted_at TIMESTAMPTZ,
    deletion_reason TEXT,
    restoration_fee_kobo BIGINT NOT NULL DEFAULT 0,
    restoration_fee_status VARCHAR(30) NOT NULL DEFAULT 'none',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (primary_role, account_status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS payout_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bank_code VARCHAR(20) NOT NULL,
    bank_name VARCHAR(150) NOT NULL,
    account_number VARCHAR(20) NOT NULL,
    account_name VARCHAR(200) NOT NULL,
    paystack_subaccount_code VARCHAR(100),
    percentage_charge NUMERIC(5,2) NOT NULL DEFAULT 1.50,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 2. PROPERTIES, BLOCKS, UNITS, SAVED SEARCHES
-- ============================================================
CREATE TABLE IF NOT EXISTS properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE,
    description TEXT,
    property_type VARCHAR(50),
    address_line1 VARCHAR(255),
    area VARCHAR(120),
    lga VARCHAR(120),
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    status VARCHAR(40) NOT NULL DEFAULT 'pending_review',
    approval_type VARCHAR(20),
    verification_score NUMERIC(5, 2),
    risk_level VARCHAR(20),
    cover_image TEXT,
    images JSONB NOT NULL DEFAULT '[]'::jsonb,
    amenities TEXT[] NOT NULL DEFAULT '{}',
    ownership_doc_url TEXT,
    ownership_doc_type VARCHAR(50),
    house_rules TEXT,
    minimum_income_kobo BIGINT DEFAULT 0,
    requires_guarantor BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    deletion_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_properties_city_status ON properties (city, status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS property_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS property_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    block_id UUID REFERENCES property_blocks(id) ON DELETE SET NULL,
    unit_name VARCHAR(100) NOT NULL,
    bedrooms SMALLINT NOT NULL DEFAULT 1,
    bathrooms SMALLINT NOT NULL DEFAULT 1,
    annual_rent_kobo BIGINT NOT NULL DEFAULT 0,
    payment_plan VARCHAR(20) NOT NULL DEFAULT 'annual'
        CHECK (payment_plan IN ('annual', 'bi-annual', 'quarterly', 'monthly')),
    status VARCHAR(30) NOT NULL DEFAULT 'vacant',
    images JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_properties (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    note TEXT,
    price_alert BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS saved_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    filters JSONB NOT NULL DEFAULT '{}'::jsonb,
    alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    channels TEXT[] NOT NULL DEFAULT ARRAY['in_app'],
    frequency VARCHAR(20) NOT NULL DEFAULT 'daily',
    paused_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 3. APPLICATIONS, LEASES, INVOICES, PAYSTACK PAYMENTS, RECEIPTS
-- ============================================================
CREATE TABLE IF NOT EXISTS property_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
    tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'under_review', 'shortlisted', 'approved', 'rejected', 'withdrawn')),
    notes TEXT,
    rejection_reason TEXT,
    occupants JSONB NOT NULL DEFAULT '[]'::jsonb,
    rental_history JSONB,
    guarantor_confirmation_status VARCHAR(30) NOT NULL DEFAULT 'none',
    approved_at TIMESTAMPTZ,
    offer_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    unit_id UUID REFERENCES property_units(id) ON DELETE RESTRICT,
    tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    application_id UUID UNIQUE REFERENCES property_applications(id) ON DELETE SET NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    annual_rent_kobo BIGINT NOT NULL,
    payment_plan VARCHAR(20) NOT NULL DEFAULT 'annual'
        CHECK (payment_plan IN ('annual', 'bi-annual', 'quarterly', 'monthly')),
    security_deposit_kobo BIGINT NOT NULL DEFAULT 0,
    custom_clauses TEXT,
    include_pets BOOLEAN NOT NULL DEFAULT FALSE,
    include_smoking BOOLEAN NOT NULL DEFAULT FALSE,
    include_late_fee BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    tenant_signed_at TIMESTAMPTZ,
    landlord_signed_at TIMESTAMPTZ,
    tenant_signature_ip INET,
    landlord_signature_ip INET,
    addendums JSONB NOT NULL DEFAULT '[]'::jsonb,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rent_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(60) UNIQUE NOT NULL,
    lease_id UUID REFERENCES leases(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
    tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invoice_type VARCHAR(30) NOT NULL DEFAULT 'rent',
    subtotal_kobo BIGINT NOT NULL,
    lodale_fee_kobo BIGINT NOT NULL DEFAULT 0,
    amount_kobo BIGINT NOT NULL,
    paid_amount_kobo BIGINT NOT NULL DEFAULT 0,
    due_date DATE NOT NULL,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('draft', 'sent', 'unpaid', 'part-paid', 'paid', 'overdue', 'void', 'disputed')),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT,
    void_reason TEXT,
    dispute_reason TEXT,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_status ON rent_invoices (tenant_id, status, due_date);

CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference VARCHAR(120) UNIQUE NOT NULL,
    tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    invoice_ids UUID[] NOT NULL,
    amount_kobo BIGINT NOT NULL,
    platform_fee_kobo BIGINT NOT NULL DEFAULT 0,
    channel VARCHAR(30) NOT NULL,
    provider VARCHAR(30) NOT NULL DEFAULT 'paystack',
    provider_ref VARCHAR(150),
    access_code VARCHAR(120),
    authorization_url TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'success', 'failed', 'abandoned', 'refunded')),
    failure_reason TEXT,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(30) NOT NULL DEFAULT 'paystack',
    event_id VARCHAR(150) UNIQUE NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    reference VARCHAR(120),
    payload JSONB NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS receipt_number_seq START 1001;

CREATE TABLE IF NOT EXISTS receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_number VARCHAR(60) UNIQUE NOT NULL,
    verification_code VARCHAR(32) UNIQUE NOT NULL,
    invoice_id UUID NOT NULL REFERENCES rent_invoices(id) ON DELETE RESTRICT,
    transaction_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
    tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    amount_kobo BIGINT NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    confirmation_status VARCHAR(40) NOT NULL DEFAULT 'confirmed',
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 4. MANAGERS, VERIFICATIONS, SETTINGS, AUDIT LOG (APPEND-ONLY)
-- ============================================================
CREATE TABLE IF NOT EXISTS manager_access (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    manager_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_ids UUID[] NOT NULL DEFAULT '{}',
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    cost_limit_kobo BIGINT NOT NULL DEFAULT 5000000,
    exclusive BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'invited',
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (landlord_id, manager_id)
);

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

CREATE TABLE IF NOT EXISTS platform_settings (
    section VARCHAR(60) PRIMARY KEY,
    current_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    versions JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_name VARCHAR(200) NOT NULL,
    actor_role VARCHAR(30) NOT NULL,
    action VARCHAR(120) NOT NULL,
    target VARCHAR(255) NOT NULL,
    reason TEXT,
    before_state JSONB,
    after_state JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
-- In production, run: REVOKE UPDATE, DELETE ON audit_logs FROM app_role;

