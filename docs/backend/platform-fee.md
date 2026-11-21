# Lodale 3% Platform Fee, Paystack Split & Landlord Disclosure Architecture

## 1. Business Rules (Owner Decisions)

1. **3% Platform Fee on Rent Collected Through Lodale:**
   - Lodale takes **3%** (`300` basis points) of every rent payment collected through Lodale.
   - The tenant pays the invoice face amount (`amount_kobo`); the platform fee is deducted from the landlord's side before payout (`landlord_net_kobo = amount_kobo - platform_fee_kobo`).
   - **Canonical Examples:**
     - Annual rent **`₦1,000,000`** (`100,000,000` kobo): Lodale fee **`₦30,000`** (`3,000,000` kobo), landlord receives **`₦970,000`** (`97,000,000` kobo).
     - Quarterly rent **`₦350,000`** (`35,000,000` kobo): Lodale fee **`₦10,500`** (`1,050,000` kobo), landlord receives **`₦339,500`** (`33,950,000` kobo).
2. **All Rent & Tenancy Fees Paid Through Lodale:**
   - All rent, service charges, and caution deposits for tenancies on Lodale must be paid through Lodale.
   - Offline or cash payment recording endpoints (`POST /api/rent/invoices/:id/offline-payment`, `POST /api/rent/receipts/:id/confirm`, `POST /api/rent/pay/:invoiceId`) are disabled for landlords, managers, and tenants and return **`410 Gone`** (`{ code: "OFFLINE_PAYMENTS_DISABLED" }`).
3. **Server-Enforced Landlord Fee Disclosure Gate:**
   - Every time a landlord signs in, before reaching the dashboard, the full-screen disclosure at `/fee-disclosure` must be reviewed and accepted.
   - Enforced server-side by `requireFeeAck` inside `requireAuth`: any landlord request (except `/api/auth/*`, `/api/fees/*`, `/api/health`, `/api/webhooks/*`, `/api/receipts/verify/*`) without an acceptance row in `landlord_fee_acknowledgements` for `(user_id, session_id, fee_version)` returns **`403 { code: "FEE_ACK_REQUIRED" }`**.
   - Managers (`X-Acting-For`) and admins are not blocked by this gate.

---

## 2. Fee Formula & Half-Up Per-Line Rounding (`backend/src/utils/fees.js`)

All money is stored and computed in integer **kobo** (`1 NGN = 100 kobo`) using `BigInt`-safe integer arithmetic (never floating-point numbers).

- **Per-line fee formula (round half-up to the nearest kobo):**
  $$
  \text{lineFeeKobo} = \left\lfloor \frac{\text{lineAmountKobo} \times \text{bps} + 5000}{10000} \right\rfloor
  $$
- **Multi-line invoice rule:**
  - Each invoice line in `invoice_lines` has `line_type IN ('rent', 'service_charge', 'deposit', 'late_fee', 'other')`.
  - Only lines whose `line_type` is included in `fee_line_types` (default `["rent"]`) carry the platform fee.
  - The total fee (`platform_fee_kobo`) is the sum of per-line rounded fees across all fee-bearing lines in the payment:
    - `total_kobo = SUM(line.amount_kobo)`
    - `fee_basis_kobo = SUM(line.amount_kobo WHERE line_type IN fee_line_types)`
    - `platform_fee_kobo = SUM(roundHalfUp(line.amount_kobo * bps / 10000) WHERE line_type IN fee_line_types)`
    - `landlord_net_kobo = total_kobo - platform_fee_kobo`
- **Database Integrity Constraint (`014_platform_fee_and_disclosure.sql`):**
  ```sql
  CHECK (
    platform_fee_kobo >= 0
    AND platform_fee_kobo <= amount_kobo
    AND landlord_net_kobo = amount_kobo - platform_fee_kobo
  )
  ```

---

## 3. Platform Settings (`platform_settings` Key `"fees"`)

The fee percentage, fee-bearing line types, and Paystack processing fee bearer are stored in `platform_settings` under `section = 'fees'`:

```json
{
  "version": 1,
  "platform_fee_bps": 300,
  "fee_line_types": ["rent"],
  "paystack_fee_bearer": "account",
  "effective_from": "2026-01-01T00:00:00.000Z",
  "disclosure_template": "Lodale deducts a {{fee_percent}}% platform fee from every rent payment collected through Lodale before payout to your bank account. Example: on a rent payment of ₦1,000,000, the Lodale fee is ₦{{example_fee_naira}} and you receive ₦{{example_net_naira}}. All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform."
}
```

### How to Change Fee Settings (Dual-Admin Approval & Versioning)
1. `"fees"` is a risky setting in `RISKY_SECTIONS` (`backend/src/routes/adminV2.js`).
2. When Admin A saves a change via `PUT /api/admin/settings/fees` (or in **Admin > Platform Settings > Fees**), it is stored in `pending_change` (`requiresSecondAdmin: true`).
3. When Admin B approves via `POST /api/admin/settings/fees/approve` (or `PUT /api/admin/settings/fees` with `approvePending: true`), the server increments `fees.version` by `+1`, updates `effective_from`, and writes an append-only audit log entry.
4. Because `fees.version` incremented, all currently signed-in landlords will receive `403 { code: "FEE_ACK_REQUIRED" }` on their next API call and be routed to `/fee-disclosure` to review and accept the new fee schedule.
5. Every initialized payment snapshots `fee_settings_version`, `platform_fee_bps`, and `paystack_fee_bearer` on `payment_transactions`, so historical payments and receipts are never altered by future fee changes.

---

## 4. Paystack Split Parameters (`subaccount`, `transaction_charge`, `bearer`)

