# Lodale Backend Master Build Progress (`progress.md`)

- **Branch:** `backend/master` (baseline tag: `pre-backend-master` at `8257cf9`)
- **Current Stage:** Stage 0 — Safety and Audit
- **Current Phase:** 0.3 Complete → Ready for **Stage 1: Foundations**
- **Target App DB:** `lodale_dev` (backed up outside repo to `C:\Users\PC USER\lodale-backups\lodale_dev_pre_backend_master.sql`, `371,241` bytes; currently 14 applied `000`–`013`, 4 pending `014`–`017`, 0 drift, 0 business rows)
- **Test Scratch DB:** `lodale_it` (rebuilt from zero, 18 applied `000`–`017`, 0 drift, `db:verify` 195/195 clean)
- **Untouched DBs:** `lodale` and `lodale_test` (strictly never touched)

---

## Stage History

| Stage | Phase | Status | Tag / Commit | Notes |
|---|---|---|---|---|
| **Stage 0** | 0.1 Safety & Backup | **Done** | *(pending commit)* | `pg_dump` backup of `lodale_dev` outside repo verified non-empty; `lodale_it` rebuilt from zero (18 migrations, 195 verify rules). |
| **Stage 0** | 0.2 Full Audit & Contract Regen | **Done** | *(pending commit)* | Created `table-mapping.md` (88 spec tables → 46 exact, 18 mapped, 24 net-new), `gap-db.md`, `gap-api.md`, `spec-questions.md` (18 conflicts resolved), regenerated `openapi.yaml` & `endpoints.md` (268 canonical operations across 232 paths). |
| **Stage 0** | 0.3 Migration Runner, Env & Contract Test | **Done** | *(pending commit)* | Updated `backend/.env.example` (all §3.1 names, comments only), added `lodale-web/.env.example`, updated `env.js` validation & masked report, fixed `npm test` (`tests/runAll.js`), added live `npm run qa:contract` (`tests/contract.test.js`). |
| **Stage 1** | 1.1–1.7 Foundations | **Next** | — | Middlewares/Idempotency/ErrorEnvelope, Auth/2FA/AdminLogin/Sessions/Invites/NIN-DB-tokens, Files/Storage, Audit/Settings-Versions, Unified Notifications Catalog & Deliveries, Job Runner & `scheduled_jobs`. |
| **Stage 2** | Properties, Listings, Search | Pending | — | — |
| **Stage 3** | Viewings, Applications, Tenancies, Leases, PDFs | Pending | — | — |
| **Stage 4** | Billing, Paystack, Receipts, Refunds, Finance | Pending | — | — |
| **Stage 5** | Maintenance, Chat, Support, Managers, Reviews, Scores, Notification Triggers | Pending | — | — |
| **Stage 6** | Admin Complete Suite | Pending | — | — |
| **Stage 7** | Hardening, Performance, Integration, Ops & Apply to `lodale_dev` | Pending | — | — |

---

## Canonical Endpoint Status Snapshot (268 Operations in `openapi.yaml`)

| Status | Count |
|---|---:|
| **Done** (Exists and matches spec) | 35 |
| **Differs** (Exists with legacy path/envelope/units) | 94 |
| **Missing** (To build in Stages 1–6) | 139 |
| **Total** | **268** |

---

## Key Decisions & Open Items
- See `docs/backend/decisions.md` (Decisions #1–#10) and `docs/backend/spec-questions.md` (18 conflicts resolved).
- See `docs/backend/needs-from-owner.md` for production secrets, Paystack business approvals, real NIMC/Dojah credentials, S3 bucket, and Nigerian lawyer review.
- **Exact Next Step:** Commit Stage 0 on `backend/master` (tag `backend-master-stage-0-done`), then begin **Stage 1.1**: migration `018_stage1_foundations.sql` + standard middleware stack (`errorMiddleware.js` `{ error: { code, message, details } }`, `idempotencyMiddleware.js`, `requireAdmin2fa`), and Stage 1.2–1.7.
