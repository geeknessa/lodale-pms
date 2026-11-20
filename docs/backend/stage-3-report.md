# Stage 3 Report — Invoices, Paystack Payments & Receipts

## What Changed
- **Integer Kobo Money Library (`backend/src/utils/money.js`)**: Pure `BigInt`/integer arithmetic (`toKobo`, `koboToNaira`, `calcBpsKobo`, `calcPlatformFeeKobo`, `splitRentByPlan`).
- **Invoices & Derived Selectors (`backend/src/services/billingService.js`, `backend/src/routes/rent.js`)**: Idempotent invoice generation per `(lease_id, period_key, invoice_type)`, void with reason, dispute, offline payments (`pending_tenant_confirmation` -> tenant confirm/dispute), and derived balance/next-rent-due matching `selectors.js`.
- **Gapless Receipts & Public Verify (`backend/src/services/paymentSettlementService.js`, `backend/src/routes/receipts.js`)**: Per-landlord `receipt_counters` locked `FOR UPDATE` inside the payment transaction, random unguessable `verification_code`, and rate-limited `GET /api/receipts/verify/:code` exposing zero PII.
- **Paystack Integration (`backend/src/services/paystackClient.js`, `routes/payments.js`, `routes/webhooks.js`, `routes/banks.js`)**:
  - `POST /api/payments/initialize` computes amounts from DB in kobo, applies Paystack subaccount + 1.5% platform fee split, and implements **ADDITION 2** (`split_skipped=true` in non-production without subaccount; `400 PAYOUT_ACCOUNT_REQUIRED` in production).
  - `GET /api/payments/:reference/status` implements **ADDITION 1** (verifies pending transactions with Paystack and runs the same idempotent `applyPaymentSettlement` path).
  - `POST /api/webhooks/paystack` mounted before `express.json()` with raw-body HMAC-SHA512 verification and `webhook_events` idempotency.
  - `GET /api/banks`, `POST /api/payout-accounts/resolve`, `POST /api/payout-accounts` (password re-entry + subaccount creation), `GET /api/rent/virtual-account`, maker-checker `POST /api/refunds` & `POST /api/refunds/:id/approve`, and `npm run paystack:test-webhook`.
- **Finance Performance & Trust Scores (`routes/finance.js`, `services/trustScoreService.js`)**: `GET /api/finance/performance` with collected vs expected, expenses, net income, collection rate, and ageing buckets (`0–7`, `8–30`, `>30` days).

## Verification
- `lodale` (dev DB): Migrations `000`–`011` applied, `db:verify` passed.
- `backend/tests/stage3Payments.test.js`: `2/2` tests passed (including 20 concurrent payment settlements producing 20 gapless sequential receipts).

