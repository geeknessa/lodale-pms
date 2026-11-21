# Database Migration Checksum Fix & `lodale_dev` Verification Report

## 1. Root Cause
Three applied migration files in `backend/src/db/migrations/` (`002_convert_text_ids_to_uuid.sql`, `012_property_images_table.sql`, and `013_property_images_storage_url.sql`) were modified in commit `b92676e9` **after** they had already been applied to `lodale` and recorded in `public.schema_migrations`. Meanwhile, a second duplicate directory (`database/migrations/`) held the exact originally applied versions of `002`, `012`, and `013` (while drifting on `008`, `009`, and `011`), causing `backend/src/db/migrate.js` to detect SHA-256 mismatches against `public.schema_migrations`.

---

## 2. 14-File Checksum Table (`public.schema_migrations` vs. `backend/src/db/migrations/`)

All checksums below are computed with the runner's `sha256(text)` function (UTF-8 with `\r\n` normalized to `\n`) and locked in [docs/backend/migration-checksums.json](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/backend/migration-checksums.json):

| # | Migration Filename | Recorded Checksum (`public.schema_migrations`) | File Checksum (`backend/src/db/migrations/`) | Status |
|---|---|---|---|---|
| 000 | `000_baseline.sql` | `c84db49a9353de3b60450455eb7f0417d4ac09a61d0eb01ad994c3e62ff4d4d8` | `c84db49a9353de3b60450455eb7f0417d4ac09a61d0eb01ad994c3e62ff4d4d8` | MATCH |
| 001 | `001_reconcile_js_backend_schema.sql` | `3912f2b65fb5d0987c39eed5a37150fca89698f5cd88d6c1f427c214d17fe3db` | `3912f2b65fb5d0987c39eed5a37150fca89698f5cd88d6c1f427c214d17fe3db` | MATCH |
| 002 | `002_convert_text_ids_to_uuid.sql` | `3bc9405a95d85d8cb4fa499c457d2a80ada2d691e55b7c40430a5ba2faa6e7a5` | `3bc9405a95d85d8cb4fa499c457d2a80ada2d691e55b7c40430a5ba2faa6e7a5` | MATCH (Restored) |
| 003 | `003_identity_and_verification.sql` | `f52595dfe734075cbca0c6c7894fef9ecc6420073621af4f89acc253d174d67b` | `f52595dfe734075cbca0c6c7894fef9ecc6420073621af4f89acc253d174d67b` | MATCH |
| 004 | `004_properties_units_listings_screening.sql` | `bf5daec5fe167c3ea8756e40e536023ab1aa693816fefb81d30bf31bf41bfedc` | `bf5daec5fe167c3ea8756e40e536023ab1aa693816fefb81d30bf31bf41bfedc` | MATCH |
| 005 | `005_applications_leases_documents.sql` | `1177b7acd1b437d727d3f143e7dc1b8a5c5f30b51ae186f97826bc2d56a5ba49` | `1177b7acd1b437d727d3f143e7dc1b8a5c5f30b51ae186f97826bc2d56a5ba49` | MATCH |
| 006 | `006_billing_payments_receipts.sql` | `570013968f2d05851ba6a230acdf1d570942f4a8752842340f291e46d1dd2a19` | `570013968f2d05851ba6a230acdf1d570942f4a8752842340f291e46d1dd2a19` | MATCH |
| 007 | `007_maintenance_chat_notifications_managers_admin.sql` | `1f51788b786b54cbe2dc8a43da0304a1c404c7c836c30ee1d197ff17920ee1b3` | `1f51788b786b54cbe2dc8a43da0304a1c404c7c836c30ee1d197ff17920ee1b3` | MATCH |
| 008 | `008_normalize_auth_columns.sql` | `1fe6aeb342d896b0924ace7b5651ef8d97b8c9f2cade0264cfa27234da5ccc27` | `1fe6aeb342d896b0924ace7b5651ef8d97b8c9f2cade0264cfa27234da5ccc27` | MATCH (Canonical) |
| 009 | `009_normalize_stage2_enums.sql` | `24b0b3b77bea1b6e6c818cee6387cc0ad4f7ca9275ed440bc30667667016bef6` | `24b0b3b77bea1b6e6c818cee6387cc0ad4f7ca9275ed440bc30667667016bef6` | MATCH (Canonical) |
| 010 | `010_nullable_legacy_profile_cols.sql` | `fd1db67364969abe7156591b99d2324409474915acec4dc84f2e6d32893c5a6f` | `fd1db67364969abe7156591b99d2324409474915acec4dc84f2e6d32893c5a6f` | MATCH |
| 011 | `011_normalize_receipts_legacy_cols.sql` | `82b394e978a427b57b3741647909776e3cfafe5220ea5d020780942cb631abe9` | `82b394e978a427b57b3741647909776e3cfafe5220ea5d020780942cb631abe9` | MATCH (Canonical) |
| 012 | `012_property_images_table.sql` | `bf5da9bf0e03a5a46999a9b12ec35686868578b5455f8bfd009821971da8d963` | `bf5da9bf0e03a5a46999a9b12ec35686868578b5455f8bfd009821971da8d963` | MATCH (Restored) |
| 013 | `013_property_images_storage_url.sql` | `a82dadf5f5eb24433815b239a98d52fcadc576d010cd8cf54e30ad75a662c433` | `a82dadf5f5eb24433815b239a98d52fcadc576d010cd8cf54e30ad75a662c433` | MATCH (Restored) |

