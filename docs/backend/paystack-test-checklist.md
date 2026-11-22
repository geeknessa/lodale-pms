# Paystack Test Mode & Webhook Checklist

This guide explains how to test Lodale rent payments, subaccount splits (3% Lodale platform fee), webhooks, and reconciliation using Paystack Test Mode.

## 1. Environment Variables (`backend/.env`)

- `PAYMENTS_PROVIDER=paystack`
- `PAYSTACK_SECRET_KEY=sk_test_...` (never commit, never expose to frontend)
- `PAYSTACK_PUBLIC_KEY=pk_test_...` (safe for `lodale-web` via `VITE_PAYSTACK_PUBLIC_KEY`)
- `PAYSTACK_WEBHOOK_SECRET=sk_test_...` (defaults to `PAYSTACK_SECRET_KEY` when unset)
- `PAYSTACK_CALLBACK_URL=http://localhost:5173/payments/callback`
- `PAYSTACK_DVA_ENABLED=false` (set to `true` only after Paystack approves Dedicated Virtual Accounts)

## 2. Paystack API Endpoints Used by Lodale (Server-Side Only)

| Feature | Method & Endpoint | Parameters Used |
|---|---|---|
| Initialize Transaction | `POST https://api.paystack.co/transaction/initialize` | `email`, `amount` (integer kobo), `currency: "NGN"`, `reference`, `callback_url`, `metadata`, `channels`, `subaccount`, `transaction_charge` (Lodale 3% fee in kobo), `bearer` (`"account"` or `"subaccount"`) |
| Verify Transaction | `GET https://api.paystack.co/transaction/verify/:reference` | Verified by `GET /api/payments/:reference/status`, the 5-minute pending-payments job, and daily reconciliation |
| Subaccounts | `POST https://api.paystack.co/subaccount` | Created when landlord saves a payout account (`POST /api/payout-accounts`) |
| List Banks | `GET https://api.paystack.co/bank?country=nigeria` | Cached 24 hours (`GET /api/banks`) |
| Resolve Account Number | `GET https://api.paystack.co/bank/resolve?account_number=...&bank_code=...` | `POST /api/payout-accounts/resolve` |
| Refunds | `POST https://api.paystack.co/refund` | `transaction`, `amount` (after 2nd-admin approval) |
| Webhooks | `POST /api/webhooks/paystack` | Raw body verified with constant-time HMAC SHA-512 against `x-paystack-signature` |

## 3. Paystack Test Cards & Bank Transfer

In Paystack Test Mode, use the official test cards documented at https://paystack.com/docs/payments/test-payments/ (e.g., success card `4084084084084081`, any future expiry, any 3-digit CVV; bank transfer test option completes immediately in the Paystack test modal).

## 4. Testing Webhooks Locally

### Option A — Built-in Signed Webhook Script (No Tunnel Required)
1. Start the API (`npm --prefix backend run dev` or `npm --prefix backend run dev:it`).
2. Initialize a payment through `/api/payments/initialize` to get a `reference` and `amountKobo`.
3. Send a locally HMAC-SHA512-signed `charge.success` event:
   ```bash
   npm --prefix backend run paystack:test-webhook -- <REFERENCE> <AMOUNT_KOBO>
   ```
4. Verify `GET /api/payments/<REFERENCE>/status` returns `status: "success"` and a gapless receipt (`RCP-YYYY-NNNN`).

### Option B — Live Paystack Test Dashboard via Tunnel (ngrok / cloudflared)
1. Expose your local backend: `ngrok http 5000`
2. Open **Paystack Dashboard → Settings → API Keys & Webhooks** (Test Mode).
3. Set **Test Webhook URL** to `https://<your-ngrok-domain>/api/webhooks/paystack`.
4. Set **Test Callback URL** to `http://localhost:5173/payments/callback`.
5. Complete a checkout in the browser and observe the `webhook_events` table and `receipts` table update automatically.

## 5. Fallback Without Webhooks

If a webhook never reaches your server (e.g., local development without a tunnel):
- Returning to `/payments/callback?reference=...` calls `GET /api/payments/:reference/status`, which calls Paystack **Verify Transaction** and invokes the exact same idempotent `applyPaymentSettlement()` function.
- The background worker (`npm --prefix backend run worker`) also runs `runPendingPaymentsRecheck` every 5 minutes to settle any unconfirmed `pending` payments.

## 6. Go-Live Approvals Needed from Paystack

- Switch to Live API keys (`sk_live_...`, `pk_live_...`) and register the production HTTPS webhook URL.
- Confirm subaccount split settlement is enabled on your live Paystack business account.
- Request Dedicated Virtual Account (DVA) approval before setting `PAYSTACK_DVA_ENABLED=true`.
- Review Paystack processing fee caps against the 3% platform fee (`feeBelowProcessingCost` flag in Admin → Payments).
