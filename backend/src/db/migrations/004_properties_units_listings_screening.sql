-- 004_properties_units_listings_screening.sql
-- Rollback note: Drop listing_screenings, drop added indexes/columns on properties, property_units, saved_properties, saved_searches.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS area VARCHAR(120),
  ADD COLUMN IF NOT EXISTS rent_amount_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS minimum_income_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delete_reason TEXT,
  ADD COLUMN IF NOT EXISTS search_tsv tsvector;

UPDATE properties
SET rent_amount_kobo = ROUND(COALESCE(rent_amount, 0) * 100)::bigint
WHERE rent_amount_kobo = 0 AND COALESCE(rent_amount, 0) > 0;

UPDATE properties
SET search_tsv = to_tsvector('english', CONCAT_WS(' ', title, description, address_line1, area, lga, city, state, property_type));

DO $$ BEGIN
  ALTER TABLE properties ADD CONSTRAINT chk_properties_rent_amount_kobo CHECK (rent_amount_kobo >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE properties ADD CONSTRAINT chk_properties_status CHECK (
    status IS NULL OR status IN ('draft', 'pending_review', 'in_review', 'approved', 'active', 'live', 'paused', 'suspended', 'rejected', 'rented', 'archived')
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_properties_landlord ON properties (landlord_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_city_status ON properties (city, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_search_tsv ON properties USING GIN (search_tsv);

-- Property units alignment
ALTER TABLE property_units
  ADD COLUMN IF NOT EXISTS annual_rent_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS caution_deposit_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_plan VARCHAR(20) NOT NULL DEFAULT 'annual';

UPDATE property_units
SET annual_rent_kobo = ROUND(COALESCE(rent_amount, 0) * 100)::bigint
WHERE annual_rent_kobo = 0 AND COALESCE(rent_amount, 0) > 0;

UPDATE property_units
SET payment_plan = COALESCE(NULLIF(LOWER(rent_period), ''), payment_plan, 'annual')
WHERE LOWER(COALESCE(rent_period, '')) IN ('annual', 'bi_annual', 'bi-annual', 'quarterly', 'monthly');

UPDATE property_units SET payment_plan = 'bi_annual' WHERE payment_plan IN ('bi-annual', 'biannual');

DO $$ BEGIN
  ALTER TABLE property_units ADD CONSTRAINT chk_property_units_annual_rent_kobo CHECK (annual_rent_kobo >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE property_units ADD CONSTRAINT chk_property_units_payment_plan
    CHECK (payment_plan IN ('annual', 'bi_annual', 'bi-annual', 'quarterly', 'monthly'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_property_units_property ON property_units (property_id);

-- Listing screenings (auto-approval rules outcome)
CREATE TABLE IF NOT EXISTS listing_screenings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  decision VARCHAR(20) NOT NULL CHECK (decision IN ('approved', 'flagged')),
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  rules_version INTEGER NOT NULL DEFAULT 1,
  score NUMERIC(5,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_screenings_property ON listing_screenings (property_id, created_at DESC);

-- Saved properties (favourites)
ALTER TABLE saved_properties
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS price_alert BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS saved_rent_kobo BIGINT;

-- Saved searches (limit 10 per tenant, alerts, 60-day auto-pause)
CREATE TABLE IF NOT EXISTS saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  channels TEXT[] NOT NULL DEFAULT ARRAY['in_app']::text[],
  frequency VARCHAR(20) NOT NULL DEFAULT 'daily',
  paused_at TIMESTAMPTZ,
  pause_reason VARCHAR(120),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_digest_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE saved_searches
  ADD COLUMN IF NOT EXISTS alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS channels TEXT[] NOT NULL DEFAULT ARRAY['in_app']::text[];

CREATE INDEX IF NOT EXISTS idx_saved_searches_user ON saved_searches (user_id);

