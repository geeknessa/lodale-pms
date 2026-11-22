# Lodale Backend Master Build Progress (`progress.md`)

- **Branch:** `backend/master` (baseline tag: `pre-backend-master` at `8257cf9`)
- **Current Stage:** Stage 2 — Properties, Listings, Search **COMPLETE** → Ready for **Stage 3: Viewings, Applications, Tenancies, Leases & Documents**
- **Target App DB:** `lodale_dev` (backed up to `C:\Users\PC USER\lodale-backups\lodale_dev_pre_backend_master.sql`, `371,241` bytes; untouched so far)
- **Test Scratch DB:** `lodale_it` (20 migrations `000`–`019`, 0 drift, `db:verify` 219/219 clean)
- **Untouched DBs:** `lodale` and `lodale_test` (strictly never touched)

---

## Stage History

| Stage | Phase | Status | Tag / Commit | Tests & Notes |
|---|---|---|---|---|
| **Stage 0** | 0.1–0.3 Safety, Audit & Contract Regen | **Done** | `0382092` (`backend-master-stage-0-done`) | 13/13 unit+contract PASS; `lodale_dev` backed up; 268 canonical ops generated. |
| **Stage 1** | 1.1–1.7 Foundations | **Done** | `cd269d7` (`backend-master-stage-1-done`) | 25/25 PASS; `018_stage1_foundations.sql`; `db:verify` 209/209 clean. |
| **Stage 2** | Properties, Listings, Search, Dashboards | **Done** | *(committing now → `backend-master-stage-2-done`)* | **7/7 PASS** (`stage2PropertiesSearch` 2/2, `migrationChecksums` 2/2, `contract` 3/3); `019_stage2_properties_listings_search.sql` idempotent twice; `db:verify` 219/219 clean. Built: `file_hashes` SHA-256 photo-reuse detection, `listing_reports`, FTS `search_tsv` GIN trigger/index, canonical §6.4 endpoints (draft autosave, photos upload/order/delete, units CRUD/duplicate, listings submit/pause/resume/explore/search/similar/report, favourites, saved-searches max-10, landlord & tenant dashboard endpoints), disabled legacy `autoApprovalService`. |
| **Stage 3** | Viewings, Applications, Tenancies, Leases, PDFs | **Next** | — | Migration `020_stage3_applications_leases_documents.sql`, application state machine (§7.1), guarantor public flow, lease template generator (15 clauses + 4 schedules, Clause 4 Lodale-only payment), lease versions/diff/change-requests/signatures/lock/addenda/renew/terminate, real PDF generator (DRAFT watermark + executed SHA-256 + agreement number `LDL-TA-YYYY-NNNNN` + public `/verify/agreement/:code`), tenancies/checklist/inspections/deposit-settlement, Stage 3 tests. |
| **Stage 4** | Billing, Paystack, Receipts, Refunds, Finance | Pending | — | — |
| **Stage 5** | Maintenance, Chat, Support, Managers, Reviews, Scores, Triggers | Pending | — | — |
| **Stage 6** | Admin Complete Suite | Pending | — | — |
| **Stage 7** | Hardening, Performance, Integration, Ops & Apply to `lodale_dev` | Pending | — | — |

---

## Canonical Endpoint Status Snapshot (268 Operations in `openapi.yaml`)

| Status | Count | Delta from Stage 1 |
|---|---:|---:|
| **Done** (Matches spec) | 121 | +30 (all §6.4 complete!) |
| **Differs** (Legacy path/envelope/units) | 63 | -8 |
| **Missing** (Stages 3–6) | 84 | -22 |
| **Total** | **268** | 0 |

---

## Exact Next Step
Begin **Stage 3**: create `020_stage3_applications_leases_documents.sql`, build canonical §6.5–§6.6 routes + pure-Node PDF generator (`backend/src/documents/pdfBuilder.js`) + 15-clause/4-schedule lease template engine (`backend/src/documents/leaseTemplate.js`) + application state-machine service, and verify with Stage 3 tests + contract test + `db:verify:it`.
