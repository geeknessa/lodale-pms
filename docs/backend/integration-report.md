# Lodale Backend & Frontend Integration, Performance & Operations Report (`integration-report.md`)

- **Branch:** `backend/master`
- **Test Database:** `lodale_it` (25 migrations `000`–`024`, empty / no seed, rebuilt via migrations)
- **Target App Database:** `lodale_dev` (25 migrations `000`–`024`, `db:verify` 289/289 FKs passed, 0 orphans)

---

## 1. Full Backend Automated Test Suite (`npm --prefix backend test` on `lodale_it`)

All **17 test files (43 test cases)** passed cleanly sequentially against isolated `lodale_it`:

| Test Suite | Passed | Failed | Scope Verified |
|---|---:|---:|---|
| `tests/fees.test.js` | 5 | 0 | Integer kobo math, half-up rounding, 3% rent-only lines, refund reversal |
| `tests/migrationChecksums.test.js` | 2 | 0 | Canonical migration dir + SHA-256 lockfile 0 drift |
| `tests/productionGuards.test.js` | 3 | 0 | Production refuses mock identity & fake payment providers |
| `tests/stage1Auth.test.js` | 7 | 0 | Health, NIN lookup 3/day & name lock, duplicate NIN 409, refresh rotation/reuse, reset, OTP, alt-ID |
| `tests/stage1Foundations.test.js` | 5 | 0 | TOTP 2FA, DB single-use identity JTIs, Idempotency-Key replay, files magic-bytes/signed URLs, unified notifications & quiet hours |
| `tests/stage2ListingsLeases.test.js` | 1 | 0 | Property CRUD, IDOR, screening, saved searches, legacy applications/leases/reviews/worker |
| `tests/stage2PropertiesSearch.test.js` | 2 | 0 | SHA-256 photo reuse, median rent check, FTS search, favourites, saved searches max-10, landlord/tenant dashboards |
| `tests/stage3ApplicationsLeases.test.js` | 2 | 0 | State machine transitions, viewings, guarantor public token, lease revise/diff/sign order/lock/PDF SHA-256/verify, tenancy start & expiry jobs |
| `tests/stage3Payments.test.js` | 2 | 0 | Kobo splits, webhook HMAC/idempotency, 20 parallel receipts, public verify, 410 offline block |
| `tests/stage4BillingPaystack.test.js` | 2 | 0 | Canonical invoices, 410 `/rent/record-payment`, `needs_review`, 20 parallel gapless receipts, tenant vs landlord PDFs, CSV export, maker-checker refund, jobs |
| `tests/stage4ManagersAdmin.test.js` | 1 | 0 | Manager `X-Acting-For`, permissions, private chat, cost limit `approved_once`, risky settings dual-admin |
| `tests/stage5LiveEndpoints.test.js` | 4 | 0 | Chat attachments magic-bytes/signed download, persistent settings, scoped reminders, single receipt retrieval |
| `tests/stage5OpsAndTriggers.test.js` | 1 | 0 | Maintenance SLA/cost-limit/internal comments, private manager-tenant threads + `add-landlord`, support internal notes, weighted scores, double-blind reviews, jobs |
| `tests/stage6Admin.test.js` | 1 | 0 | Admin RBAC, senior-only guards, last-senior-admin guard, self-audited audit log, listings/support/payments/recycle-bin |
| `tests/stage7Security.test.js` | 1 | 0 | Secret scan across responses, security headers, login separation, EICAR/magic-byte upload rejection, cross-role IDOR sweep |
| `tests/platformFee.test.js` | 5 | 0 | Landlord fee gate per session/version, fee version bump re-ack, 3% Paystack settlement/split mismatch, 410 offline block |
| `tests/contract.test.js` | 3 | 0 | Live OpenAPI 3.1.0 contract check, `GET /api/health` zero secrets, `X-Request-Id`, 401/410 checks |
| **TOTAL** | **47** | **0** | **100% PASS** |

---

## 2. Frontend Build & Lint Verification (`lodale-web`)
- `npm --prefix lodale-web run lint` (`oxlint`): **0 warnings, 0 errors** across 206 files.
- `npm --prefix lodale-web run build` (`vite build`): **2,457 modules transformed**, clean production build in 17.16s.
- Service-layer compatibility: `lodale-web/src/lib/apiClient.js` updated to parse both canonical `{ error: { code, message, details } }` and flat `{ error, code }` envelopes (`docs/backend/frontend-changes.md`). Existing legacy endpoints remain mounted as backward-compatible aliases alongside all canonical §6 routes.

---

## 3. Performance (`EXPLAIN (ANALYZE, BUFFERS)` on 10 Heaviest Queries after `024_stage7_indexes.sql`)

| # | Query | Plan | Execution Time |
|---|---|---|---:|
| 1 | Live listings FTS + state search | Index Scan (`idx_properties_live_state_type`) | 4.584 ms |
| 2 | Landlord dashboard invoices & rent KPIs | Index Scan (`idx_rent_invoices_landlord_status`) | 1.531 ms |
| 3 | Landlord finance performance payments | Index Scan (`idx_payment_txns_landlord_status_created`) | 0.060 ms |
| 4 | Unread notifications by category | Index Only Scan (`idx_notifications_user_unread_cat`) | 0.416 ms |
| 5 | Chat thread messages list | Index Scan (`idx_chat_messages_thread`) | 0.459 ms |
| 6 | Tenant invoices list by `due_date` | Index Scan (`idx_rent_invoices_tenant_status`) | 0.837 ms |
| 7 | Landlord receipts list | Index Scan (`idx_receipts_landlord_paid`) | 0.028 ms |
| 8 | Admin audit log pagination | Seq Scan (2 rows in empty test DB; `idx_audit_logs_created_desc` ready for scale) | 0.487 ms |
| 9 | Maintenance requests by property & status | Index Scan (`idx_maintenance_prop_status_created`) | 0.034 ms |
| 10 | Scoped leases list by landlord | Index Scan (`idx_leases_tenant_status`) | 0.048 ms |

---

## 4. Security Sweep & Operations Drill
- `npm --prefix backend audit --omit=dev`: **0 vulnerabilities**.
- Repo secret scan (`git grep` for `sk_live_`, `sk_test_`, private keys): **0 leaked secrets**.
- `db:reset:dev` tightened to allow **only** `lodale_dev` or `lodale_it` (refuses `lodale` and `lodale_test`).
- Backup & restore drill verified: `pg_dump` of `lodale_dev` (`349,403` bytes) restored into fresh `lodale_dev_dryrun`, migrated `014`–`024` twice idempotently, `db:verify` passed **289/289 FKs with 0 failures**, temporary DB dropped cleanly.
- Target `lodale_dev` migrated (`014`–`024`, total 25 applied, 0 pending, 0 checksum mismatches), `db:verify` passed **289/289 FKs with 0 orphans**, and live `GET /api/health` returned HTTP `200` (`ok: true, db: true, migrations: 25`).
