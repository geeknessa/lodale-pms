-- 010_nullable_legacy_profile_cols.sql
-- Rollback note: Re-add NOT NULL if needed after backfilling.
-- Ensures optional tenant_profiles and leases columns from legacy Prisma schema have safe defaults.

ALTER TABLE tenant_profiles
  ALTER COLUMN occupation DROP NOT NULL,
  ALTER COLUMN occupation SET DEFAULT '',
  ALTER COLUMN employment_status DROP NOT NULL,
  ALTER COLUMN employment_status SET DEFAULT 'EMPLOYED',
  ALTER COLUMN updated_at SET DEFAULT NOW();

ALTER TABLE leases
  ALTER COLUMN tenancy_id DROP NOT NULL;
