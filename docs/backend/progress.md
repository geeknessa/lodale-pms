# Lodale Backend Master Build Progress (`progress.md`)

- **Branch:** `backend/master` (baseline tag: `pre-backend-master` at `8257cf9`)
- **Current Stage:** Stage 3 — Viewings, Applications, Tenancies, Leases, Documents & PDFs **COMPLETE** → Ready for **Stage 4: Billing, Payments, Paystack, Receipts & Finance**
- **Target App DB:** `lodale_dev` (backed up to `C:\Users\PC USER\lodale-backups\lodale_dev_pre_backend_master.sql`, `371,241` bytes; untouched so far)
- **Test Scratch DB:** `lodale_it` (21 migrations `000`–`020`, 0 drift, `db:verify` 256/256 clean)
- **Untouched DBs:** `lodale` and `lodale_test` (strictly never touched)

---

## Stage History

| Stage | Phase | Status | Tag / Commit | Tests & Notes |
|---|---|---|---|---|
| **Stage 0** | 0.1–0.3 Safety, Audit & Contract Regen | **Done** | `0382092` (`backend-master-stage-0-done`) | 13/13 unit+contract PASS; `lodale_dev` backed up; 268 canonical ops generated. |
| **Stage 1** | 1.1–1.7 Foundations | **Done** | `cd269d7` (`backend-master-stage-1-done`) | 25/25 PASS; `018_stage1_foundations.sql`; `db:verify` 209/209 clean. |
| **Stage 2** | Properties, Listings, Search, Dashboards | **Done** | `329e9e1` (`backend-master-stage-2-done`) | 7/7 PASS; `019_stage2_properties_listings_search.sql`; `db:verify` 219/219 clean. |
| **Stage 3** | Viewings, Applications, Tenancies, Leases, PDFs | **Done** | *(committing now → `backend-master-stage-3-done`)* | **8/8 PASS** (`stage3ApplicationsLeases` 2/2, `stage2ListingsLeases` 1/1, `migrationChecksums` 2/2, `contract` 3/3); `020_stage3_applications_leases_documents.sql` idempotent twice; `db:verify` 256/256 clean. Built: pure-Node `%PDF-1.4` multi-page generator (`pdfBuilder.js`, DRAFT watermark + footers + SHA-256), 15-clause/4-schedule lease template engine (`leaseTemplate.js`, Clause 4 Lodale-only payment, `amountInWordsNaira`), application state machine (`applicationStateMachine.js`, append-only `application_events`), guarantor public flow + 5d expiry job, full canonical §6.5–§6.6 routes (`stage3Flow.js`), immutable `lease_versions` + diff, append-only `lease_signatures` (tenant-first order + manager approval request), executed PDF lock + move-in invoice + public `/verify/agreement/:code` (zero PII), addenda PDF, checklists, inspections, deposit settlements, `runTenancyStart` + `runGuarantorExpiry` + `runOfferExpiry`. |
| **Stage 4** | Billing, Paystack, Receipts, Refunds, Finance | **Next** | — | Migration `021_stage4_billing_payments_receipts.sql`, Paystack docs confirmed, receipt PDF renderer (`renderReceiptPdf` job + on-demand landlord copy), canonical `/api/invoices*`, `/api/payments`, `/api/receipts/:id/pdf`, `/api/verify/receipt/:code`, `/api/finance/export`, `/api/rent/record-payment` 410, 14-day invoice generator & reconciliation jobs, `docs/backend/paystack-test-checklist.md`, Stage 4 tests (20 parallel payments, 3% math, HMAC 401, needs_review, maker-checker refund). |
| **Stage 5** | Maintenance, Chat, Support, Managers, Reviews, Scores, Triggers | Pending | — | — |
| **Stage 6** | Admin Complete Suite | Pending | — | — |
| **Stage 7** | Hardening, Performance, Integration, Ops & Apply to `lodale_dev` | Pending | — | — |

---

## Canonical Endpoint Status Snapshot (268 Operations in `openapi.yaml`)

| Status | Count | Delta from Stage 2 |
|---|---:|---:|
| **Done** (Matches spec) | 164 | +43 (all §6.5 & §6.6 complete!) |
| **Differs** (Legacy path/envelope/units) | 48 | -15 |
| **Missing** (Stages 4–6) | 56 | -28 |
| **Total** | **268** | 0 |

---

## Exact Next Step
Begin **Stage 4**: create `021_stage4_billing_payments_receipts.sql`, build receipt PDF generator (`documents/receiptPdf.js`), canonical §6.7 billing/payment/receipt/finance routes (`routes/stage4Billing.js`), Stage 4 worker jobs (`runInvoiceGeneration`, `runPendingPaymentsRecheck`, `runPaymentExpiry`, `runReceiptPdfRendering`, `runReconciliation`), `docs/backend/paystack-test-checklist.md`, and comprehensive Stage 4 tests.
