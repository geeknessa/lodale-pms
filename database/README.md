# Lodale Database (`database/`)

## Canonical Migrations Location

All active PostgreSQL migrations live in a **single source of truth**:
- **`backend/src/db/migrations/`** — Numbered, transactional, idempotent SQL migrations (`000_baseline.sql` .. `013_*.sql` and any subsequent migrations).
- **`docs/backend/migration-checksums.json`** — Committed SHA-256 checksum lockfile for applied migrations. Once a migration is applied, it is **never** edited; every schema change is a new numbered migration.

*(Historical duplicate files that previously lived in `database/migrations/` have been archived in `database/_archive_migrations_duplicate/`.)*

## Reference Files in `database/`
- `schema.sql` — Historical PostgreSQL schema reference snapshot.
- `MISMATCH_REPORT.md` — Historical comparison between the earlier Prisma DB and JS backend.

## Commands (run from `backend/`)
```bash
cd backend
npm run db:migrate                  # Apply all pending migrations in transactions and record SHA-256 checksums
npm run db:status                   # Show applied/pending migrations and verify all checksums (exits non-zero on drift)
node src/db/migrate.js status --fail-on-drift  # CI check for migration drift
npm run db:verify                   # Verify all foreign keys (zero orphans), unique emails, valid roles, and money consistency
npm run db:seed:demo                # Seed the demo story (disabled when NODE_ENV=production)
npm run db:reset:test               # Reset and migrate the test database (*_test or NODE_ENV=test only)
```

## Backup & Restore
```bash
pg_dump --no-owner --no-privileges -Fc -f lodale-backup.dump "$DATABASE_URL"
pg_restore -d lodale_restore --no-owner --no-privileges lodale-backup.dump
```