---

## 3. Single Source of Truth & Runner Hardening
- **`backend/src/db/migrations/`** is now the sole migration directory. The duplicate `database/migrations/*.sql` files were archived to `database/_archive_migrations_duplicate/` with a `README.md`, and `database/README.md` + `docs/backend/decisions.md` were updated.
- **`backend/src/db/migrate.js`**:
  - `db:status` displays per-file checksum status and exits with code `1` and a red error message if any applied migration's checksum differs from its file.
  - `db:migrate` performs a pre-flight check across all applied migrations and refuses to run if any file has drifted, listing all drifted files and remediation instructions.
  - Added `--fail-on-drift` (e.g., `node src/db/migrate.js status --fail-on-drift`) verifying both `docs/backend/migration-checksums.json` and `public.schema_migrations`.
- **`backend/tests/migrationChecksums.test.js`**: Automated test failing if any committed migration listed in `docs/backend/migration-checksums.json` is edited or missing, or if duplicate `.sql` files reappear in `database/migrations/`.

---

## 4. What `spanr` Is (Read-Only Audit)
- `spanr` is an unrelated **automotive workshop and vehicle service management project** (55 tables: `vehicles`, `vehicle_listings`, `vehicle_handovers`, `workshops`, `workshop_leads`, `branches`, `customers`, `customer_workshop_relationships`, `jobs`, `job_items`, `part_requests`, `technician_stats`, `fleet_accounts`, `loyalty_rewards`, etc.) that shared the original PostgreSQL instance when `000_baseline.sql` was dumped via `pg_dump`.
- In `lodale`, 43 of the 55 `spanr` tables have `0` rows; 12 have small seed counts (`users`: 8, `staff_profiles`: 6, `services`: 5, `refresh_tokens`: 4, and 1 row each in `branches`, `branch_closures`, `customers`, `customer_workshop_relationships`, `otp_logs`, `platform_admin_profiles`, `vehicles`, `workshops`).
- No Lodale runtime code, models, controllers, routes, `db:verify`, or migrations `001`–`013` depend on `spanr`.

---

## 5. `lodale_dev` Migration & Schema Equivalence vs. `lodale` (`public` schema)
- Confirmed `backend/.env` targets `lodale_dev` and confirmed `lodale_dev` was initially empty (`0` tables).
- Ran `npm run db:migrate`, `npm run db:status`, `node src/db/migrate.js status --fail-on-drift`, and `npm run db:verify` against `lodale_dev`: all 14 migrations applied cleanly, 0 pending, 0 checksum mismatches, and all 192 foreign-key and integrity checks passed.
- Read-only `public` schema comparison between `lodale_dev` and `lodale`:
  - **Tables:** `90` in `lodale_dev` vs. `90` in `lodale` (`0` differences).
  - **Columns (types, lengths, precision, nullability, defaults):** `1,197` vs. `1,197` (`0` differences).
  - **Indexes:** `280` vs. `280` (`0` differences).
  - **Enums:** `53` vs. `53` (`0` differences).
  - **Sequences:** `2` vs. `2` (`0` differences).
  - **Constraints:** `979` vs. `979` (`0` missing, `0` extra). Only 1 syntactic `pg_get_constraintdef` display difference on `ratings.ratings_rating_type_check` (`ARRAY[('landlord_rates_tenant'::varchar)::text, ...]` vs. `(ARRAY['landlord_rates_tenant'::varchar, ...])::text[]`), which is semantically identical in PostgreSQL.

---

## 6. Backend Startup (`lodale_dev`) & Test Suite Results (`lodale_test_run`)
- Startup config line confirmed `database: "lodale_dev"`, `paymentsProvider: "paystack"`, `PAYSTACK_SECRET_KEY: "defined (sk_test_...026d)"`, `PAYSTACK_PUBLIC_KEY: "defined (pk_test_...a84a)"`, `JWT_SECRET: "defined"`, `JWT_REFRESH_SECRET: "defined"`, and `NIN_HASH_SECRET: "defined"`.
- All 5 backend test files (`migrationChecksums.test.js`, `stage1Auth.test.js`, `stage2ListingsLeases.test.js`, `stage3Payments.test.js`, `stage4ManagersAdmin.test.js`) were executed against a temporary database `lodale_test_run` (created and dropped after the run, leaving `lodale` and `lodale_test` completely untouched) and **all passed with exit code 0**.
