# Paystack Integration Guide (Backend Handover)

> **Reference:** Paystack API v2 (`https://api.paystack.co`), `@paystack/inline-js` v2.  
> **Critical Rule:** All amounts sent to/from Paystack are in **kobo** (`NGN * 100`, integer). Never trust payment status from the browser — only Paystack `GET /transaction/verify/:reference` or a signature-verified webhook may mark an invoice `paid`.

---

## 1. Environment Variables (Backend Only)
- `PAYSTACK_SECRET_KEY` (`sk_test_...` / `sk_live_...`) — **NEVER** expose to `lodale-web`.
- `PAYSTACK_PUBLIC_KEY` (`pk_test_...` / `pk_live_...`)
- `PAYSTACK_CALLBACK_URL` (`https://app.lodale.ng/payments/callback`)
- Platform fee settings live in `platform_settings` (`section = 'fees'`, default `platform_fee_bps: 300` = 3%, `fee_line_types: ["rent"]`, `paystack_fee_bearer: "account"`).

---

## 2. Backend Endpoints to Implement

### `POST /api/payments/initialize` (Tenant)
1. Validate `invoiceIds[]` belong to `req.user.id` and are unpaid/overdue (partial payments are blocked so each payment settles whole invoices cleanly).
2. Load `invoice_lines` from PostgreSQL and active `fees` settings from `platform_settings`.
3. Compute `calculateFee({ lines, bps: feeSettings.platform_fee_bps, lineTypes: feeSettings.fee_line_types })` using half-up per-line kobo rounding (`feeKobo`, `netKobo`, `basisKobo`).
4. Snapshot `platform_fee_bps`, `fee_basis_kobo`, `platform_fee_kobo`, `landlord_net_kobo`, `fee_settings_version`, `paystack_fee_bearer`, `fee_below_processing_cost`, and `split_skipped` on `payment_transactions` with `status = 'pending'`.
5. Look up landlord's `paystack_subaccount_code` from `payout_accounts` / `landlord_profiles` (if present and `platformFeeKobo < totalKobo`, pass `subaccount`, `transaction_charge: platformFeeKobo`, and `bearer: feeSettings.paystack_fee_bearer`).
6. Call Paystack `POST https://api.paystack.co/transaction/initialize`:
   ```json
   {
     "email": "tenant@email.com",
     "amount": 35000000,
     "currency": "NGN",
     "reference": "LDL-PSK-...",
     "callback_url": "https://app.lodale.ng/payments/callback",
     "channels": ["card", "bank_transfer", "ussd"],
     "subaccount": "ACCT_xxxxxxxx",
     "transaction_charge": 1050000,
     "bearer": "account",
     "metadata": { "invoiceIds": ["..."], "tenantId": "..." }
   }
   ```
7. Return `{ reference, authorizationUrl, accessCode, amountKobo, platformFeeBps, platformFeeKobo, landlordNetKobo }`.

### `GET /api/payments/:reference/status` (Authenticated)
1. Look up `payment_transactions` by `reference` (verify `tenant_id === req.user.id` or landlord/admin).
2. If already `success`, return `{ status: "success", receiptId }`.
3. Otherwise call Paystack `GET https://api.paystack.co/transaction/verify/:reference`:
   - If `data.status === "success"` AND `data.amount >= txn.amount_kobo` AND `data.currency === "NGN"`: run idempotent settlement helper (mark `payment_transactions.status = 'success'`, mark `rent_invoices` `paid`, generate sequential `receipts` row) inside a DB transaction.
   - If `data.status === "failed"` or `"abandoned"`: update `status = 'failed'`, store `gateway_response` as `failure_reason`.
   - Else return `{ status: "pending", receiptId: null, message: "We are confirming your payment." }`.

### `POST /api/webhooks/paystack` (Public — HMAC-SHA512 Verified)
1. **Use raw body buffer** (`express.raw({ type: 'application/json' })`) BEFORE JSON parsing for signature check:
   ```js
   const hash = crypto
     .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
     .update(req.rawBody)
     .digest('hex');
   if (hash !== req.headers['x-paystack-signature']) return res.sendStatus(401);
   ```
2. **Idempotency:** Insert `event_id` (`payload.data.id + ':' + payload.event`) into `webhook_events (event_id UNIQUE)`. If conflict (`23505`), return `200 OK` immediately.
3. On `charge.success`: run the same idempotent settlement transaction (`SELECT ... FOR UPDATE` on `payment_transactions`).
4. On `refund.processed` / `charge.dispute.create`: update transaction `refundStatus` / `disputed` and notify admins.

### `GET /api/banks` & `POST /api/payout-accounts/resolve` & `POST /api/payout-accounts`
- `GET /api/banks`: Proxy & cache `GET https://api.paystack.co/bank?country=nigeria` (24h TTL).
- `POST /api/payout-accounts/resolve`: Proxy `GET https://api.paystack.co/bank/resolve?account_number=...&bank_code=...` -> `{ accountNumber, bankCode, accountName }`.
- `POST /api/payout-accounts`: Re-verify landlord `password` against `users.password_hash`, call Paystack `POST /subaccount` (`business_name`, `settlement_bank: bankCode`, `account_number`, `percentage_charge`), save `paystack_subaccount_code` to `payout_accounts` & write `audit_logs`.

### Dedicated Virtual Accounts (`GET /api/rent/virtual-account`)
- **Business Account Requirement:** Paystack Dedicated Virtual Accounts (DVA) require **live Nigerian business verification & DVA activation** on the Paystack dashboard (Wema Bank / Titan Trust). When enabled:
  1. Create/fetch Paystack Customer (`POST /customer`).
  2. Assign DVA (`POST /dedicated_account` with `customer` and `preferred_bank: "wema-bank"`).
  3. Match incoming `charge.success` webhooks (`channel === "dedicated_nuban"`) by `customer.email` or `metadata` to the tenant's oldest unpaid invoice.

### `POST /api/refunds` (Admin Dual-Approval)
- Calls `POST https://api.paystack.co/refund` (`{ transaction: reference, amount: amountKobo }`), logs to `audit_logs`, and updates `payment_transactions.status = 'refunded'`.

---

## 3. Reconciliation & Failure Handling
- **Abandoned checkouts:** Cron job checks `payment_transactions WHERE status = 'pending' AND created_at < NOW() - INTERVAL '30 minutes'` via `GET /transaction/verify/:reference` and marks `abandoned`/`failed` if unpaid.
- **Re-checking on return:** Frontend stores pending references in `localStorage` and re-checks on next visit to `TenantReceipts`.

---

## 4. Paystack Test Checklist
- [ ] **Success Test Card:** `4084 0841 2345 6781` (any future expiry, CVV `408`) -> redirects to `/payments/callback`, settles invoice, issues `RCP-YYYY-XXXX`.
- [ ] **3DS / OTP Test Card:** Complete OTP `123456` -> verify `charge.success` webhook + callback idempotency (no duplicate receipt).
- [ ] **Declined Card:** Verify `failed` state shows plain reason + `Try Again` button without marking invoice paid.
- [ ] **Bank Transfer (Test Mode):** Complete simulated transfer -> verify polling settles within 60s.
- [ ] **Duplicate Webhook:** Replay same `charge.success` payload twice -> verify second returns `200` and only 1 receipt exists.

