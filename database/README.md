# Lodale Database (`database/`)

## Structure
- `schema.sql` — Canonical PostgreSQL schema expected by the Lodale Express (`pg`) backend.
- `migrations/` — Numbered, idempotent, additive SQL migrations (`001_reconcile_js_backend_schema.sql`).
- `seed/` — Seed scripts directory (no standalone JS seed script is present on this branch; initial admin is created by `backend/src/db/db.js` when `ADMIN_PASSWORD` is set).
- `MISMATCH_REPORT.md` — Comparison between the live PostgreSQL database and what the JS backend requires.

## Connection
The backend reads `DATABASE_URL` from `backend/.env`.

## Apply Migrations
Run any `.sql` file in `database/migrations/` against `DATABASE_URL` using `psql` or Node (`pg`):
```bash
psql "$DATABASE_URL" -f database/migrations/001_reconcile_js_backend_schema.sql
```

## Verify
Connect to PostgreSQL and confirm all 19 JS backend tables and columns exist with zero mismatches.

