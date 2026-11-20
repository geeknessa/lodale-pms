-- 009_normalize_stage2_enums.sql
-- Rollback note: Cast frequency back to SavedSearchFrequency enum if needed.
-- Converts saved_searches.frequency from legacy Prisma enum to VARCHAR(20) matching schema-proposal.sql.

ALTER TABLE saved_searches
  ALTER COLUMN frequency DROP DEFAULT,
  ALTER COLUMN frequency TYPE VARCHAR(20) USING LOWER(frequency::text),
  ALTER COLUMN frequency SET DEFAULT 'daily';

