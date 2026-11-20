-- 008_normalize_auth_columns.sql
-- Rollback note: Cast role and id_verification_status back to enum if needed.
-- Converts legacy Prisma enum columns on users to VARCHAR(30) matching schema-proposal.sql.

ALTER TABLE users
  ALTER COLUMN role DROP DEFAULT,
  ALTER COLUMN role TYPE VARCHAR(30) USING LOWER(role::text),
  ALTER COLUMN role SET DEFAULT 'tenant',
  ALTER COLUMN id_verification_status DROP DEFAULT,
  ALTER COLUMN id_verification_status TYPE VARCHAR(30) USING LOWER(id_verification_status::text),
  ALTER COLUMN id_verification_status SET DEFAULT 'unverified';

