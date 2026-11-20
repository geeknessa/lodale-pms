# Lodale Database (`database/`)

## Structure
- `schema.sql` — Canonical PostgreSQL schema reference.
- `migrations/` — Numbered, transactional, idempotent SQL migrations (`000_baseline.sql` .. `007_*.sql`), mirrored in `backend/src/db/migrations/` so `backend/` is self-contained.
- `MISMATCH_REPORT.md` — Historical comparison between the earlier Prisma DB and JS backend.

## Commands (run from `backend/`)
- `npm run db:migrate` — Apply all pending migrations in transactions and record SHA-256 checksums in `schema_migrations`.
- `npm run db:status` — Show applied and pending migrations.
- `npm run db:verify` — Verify all foreign keys (zero orphans), unique emails, valid roles, and kobo/numeric consistency.
- `npm run db:seed:demo` — Seed the demo story (disabled when `NODE_ENV=production`).
- `npm run db:reset:test` — Reset and migrate the test database (`*_test` or `NODE_ENV=test` only).

## Backup & Restore
```bash
pg_dump --no-owner --no-privileges -Fc -f lodale-backup.dump "$DATABASE_URL"
pg_restore -d lodale_restore --no-owner --no-privileges lodale-backup.dump
```
