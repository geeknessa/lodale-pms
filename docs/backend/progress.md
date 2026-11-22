# Lodale Backend Master Build Progress (`progress.md`)

- **Branch:** `backend/master` (baseline tag: `pre-backend-master` at `8257cf9`)
- **Current Stage:** Stage 4 — Billing, Payments, Paystack, Receipts & Finance **COMPLETE** → Ready for **Stage 5: Maintenance, Chat, Support, Managers, Reviews, Scores & Notification Triggers**
- **Target App DB:** `lodale_dev` (backed up to `C:\Users\PC USER\lodale-backups\lodale_dev_pre_backend_master.sql`, `371,241` bytes; untouched so far)
- **Test Scratch DB:** `lodale_it` (22 migrations `000`–`021`, 0 drift, `db:verify` 266/266 clean)
- **Untouched DBs:** `lodale` and `lodale_test` (strictly never touched)

---

## Stage History

| Stage | Phase | Status | Tag / Commit | Tests & Notes |
|---|---|---|---|---|
| **Stage 0** | 0.1–0.3 Safety, Audit & Contract Regen | **Done** | `0382092` (`backend-master-stage-0-done`) | 13/13 unit+contract PASS; `lodale_dev` backed up; 268 canonical ops generated. |
| **Stage 1** | 1.1–1.7 Foundations | **Done** | `cd269d7` (`backend-master-stage-1-done`) | 25/25 PASS; `018_stage1_foundations.sql`; `db:verify` 209/209 clean. |
| **Stage 2** | Properties, Listings, Search, Dashboards | **Done** | `329e9e1` (`backend-master-stage-2-done`) | 7/7 PASS; `019_stage2_properties_listings_search.sql`; `db:verify` 219/219 clean. |
| **Stage 3** | Viewings, Applications, Tenancies, Leases, PDFs | **Done** | `f05a429` (`backend-master-stage-3-done`) | 8/8 PASS; `020_stage3_applications_leases_documents.sql`; `db:verify` 256/256 clean. |
| **Stage 4** | Billing, Paystack, Receipts, Refunds, Finance | **Done** | *(committing now → `backend-master-stage-4-done`)* | **12/12 PASS** (`stage4BillingPaystack` 2/2, `platformFee` 5/5, `migrationChecksums` 2/2, `contract` 3/3); `021_stage4_billing_payments_receipts.sql` idempotent twice; `db:verify` 266/266 clean. Confirmed live Paystack API docs (`/transaction/initialize`, `/transaction/verify/:reference`, `/subaccount`, `/bank`, `/bank/resolve`, `/refund`, HMAC SHA-512 webhooks). Built: `payment_invoices`, `disputes`, `payouts`, `reconciliation_runs`, immutable `receipts` trigger + reversal receipt rows, `receiptPdf.js` (tenant copy hides fee & cached; landlord copy rendered on-demand with gross/fee/net), canonical `/api/invoices*`, `/api/payments`, `/api/receipts/:id/pdf`, `/api/verify/receipt/:code` (zero PII), `/api/finance/export` (audited CSV), `/api/rent/record-payment` 410, 20 parallel payments gapless receipts, Stage 4 worker jobs (`runInvoiceGeneration`, `runPendingPaymentsRecheck`, `runPaymentExpiry`, `runReceiptPdfRendering`, `runReconciliation`), `docs/backend/paystack-test-checklist.md`. |
| **Stage 5** | Maintenance, Chat, Support, Managers, Reviews, Scores, Triggers | **Next** | — | Migration `022_stage5_ops_chat_managers_reviews.sql`, canonical §6.8–§6.11 routes, weighted `scores` service (`40/30/20/10` tenant, `35/30/20/15` landlord, `"New · ID Verified"`), private manager-tenant chat threads, manager activity/performance & `approved_once`, Stage 5 worker jobs & tests. |
| **Stage 6** | Admin Complete Suite | Pending | — | — |
| **Stage 7** | Hardening, Performance, Integration, Ops & Apply to `lodale_dev` | Pending | — | — |

---

## Canonical Endpoint Status Snapshot (268 Operations in `openapi.yaml`)

| Status | Count | Delta from Stage 3 |
|---|---:|---:|
| **Done** (Matches spec) | 184 | +20 (all §6.7 complete!) |
| **Differs** (Legacy path/envelope/units) | 38 | -10 |
| **Missing** (Stages 5–6) | 46 | -10 |
| **Total** | **268** | 0 |

---

## Exact Next Step
Begin **Stage 5**: create `022_stage5_ops_chat_managers_reviews.sql`, build weighted `scoresService.js` + canonical §6.8–§6.11 routes (`stage5Ops.js`), add recurring-services & chat-digest jobs to `worker.js`, and verify with `stage5OpsAndTriggers.test.js` + `stage4ManagersAdmin.test.js` + `stage5LiveEndpoints.test.js` + `db:verify:it`.
