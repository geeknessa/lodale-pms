# Stage 1 Report — Database Migration & Auth Hardening

## What Changed
- **Backup & Safety**:
  - Created pre-migration dumps outside the repo: `lodale-dev-pre-backend.sql` (`1,038,193` bytes) and `lodale-dev-pre-backend.dump` (`881,460` bytes).
  - Captured live schema as `000_baseline.sql` (`248,499` bytes).
  - Created `lodale_migrate_check` (restored from dump) and `lodale_test` (empty test DB).
- **Migration Runner & Cross-Cutting Blocks**:
  - Built `backend/src/db/migrate.js` (`db:migrate`, `db:status`, `db:reset:test`) and `backend/src/db/verify.js` (`db:verify`).
  - Removed runtime `database/schema.sql` synchronization from `backend/src/db/db.js`; server now verifies migration status on startup.
  - Added `backend/src/utils/logger.js`, `backend/src/utils/audit.js`, `backend/src/services/notificationDispatcher.js`, `backend/src/services/storageService.js`, and updated `backend/src/middlewares/authMiddleware.js` (`requireVerified`, `requirePermission`, `resolveScope` with `X-Acting-For`).
- **Ordered Migrations (`000`–`008`)**:
  - Converted all 67 tables' `TEXT` UUIDs (`nonUuid=0`) to native `UUID` in `002_convert_text_ids_to_uuid.sql` and recreated all 191 FKs with zero orphan rows.
  - Added identity, properties/units/screening, applications/leases/documents, billing/payments/receipts, maintenance/chat/notifications/managers/admin tables, `*_kobo` BIGINT columns, `audit_logs` append-only trigger, and `updated_at` triggers.
- **Auth & Identity Hardening**:
  - Added `POST /api/identity/nin-lookup` (3/day limit per IP, device, NIN hash; single-use 15m `identityToken` locking name on `register`; `409` on duplicate `nin_hash` per role).
  - Added `POST /api/auth/refresh` (with reuse detection revoking token family), `logout`, `forgot-password`, `reset-password`, `send-otp`, `verify-otp`, `2fa/toggle`.
  - Added `POST /api/verifications/alternative-id`, `GET /api/invites/:token`, `POST /api/invites/:token/respond`, `/api/files/signed/:token`, and DB-backed `/api/health`.
  - Fixed `verifyEmailChangeSchema` (`newEmail` preserved) and removed `demoCode` and `defaultPassword` from API responses.

## Verification
- `lodale_migrate_check`: All 9 migrations (`000`–`008`) applied, idempotent on re-run, `db:verify` passed (`191` FKs, 0 orphans).
- `lodale` (dev DB): All 9 migrations (`000`–`008`) applied, `db:verify` passed (`191` FKs, 0 orphans).
- `backend/tests/stage1Auth.test.js`: `7/7` tests passed against `lodale_test`.

