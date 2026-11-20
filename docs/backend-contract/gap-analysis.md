# Backend Gap Analysis, Build Order & Go-Live Checklist

> Compares `docs/backend-contract/endpoints.md` + `openapi.yaml` against `backend/src/*` and `database/schema.sql`.

---

## 1. Area-by-Area Gap Analysis

| Area | Exists in `backend/src` | What to Change | What to Build | Effort |
|---|---|---|---|---|
| **Database & Migrations** | `schema.sql` (19 tables), `MISMATCH_REPORT.md` | Reconcile `TEXT` vs `UUID`, sync `role` -> `primary_role`, add `_kobo` `BIGINT` columns | 17+ missing tables (`payment_transactions`, `receipts`, `manager_access`, `audit_logs`, `verification_requests`, `platform_settings`, etc.) | **L** |
| **Auth & Identity** | `register`, `login`, `me` | Fix `verifyEmailChangeSchema` stripping `newEmail`; remove `demoCode` & `defaultPassword` from responses | `forgot-password`, `reset-password`, `send-otp`, `verify-otp`, `2fa/toggle`, `POST /identity/nin-lookup` (3/day limit + `nin_hash`), refresh tokens | **M** |
| **Users & Profiles** | `getMe`, `updateMe`, `getProfile`, `updateProfile`, `avatar`, `deactivate` | Support `manager` in `/users/tenants`, `/profile` payout fields | `POST /profile/name-correction`, `PUT /tenant/passport-details`, `PUT /settings/:section` | **S** |
| **Properties, Units & Saved** | Full CRUD, `save`, `unsave`, `request-deletion/suspension` | Soft-delete in `DELETE /properties/:id`; persist `reason` in `PATCH /status`; return `units` in list; accept `lga`/`area` | `PATCH /properties/:id/save-meta`, `/searches` CRUD (max 10, 60d auto-pause) | **M** |
| **Applications & Leases** | `apply`, `me`, `landlord`, `status`, `generate`, `sign`, `update` | Set `approved_at` + `offer_expires_at (+72h)`; auto-create draft lease; support `payment_plan` & `manager` permissions | `/applications/drafts` CRUD, `guarantor-confirmation`, `leases/:id/addendum`, `leases/:id/move-out` | **M** |
| **Invoices, Paystack & Receipts** | `getMyInvoices`, `createInvoice`, `recordPayment` (offline) | Switch to `_kobo` integers; prevent browser from marking online payments paid | `POST /payments/initialize`, `GET /payments/:ref/status`, `POST /webhooks/paystack` (HMAC-SHA512), `GET /banks`, `POST /payout-accounts/resolve`, `POST /payout-accounts` (subaccount), `GET /rent/virtual-account`, `POST /refunds`, `POST /rent/invoices/:id/void` & `dispute`, `GET /receipts/verify/:code`, `GET /finance/performance` | **L** |
| **Maintenance** | `createRequest`, `getMyRequests`, `updateRequestStatus` | Accept `category`, `urgency`, `attachments`; enforce manager `cost_limit_kobo`; allow tenant confirm/reopen | `GET/POST /maintenance/:id/comments`, `GET/PATCH /maintenance/recurring` | **S** |
| **Managers & Delegation** | *None* | Add `X-Acting-For` middleware across all landlord routes | `manager_access`, `manager_approvals`, `/managers/*` CRUD, `/manager/landlords`, `/manager/approvals`, activity & performance | **L** |
| **Chat, Notifications, Reviews** | Core chat, support, notifications, inspections, ratings | Enforce completed-lease-only & 14-day double-blind on ratings; add `status/priority/assignee` to support threads | Chat attachments, mute, report, `add-landlord`, `notifications/snooze`, review reply/flag, server reminder cron | **M** |
| **Admin Console** | `users`, `properties/pending`, `review`, `recycle-bin` | Standardize lowercase `primary_role` + `nin` last-4 on `/admin/users` | `/admin/verifications`, `/admin/reviews`, `/admin/transactions`, `/admin/audit-log` (append-only), `/admin/health`, `/admin/settings` (+ rollback & 2nd-admin guard) | **L** |

