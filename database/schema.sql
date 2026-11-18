-- Canonical Lodale JS Backend Schema
-- Uses TEXT primary/foreign keys with gen_random_uuid()::text defaults for compatibility
-- with both fresh databases and existing Prisma-migrated PostgreSQL databases.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    phone_number VARCHAR(50),
    primary_role VARCHAR(20) NOT NULL DEFAULT 'tenant',
    id_verification_status VARCHAR(50) DEFAULT 'unverified',
    avatar_url TEXT,
    account_status VARCHAR(50) DEFAULT 'active',
    deleted_at TIMESTAMPTZ,
    deletion_reason TEXT,
    restoration_fee_amount NUMERIC(15, 2),
    restoration_fee_status VARCHAR(50) DEFAULT 'none',
    restoration_fee_paid_at TIMESTAMPTZ,
    restoration_payment_reference TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    landlord_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE,
    description TEXT,
    property_type TEXT,
    address_line1 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    bedrooms INTEGER DEFAULT 0,
    bathrooms INTEGER DEFAULT 0,
    rent_amount NUMERIC(20, 2) NOT NULL DEFAULT 0.00,
    rent_period VARCHAR(20) DEFAULT 'annually',
    status VARCHAR(50) DEFAULT 'pending_review',
    cover_image TEXT,
    ownership_doc TEXT,
    ownership_doc_url TEXT,
    ownership_doc_type TEXT,
    rules TEXT,
    house_rules TEXT,
    images TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    is_occupied BOOLEAN DEFAULT false,
    tenant_name VARCHAR(255),
    tenant_contact VARCHAR(255),
    lease_start_date DATE,
    available_from DATE,
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    deletion_reason TEXT,
    restoration_fee_amount NUMERIC(15, 2),
    restoration_fee_status VARCHAR(50) DEFAULT 'none',
    minimum_income_required TEXT,
    employment_requirement TEXT,
    requires_guarantor BOOLEAN DEFAULT true,
    auto_approve_at TIMESTAMPTZ,
    verification_score NUMERIC,
    approval_type VARCHAR(20),
    risk_level VARCHAR(20),
    verification_results JSONB,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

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

CREATE TABLE IF NOT EXISTS landlord_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    business_name VARCHAR(255),
    business_type VARCHAR(100),
    tax_id VARCHAR(100),
    bank_name VARCHAR(150),
    bank_account_number VARCHAR(50),
    bank_account_name VARCHAR(150),
    total_properties_managed INTEGER DEFAULT 0,
    years_in_business INTEGER,
    professional_license VARCHAR(100),
    website_url TEXT,
    bio TEXT,
    address TEXT,
    gender VARCHAR(50),
    date_of_birth DATE,
    location VARCHAR(255),
    postal_code VARCHAR(50),
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenant_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    date_of_birth DATE,
    nationality VARCHAR(100),
    occupation VARCHAR(150),
    employer_name VARCHAR(255),
    employment_status VARCHAR(50),
    monthly_income TEXT,
    marital_status VARCHAR(50),
    number_of_dependants SMALLINT DEFAULT 0,
    guarantor_name VARCHAR(255),
    guarantor_phone VARCHAR(50),
    guarantor_email VARCHAR(255),
    guarantor_relationship VARCHAR(100),
    emergency_contact_name VARCHAR(255),
    emergency_contact_phone VARCHAR(50),
    emergency_contact_relationship VARCHAR(100),
    preferred_move_in_date DATE,
    max_budget TEXT,
    gender VARCHAR(50),
    address TEXT,
    location VARCHAR(255),
    postal_code VARCHAR(50),
    bio TEXT,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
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

CREATE TABLE IF NOT EXISTS leases (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    property_id TEXT REFERENCES properties(id) ON DELETE RESTRICT,
    tenant_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
    landlord_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
    application_id TEXT UNIQUE REFERENCES property_applications(id) ON DELETE SET NULL,
    start_date DATE,
    end_date DATE,
    rent_amount NUMERIC(20, 2),
    rent_period VARCHAR(20),
    security_deposit NUMERIC(20, 2) DEFAULT 0.00,
    custom_clauses TEXT,
    include_pets BOOLEAN DEFAULT false,
    include_smoking BOOLEAN DEFAULT false,
    include_late_fee BOOLEAN DEFAULT false,
    status VARCHAR(50) DEFAULT 'draft',
    tenant_signed_at TIMESTAMPTZ,
    landlord_signed_at TIMESTAMPTZ,
    tenant_signature_ip VARCHAR(50),
    landlord_signature_ip VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    reference_type VARCHAR(50),
    reference_id TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

CREATE TABLE IF NOT EXISTS support_messages (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_role VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

