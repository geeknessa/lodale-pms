# Lodale Backend Master Build Progress (`progress.md`)

- **Branch:** `backend/master` (baseline tag: `pre-backend-master` at `8257cf9`)
- **Current Stage:** Stage 1 — Foundations **COMPLETE** → Ready for **Stage 2: Properties, Listings, Search**
- **Target App DB:** `lodale_dev` (backed up to `C:\Users\PC USER\lodale-backups\lodale_dev_pre_backend_master.sql`, `371,241` bytes; untouched so far)
- **Test Scratch DB:** `lodale_it` (19 migrations `000`–`018`, 0 drift, `db:verify` 209/209 clean)
- **Untouched DBs:** `lodale` and `lodale_test` (strictly never touched)

---

## Stage History

| Stage | Phase | Status | Tag / Commit | Tests & Notes |
|---|---|---|---|---|
| **Stage 0** | 0.1–0.3 Safety, Audit & Contract Regen | **Done** | `0382092` (`backend-master-stage-0-done`) | 13/13 unit+contract PASS; `lodale_dev` backed up; 268 canonical ops generated in `openapi.yaml` & `endpoints.md`. |
| **Stage 1** | 1.1–1.7 Foundations | **Done** | *(committing now → `backend-master-stage-1-done`)* | **25/25 PASS** (`stage1Foundations` 5/5, `stage1Auth` 7/7, `contract` 3/3, `fees` 5/5, `migrationChecksums` 2/2, `productionGuards` 3/3); `018_stage1_foundations.sql` idempotent twice; `db:verify` 209/209 clean. Built: standard `ErrorEnvelope`, `idempotencyMiddleware`, `requireAdminSenior`/`requireAdmin2fa`, canonical 11 permission key aliases, RFC 6238 TOTP + AES-256-GCM 2FA, `/auth/admin/login`, DB-backed `used_identity_tokens`, sessions list/revoke, email verify, `/files` + signed URLs + `storage:purge`, `/dev/outbox`, `/dev/jobs/tick`, full 70+ event Section 9 `notificationCatalog.js` + `notify()` + quiet hours/rate-limit/deliveries, Stage 1 worker jobs, Section 6.3 profile/settings/export/delete endpoints. |
| **Stage 2** | Properties, Units, Listings, Screening, Search, Dashboards | **Next** | — | Migration `019_stage2_properties_listings_search.sql` (`file_hashes`, FTS GIN index, canonical `listings`/`favourites`/`saved_searches`), canonical §6.4 endpoints, screening service w/ reused-photo SHA-256, landlord/tenant dashboard endpoints, Stage 2 tests. |
| **Stage 3** | Viewings, Applications, Tenancies, Leases, PDFs | Pending | — | — |
| **Stage 4** | Billing, Paystack, Receipts, Refunds, Finance | Pending | — | — |
| **Stage 5** | Maintenance, Chat, Support, Managers, Reviews, Scores, Triggers | Pending | — | — |
| **Stage 6** | Admin Complete Suite | Pending | — | — |
| **Stage 7** | Hardening, Performance, Integration, Ops & Apply to `lodale_dev` | Pending | — | — |

---

## Canonical Endpoint Status Snapshot (268 Operations in `openapi.yaml`)

| Status | Count | Delta from Stage 0 |
|---|---:|---:|
| **Done** (Matches spec) | 91 | +56 (all §6.1, §6.2, §6.3, §6.12 complete!) |
| **Differs** (Legacy path/envelope/units) | 71 | -23 |
| **Missing** (Stages 2–6) | 106 | -33 |
| **Total** | **268** | 0 |

---

## Exact Next Step
Begin **Stage 2**: create `019_stage2_properties_listings_search.sql`, implement canonical §6.4 routes (properties draft/photos/units, listings submit/status/explore/search/similar/report, favourites, saved-searches max-10, `/dashboard/landlord` gross/net + cash/earned chart series, `/dashboard/tenant`), enhance `screeningService.js` with `file_hashes` SHA-256 photo reuse detection, disable legacy conflicting `autoApprovalService`, and pass Stage 2 tests + contract test + `db:verify:it`.