---

## 2. Recommended 4-Stage Build Order

1. **Stage 1 — Database Migration & Auth**
   - Apply additive SQL migration (`schema-proposal.sql` tables + `_kobo` columns + `primary_role` sync).
   - Fix `verifyEmailChangeSchema`, build `forgot-password` / `reset-password`, refresh tokens, `POST /identity/nin-lookup` (NIMC + 3/day limit), and `verification_requests`.
2. **Stage 2 — Properties, Listings, Applications & Leases**
   - Align `createPropertySchema` (`lga`, `area`, `units`, `payment_plan`), soft-delete properties, `offer_expires_at` + auto-draft lease on approval, `saved_searches`, `application_drafts`, and auto-approval rules engine.
3. **Stage 3 — Invoices, Paystack Payments & Receipts**
   - Build `/payments/initialize`, `/payments/:reference/status`, `/webhooks/paystack` (HMAC-SHA512 + idempotency), `/banks`, `/payout-accounts/resolve`, `/payout-accounts` (subaccounts), sequential `receipt_number_seq`, `/receipts/verify/:code`, `/rent/invoices/:id/void`, and `/finance/performance`.
4. **Stage 4 — Managers, Notifications, Chat, Admin & Audit Log**
   - Implement `X-Acting-For` scoping middleware, `manager_access` & `manager_approvals`, reminder cron job, chat attachments/mute/report, `/admin/verifications`, `/admin/reviews`, `/admin/audit-log`, and `/admin/settings`.

---

## 3. Mock-Only Behaviours Requiring Real Implementations

1. `services/reminderService.js` (currently runs in browser) -> move to daily server cron.
2. `services/mock/identityMock.js` -> real NIMC/Dojah/SmileID NIN lookup API.
3. `services/mock/authRecoveryMock.js` & `inviteMock.js` -> real transactional email tokens (Resend/Postmark).
4. `services/mock/chatAttachmentMock.js` -> real S3/R2 signed upload + MIME magic-byte & virus scan.
5. `services/mock/adminStore.js` -> real PostgreSQL `audit_logs`, `platform_settings`, and dual-admin approval state.
6. `services/paymentService.js` (`mock` mode) -> switch `VITE_PAYMENTS_PROVIDER=paystack` against live Express endpoints.

---

## 4. Contract Test Plan (`npm run qa:contract`)

- Script: `lodale-web/qa/contract.spec.js`
- **Mock mode (default):** Runs against `http://localhost:5173` (`VITE_DATA_MODE=mock`), exercises Auth, Properties, Applications, Leases, Invoices, Paystack Checkout (`/dev/pay/:ref` -> `/payments/callback`), and Admin endpoints via `page.evaluate` / UI and validates every response against `openapi.yaml` shapes.
- **Live mode (`--target=live` or `CONTRACT_TARGET=live`):** Points requests directly at `CONTRACT_API_URL` (e.g. `http://localhost:5050/api`) with real `fetch` calls to verify parity between mock and Express backend.

---

## 5. Production Go-Live Checklist

- [ ] Set `VITE_DATA_MODE=live`, `VITE_PAYMENTS_PROVIDER=paystack`, `VITE_IDENTITY_PROVIDER=real`, and `VITE_PAYSTACK_PUBLIC_KEY=pk_live_...` in production build env.
- [ ] Verify `PAYSTACK_SECRET_KEY`, `DATABASE_URL`, `JWT_SECRET`, `SERVER_NIN_PEPPER` are set only in backend env.
- [ ] Configure Paystack live webhook URL (`https://api.lodale.ng/api/webhooks/paystack`) and verify HMAC-SHA512 on raw body.
- [ ] Confirm CORS `FRONTEND_ORIGIN` is locked to `https://app.lodale.ng` over HTTPS.
- [ ] Enable automated daily PostgreSQL backups + point-in-time recovery.
- [ ] Remove/disable all `demo-*@lodale.demo` seed accounts in production DB.
- [ ] Run `npm run qa:contract -- --target=live` against staging before DNS cutover.