When `POST /api/payments/initialize` calls Paystack `POST https://api.paystack.co/transaction/initialize`:

- **`amount`**: `totalKobo` (integer kobo paid by the tenant).
- **`subaccount`**: Landlord's `paystack_subaccount_code` (`ACCT_...`) from `payout_accounts` / `landlord_profiles`.
- **`transaction_charge`**: `platformFeeKobo` (flat integer in kobo retained by the main Lodale account; Paystack routes `amount - transaction_charge` to the landlord's subaccount).
- **`bearer`**: `"account"` (default from `fees.paystack_fee_bearer`, meaning the main Lodale account bears Paystack's processing fee out of `transaction_charge` so the landlord receives the exact 97% net amount) or `"subaccount"`.

### Edge Cases & Safety Flags
- **Missing subaccount or `transaction_charge >= amount_kobo`:** `split_skipped = TRUE` is recorded on `payment_transactions` (the payment is collected into the main account without passing `subaccount`, and flagged for manual payout/review).
- **Small payments where Paystack fee >= Lodale 3% fee:** Paystack Nigeria charges `1.5% + ₦100` (waived under `₦2,500`, capped at `₦2,000`). When `platform_fee_kobo <= estimatedPaystackFeeKobo`, `fee_below_processing_cost = TRUE` is set on `payment_transactions` and surfaced with a badge in **Admin > Payments & Escrow**.
- **Webhook split mismatch:** In `POST /api/webhooks/paystack`, if the amount paid or subaccount split share reported by Paystack does not match `payment_transactions`, the transaction is marked `status = 'needs_review'` and admins are notified.

---

## 5. Session-Bound Landlord Disclosure Enforcement

1. On `POST /api/auth/login` or `POST /api/auth/register`, `issueRefreshToken` creates a new refresh token family (`family_id` UUID).
2. `signAccessToken` embeds `sid: familyId` into the JWT payload (and `POST /api/auth/refresh` preserves `sid: rt.family_id` across token rotations).
3. On login, a landlord always gets a brand-new `sid`, so `feeAckRequired: true` is returned and the frontend routes to `/fee-disclosure`.
4. `POST /api/fees/disclosure/accept` (with `{ version, accepted: true }`) inserts an immutable record into `landlord_fee_acknowledgements (user_id, session_id, fee_version, fee_bps, accepted_at, ip, user_agent_hash, disclosure_text_hash)` and logs `LANDLORD_FEE_DISCLOSURE_ACCEPTED` in `audit_logs`.
5. Landlords can inspect their current fee schedule and all historical session acceptances in **Settings > Fees and payouts** (`GET /api/fees/acknowledgements`).

---

## 6. Append-Only Platform Fee Ledger & Refund Reversals

- Table `platform_fee_ledger` has an append-only PostgreSQL trigger (`trg_platform_fee_ledger_no_mutation`) that rejects any `UPDATE` or `DELETE`.
- **On payment settlement (`applyPaymentSettlement`):**
  - Inserts one row with `status = 'earned'` and `fee_kobo = platform_fee_kobo` (idempotent on `WHERE payment_id = $1 AND status = 'earned'`).
- **On refund (`reverseFeeForRefund` via `POST /api/admin/transactions/:id/refund` or `refund.processed` webhook):**
  - Computes proportional reversal: `reversedFeeKobo = roundHalfUp(earnedFeeKobo * refundAmountKobo / totalAmountKobo)`.
  - Appends a new row with `status = 'reversed'`, `fee_kobo = reversedFeeKobo`, `reversed_at = NOW()`, and `reason`.
- **Admin Revenue (`GET /api/admin/revenue`):**
  - Computes `totalNetFeeKobo = SUM(earned) - SUM(reversed)` overall, for the current month, and grouped by landlord.

---

## 7. Out of Scope
- Offline cash or direct bank-transfer recording by landlords, managers, or tenants is disabled (`410 Gone`).
- Future admin-only ledger adjustments (if an admin ever needs to record a manual reconciliation entry) will use an internal admin-only endpoint with dual-admin approval.

---

## 8. Manual Test Checklist (Paystack Test Mode)

- [ ] **Landlord Disclosure Gate:** Sign in as `demo-landlord@lodale.demo` (`Demo@1234`) -> verify redirect to `/fee-disclosure` -> verify typing `/dashboard/landlord/home` redirects back to `/fee-disclosure` -> tick checkbox and click **Accept and continue** -> verify dashboard loads and refresh stays on dashboard -> sign out and sign back in -> verify `/fee-disclosure` appears again.
- [ ] **Paystack Success Card (`4084 0841 2345 6781`, CVV `408`, future expiry):** Pay Babajide's `₦350,000` quarterly rent invoice -> verify `payment_transactions` records `amount_kobo = 35000000`, `platform_fee_kobo = 1050000` (`₦10,500`), `landlord_net_kobo = 33950000` (`₦339,500`), and `platform_fee_ledger` has one `earned` row of `1050000` kobo.
- [ ] **Receipt Views:**
  - Landlord receipt drawer shows **Rent received: `₦350,000`**, **Lodale fee (3%): `-₦10,500`**, **You receive: `₦339,500`**.
  - Tenant receipt drawer shows **`₦350,000`** and **"Paid securely through Lodale"** with no platform fee breakdown line.
- [ ] **Duplicate Webhook Replay:** Send the same `charge.success` webhook twice -> verify HTTP `200` with `duplicate: true` and only 1 receipt and 1 ledger row.
- [ ] **Refund Reversal:** Trigger refund in **Admin > Payments & Escrow** -> verify a `reversed` row of `1050000` kobo is appended to `platform_fee_ledger` and net platform income decreases by `₦10,500`.
