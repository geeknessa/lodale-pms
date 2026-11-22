-- 019_stage2_properties_listings_search.sql
-- Stage 2: file_hashes (SHA-256 reused-photo detection), listing_reports,
-- property_images file_id/sha256, property_units occupancy/unit_type,
-- properties full-text search trigger + GIN index, saved_properties id, saved_search_matches property_id.
-- Rollback note: DROP listing_reports, file_hashes; DROP TRIGGER trg_properties_search_tsv; DROP added columns/indexes.

-- 1. file_hashes (4.3 — reused-photo detection across landlords)
CREATE TABLE IF NOT EXISTS file_hashes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sha256 TEXT NOT NULL,
  file_id UUID REFERENCES files(id) ON DELETE CASCADE,
  property_id UUID REFERENCES properties(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES listings(id) ON DELETE CASCADE,
  landlord_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_file_hashes_sha256 ON file_hashes(sha256);
CREATE INDEX IF NOT EXISTS idx_file_hashes_property_id ON file_hashes(property_id);
CREATE INDEX IF NOT EXISTS idx_file_hashes_landlord_id ON file_hashes(landlord_id);

-- 2. listing_reports (4.3)
CREATE TABLE IF NOT EXISTS listing_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES listings(id) ON DELETE SET NULL,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed', 'actioned')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_reports_property_id ON listing_reports(property_id);
CREATE INDEX IF NOT EXISTS idx_listing_reports_status ON listing_reports(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_listing_reports_updated_at ON listing_reports;
CREATE TRIGGER trg_listing_reports_updated_at
  BEFORE UPDATE ON listing_reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- 3. Extend property_images (4.3)
ALTER TABLE property_images
  ADD COLUMN IF NOT EXISTS file_id UUID REFERENCES files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sha256 TEXT;
CREATE INDEX IF NOT EXISTS idx_property_images_property_sort ON property_images(property_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_property_images_sha256 ON property_images(sha256) WHERE sha256 IS NOT NULL;

-- 4. Extend property_units (4.3)
ALTER TABLE property_units
  ADD COLUMN IF NOT EXISTS unit_type VARCHAR(60),
  ADD COLUMN IF NOT EXISTS occupancy VARCHAR(20) NOT NULL DEFAULT 'vacant' CHECK (occupancy IN ('vacant', 'occupied'));
CREATE INDEX IF NOT EXISTS idx_property_units_property_id ON property_units(property_id);
CREATE INDEX IF NOT EXISTS idx_property_units_occupancy ON property_units(property_id, occupancy);

-- 5. Full-text search trigger & GIN index on properties (4.3 & Section 6.4)
CREATE OR REPLACE FUNCTION update_properties_search_tsv()
RETURNS TRIGGER AS $$
BEGIN
  NEW.search_tsv := to_tsvector(
    'english',
    COALESCE(NEW.title, '') || ' ' ||
    COALESCE(NEW.description, '') || ' ' ||
    COALESCE(NEW.address, '') || ' ' ||
    COALESCE(NEW.address_line1, '') || ' ' ||
    COALESCE(NEW.city, '') || ' ' ||
    COALESCE(NEW.lga, '') || ' ' ||
    COALESCE(NEW.area, '') || ' ' ||
    COALESCE(NEW.state, '') || ' ' ||
    COALESCE(NEW.property_type, '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_properties_search_tsv ON properties;
CREATE TRIGGER trg_properties_search_tsv
  BEFORE INSERT OR UPDATE OF title, description, address, address_line1, city, lga, area, state, property_type
  ON properties
  FOR EACH ROW EXECUTE FUNCTION update_properties_search_tsv();

UPDATE properties SET title = title WHERE search_tsv IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_search_tsv_gin ON properties USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_properties_live_search ON properties(state, city, status, created_at DESC) WHERE deleted_at IS NULL;

-- 6. Extend saved_properties (favourites) & saved_search_matches
ALTER TABLE saved_properties
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
UPDATE saved_properties SET id = gen_random_uuid() WHERE id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_properties_id ON saved_properties(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_properties_user_prop ON saved_properties(user_id, property_id);

ALTER TABLE saved_search_matches
  ADD COLUMN IF NOT EXISTS property_id UUID REFERENCES properties(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_saved_search_matches_search_prop ON saved_search_matches(saved_search_id, property_id);
