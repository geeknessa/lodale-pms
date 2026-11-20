# Backend Architecture Decisions

1. **IDs converted in-place from TEXT to native UUID (`002_convert_text_ids_to_uuid.sql`)**: Inspected all 67 tables in the live `lodale` database and confirmed `nonUuid = 0` across every table. Converted all primary keys, foreign key columns, and `*_id` UUID columns to `UUID` in a single transaction while recreating all 191 foreign keys, preserving all existing IDs without needing `legacy_id` remapping.
2. **Legacy Prisma enum normalization (`008_normalize_auth_columns.sql`)**: Converted `users.role` and `users.id_verification_status` to `VARCHAR(30)` with lowercase `CHECK` constraints (`primary_role` as single source of truth), matching `docs/backend-contract/schema-proposal.sql`.
3. **Database-first `migrate.js` + self-contained `backend/src/db/migrations/`**: Removed runtime `database/schema.sql` synchronization from `backend/src/db/db.js`. Startup checks `schema_migrations` and exits in production if migrations are pending. Migrations live inside `backend/src/db/migrations/` (mirrored to `database/migrations/`) so `backend/` runs standalone.
4. **Notification & Storage Adapters**: Dev mode writes email/SMS/WhatsApp payloads to `backend/.data/outbox/` and private uploads to `backend/.data/uploads/` with magic-byte validation and HMAC-signed short-lived URLs (`/api/files/signed/:token`).
5. **Test Runner**: Used Node's built-in `node --test` against `lodale_test` (since `jest` and `supertest` were not installed in `backend/package.json`).

