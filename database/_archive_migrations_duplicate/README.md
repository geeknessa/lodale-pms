# Archived Duplicate Migrations (`database/_archive_migrations_duplicate/`)

## Why these files are archived here

Previously, SQL migrations were stored in two places (`backend/src/db/migrations/` and `database/migrations/`), which led to drift across 6 files (`002`, `008`, `009`, `011`, `012`, `013`).

- **Single Canonical Source of Truth:** `backend/src/db/migrations/` is now the **only** active migration directory so `backend/` can be deployed as a self-contained service.
- **Canonical Versions:**
  - `002_convert_text_ids_to_uuid.sql`, `012_property_images_table.sql`, and `013_property_images_storage_url.sql` in `backend/src/db/migrations/` match the exact SHA-256 checksums recorded in `public.schema_migrations`.
  - `008_normalize_auth_columns.sql`, `009_normalize_stage2_enums.sql`, and `011_normalize_receipts_legacy_cols.sql` in `backend/src/db/migrations/` are the canonical applied versions.
- **Immutability Rule:** Once a migration has been applied and recorded in `docs/backend/migration-checksums.json`, it must **never** be edited. Every subsequent schema change must be added as a new numbered migration in `backend/src/db/migrations/`.
