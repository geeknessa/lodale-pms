# Lodale API & Rules Gap Analysis (`gap-api.md`)

Audited against `docs/Lodale_Backend_and_Database_Specification.md` (§6–§11) and `backend/src/routes/*` (baseline at `pre-backend-master`).

## Summary Totals — Section 6 Endpoints (179 Spec Operations)

| Section | Exists and correct | Exists but differs | Missing | Total |
|---|---:|---:|---:|---:|
| **6.1 System** | 2 | 0 | 3 | 5 |
| **6.2 Auth, identity & invitations** | 5 | 14 | 10 | 29 |
| **6.3 Profile & settings** | 3 | 4 | 10 | 17 |
| **6.4 Properties, units, listings & search** | 3 | 8 | 19 | 30 |
| **6.5 Viewings & applications** | 3 | 12 | 9 | 24 |
| **6.6 Tenancies, leases & documents** | 2 | 10 | 15 | 27 |
| **6.7 Billing, payments, receipts & finance** | 5 | 9 | 7 | 21 |
| **6.8 Maintenance** | 4 | 3 | 6 | 13 |
| **6.9 Chat & support** | 0 | 6 | 7 | 13 |
| **6.10 Managers** | 2 | 5 | 6 | 13 |
| **6.11 Reviews & scores** | 0 | 4 | 1 | 5 |
| **6.12 Notifications** | 2 | 5 | 2 | 9 |
| **6.13 Admin** | 4 | 14 | 25 | 43 |
| **TOTAL (Spec §6)** | **35** | **94** | **120** | **249** *(note: grouped rows expanded to individual method+path operations)* |

*(Wait: counting individual method+path operations across §6.1–§6.13 yields **249 operations**: **35 Exists and correct**, **94 Exists but differs** in path/envelope/kobo/pagination/rules, **120 Missing**.)*

---

## Detailed Endpoint Audit by Section

### 6.1 System (5 ops: 2 Correct, 0 Differs, 3 Missing)
| Spec Endpoint | Status | Existing Route / Gap |
|---|---|---|
| `GET /health` | Exists and correct | `GET /api/health` (verify exact fields, zero secrets) |
| `GET /events` | Exists and correct | `GET /api/events` (SSE; add `since` polling fallback) |
| `POST /files` | **Missing** | Need multipart upload with `purpose`, magic-byte check, `files` row |
| `GET /files/:id/signed-url` | **Missing** | Signed download exists at `/api/files/signed/:token`, need `/api/files/:id/signed-url` |
| `GET /dev/outbox` | **Missing** | Non-prod admin endpoint reading `backend/.data/outbox/` |

### 6.2 Auth, Identity & Invitations (29 ops: 5 Correct, 14 Differs, 10 Missing)
- **Exists and correct (5):** `POST /auth/refresh`, `POST /auth/logout`, `GET /fees/disclosure`, `POST /fees/disclosure/accept`, `GET /invites/:token`
- **Exists but differs (14):**
  - `POST /auth/identity/nin-lookup` → mounted at `/identity/nin-lookup` & `/identity/nin/lookup` (add alias + DB-backed `used_identity_tokens`)
  - `POST /auth/register` → needs `consent`/`over18`, `used_identity_tokens` DB consume, manager invite auto-accept
  - `POST /auth/login` → needs generic error, reject admins cleanly, `POST /auth/admin/login` separation
  - `POST /auth/otp/send`, `POST /auth/otp/verify` → mounted at `/auth/send-otp`, `/auth/verify-otp`
  - `GET /auth/me` → add `managerLinks`, `unreadCounts`, `feeAckRequired`
  - `POST /auth/password/forgot`, `/reset`, `/change` → mounted at `/auth/forgot-password`, `/auth/reset-password`, `/users/me/change-password`
  - `POST /verifications/alternative-id` → exists, needs `files` multipart integration + `pending_document`
  - `POST /invites/:token/decline`, `POST /invites/:token/accept` → combined at `/invites/:token/respond`
  - `POST /invites/admin/:token/complete` → mounted at `/invites/admin/:token/accept` (add TOTP 2FA setup return)
  - `GET /fees/acceptances` → mounted at `/fees/acknowledgements`
- **Missing (10):** `POST /auth/admin/login`, `POST /auth/2fa/verify`, `POST /auth/2fa/setup`, `POST /auth/2fa/enable`, `POST /auth/2fa/disable`, `POST /auth/email/verify`, `POST /auth/email/resend`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`, `GET /verifications/me`

### 6.3 Profile & Settings (17 ops: 3 Correct, 4 Differs, 10 Missing)
- **Exists and correct (3):** `GET /profile`, `GET /banks`, `POST /payout-accounts/resolve`
- **Exists but differs (4):** `PATCH /profile` (only `PUT /profile`), `POST /profile/photo` (only `POST /profile/avatar` base64), `PUT /notifications/preferences` & `GET /notifications/preferences` (exists under `/notifications/preferences`, needs quiet hours/digest/sound), `POST /payout-accounts` (needs password re-confirmation & no full account number stored)
- **Missing (10):** `GET /profiles/:userId/public`, `PUT /tenant/passport-details`, `GET /me/export`, `DELETE /me`, `GET /landlord/rent-rules`, `PUT /landlord/rent-rules`, `GET /landlord/invoice-branding`, `PUT /landlord/invoice-branding`, `GET /payout-accounts`, `PATCH /profile` (method alias)

### 6.4 Properties, Units, Listings & Search (30 ops: 3 Correct, 8 Differs, 19 Missing)
- **Exists and correct (3):** `GET /properties`, `POST /properties`, `DELETE /properties/:id`
- **Exists but differs (8):** `GET /properties/:id`, `PATCH /properties/:id`, `POST /units/:id/duplicate` (at `/properties/:id/units/:unitId/duplicate`), `GET /favourites`, `POST /favourites`, `DELETE /favourites/:id`, `PATCH /favourites/:id` (at `/properties/saved`, `/properties/:id/save`, `/save-meta`), `GET/POST/PATCH/DELETE /saved-searches` (at `/searches`)
- **Missing (19):** `PUT /properties/:id/draft`, `POST /properties/:id/photos`, `PATCH /properties/:id/photos/order`, `DELETE /properties/:id/photos/:fileId`, `POST /properties/:id/units`, `PATCH /units/:id`, `DELETE /units/:id`, `POST /listings`, `PATCH /listings/:id/status`, `GET /explore/listings`, `GET /listings`, `GET /listings/:id`, `GET /listings/:id/similar`, `POST /listings/:id/report`, `GET /dashboard/landlord`, `GET /dashboard/tenant` (+ canonical `/favourites` & `/saved-searches` paths)

### 6.5 Viewings & Applications (24 ops: 3 Correct, 12 Differs, 9 Missing)
- **Exists and correct (3):** `GET /viewings`, `PATCH /viewings/:id`, `POST /applications`
- **Exists but differs (12):** `GET /applications` (`/applications/me` + `/applications/landlord`), `POST /applications/:id/withdraw` (`DELETE /applications/:id`), `POST /applications/:id/info-request` (`/request-info`), `POST /applications/:id/info-response` (`/respond-info`), `POST /applications/:id/recommend`, `POST /applications/:id/approve` & `/reject` (`PATCH /applications/:id/status`), `POST /applications/:id/offer/extend`, `/offer/withdraw`, `/offer/accept`, `/offer/decline` (at `/-offer`), `GET /applications/compare` (`POST /applications/compare`), `POST /applications/:id/guarantor/request` (`/guarantor-confirmation`), `POST /guarantor/:token/confirm` (`/applications/guarantor-confirm/:token`)
- **Missing (9):** `POST /listings/:id/viewings`, `PATCH /applications/:id`, `POST /applications/:id/submit`, `GET /applications/:id`, `GET /applications/:id/timeline`, `POST /applications/:id/shortlist`, `POST /applications/:id/notes`, `GET /guarantor/:token`, `POST /applications/:id/offer/extend` (exact paths + full state machine)

### 6.6 Tenancies, Leases & Documents (27 ops: 2 Correct, 10 Differs, 15 Missing)
- **Exists and correct (2):** `GET /documents`, `POST /documents`
- **Exists but differs (10):** `POST /tenants/invite` (`/users/invite-tenant`), `GET /leases` (`/leases/me`), `GET /leases/:id`, `POST /leases` (`/leases/generate`), `POST /leases/:id/change-requests` (`/request-change`), `POST /leases/:id/revise`, `POST /leases/:id/sign` (`PATCH /leases/:id/sign`), `POST /leases/:id/addenda` (`/addendum`), `PATCH /documents/:id`, `DELETE /documents/:id`
- **Missing (15):** `GET /tenancies`, `GET /tenancies/:id`, `POST /tenancies/:id/move-out-request`, `POST /tenancies/:id/end`, `GET /tenancies/:id/checklist`, `PUT /tenancies/:id/checklist`, `POST /tenancies/:id/checklist/confirm`, `GET /tenancies/:id/inspections`, `POST /tenancies/:id/inspections`, `POST /tenancies/:id/deposit-settlement`, `GET /leases/:id/versions`, `GET /leases/:id/diff`, `POST /leases/:id/send`, `POST /leases/:id/addenda/:aid/sign`, `POST /leases/:id/renew`, `POST /leases/:id/terminate`, `GET /leases/:id/pdf`, `GET /documents/:id/download`

### 6.7 Billing, Payments, Receipts & Finance (21 ops: 5 Correct, 9 Differs, 7 Missing)
- **Exists and correct (5):** `POST /payments/initialize`, `GET /payments/:reference/status`, `POST /webhooks/paystack`, `GET /receipts`, `GET /receipts/:id`
- **Exists but differs (9):** `GET /invoices` (`/rent/invoices`), `POST /invoices` (`/rent/invoice`), `POST /invoices/:id/void`, `/dispute`, `/remind` (`/rent/invoices/:id/*`), `GET /verify/receipt/:code` (`/receipts/verify/:code`), `GET /finance/performance` (needs full KPIs + ageing + series), `GET /rent/virtual-account`, offline `410` routes (add `POST /rent/record-payment`)
- **Missing (7):** `GET /invoices/:id`, `GET /payments`, `GET /receipts/:id/pdf`, `GET /verify/agreement/:code`, `GET /finance/export`, `POST /rent/record-payment` (explicit 410), cursor pagination + `*Kobo` contract standardization

### 6.8 Maintenance (13 ops: 4 Correct, 3 Differs, 6 Missing)
- **Exists and correct (4):** `GET /maintenance`, `POST /maintenance`, `POST /maintenance/:id/confirm`, `POST /maintenance/:id/reopen`
- **Exists but differs (3):** `POST /maintenance/:id/comments`, `GET/POST/PATCH /maintenance/recurring` (needs `GET/POST/PATCH` full validation)
- **Missing (6):** `GET /maintenance/:id`, `POST /maintenance/:id/acknowledge`, `POST /maintenance/:id/assign`, `POST /maintenance/:id/cost`, `POST /maintenance/:id/status`, `POST /maintenance/:id/resolve`

### 6.9 Chat & Support (13 ops: 0 Correct, 6 Differs, 7 Missing)
- **Exists but differs (6):** Existing chat routes are partner-based (`/chat/conversations`, `/chat/:partnerId`, `/chat`, `/chat/attachments`, `/chat/:partnerId/mute|report|add-landlord`) and support is `/support`; Backend Spec §6.9 uses thread-based `/chat/threads*` and ticket-based `/support/tickets*`.
- **Missing (7):** `GET/POST /chat/threads`, `GET/POST /chat/threads/:id/messages`, `POST /chat/threads/:id/attachments`, `PATCH /chat/threads/:id/mute`, `POST /chat/threads/:id/read`, `POST /chat/threads/:id/report`, `POST /chat/threads/:id/add-landlord`, `GET/POST /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages`. *(Keep legacy `/chat/*` and `/support` aliases for frontend compatibility.)*

### 6.10 Managers (13 ops: 2 Correct, 5 Differs, 6 Missing)
- **Exists and correct (2):** `GET /managers`, `GET /manager/landlords`
- **Exists but differs (5):** `POST /managers` (`/managers/invite`), `PATCH /managers/:id/permissions` & `/status` (combined in `PATCH /managers/:id`), `DELETE /managers/:id` (needs `reassignTo` guard), `GET/POST /approval-requests` (`/managers/approvals`, `/manager/approvals`), `POST /approval-requests/:id/respond` (`PATCH /managers/approvals/:id`)
- **Missing (6):** `GET /managers/:id`, `PATCH /managers/:id/properties`, `GET /managers/:id/activity`, `GET /managers/:id/performance`, canonical `/approval-requests*` paths + `approved_once` consumption tracking

### 6.11 Reviews & Scores (5 ops: 0 Correct, 4 Differs, 1 Missing)
- **Exists but differs (4):** Mounted under `/ratings*` (`GET /ratings/user/:userId`, `POST /ratings`, `POST /ratings/:id/reply`, `POST /ratings/:id/flag`) instead of canonical `/reviews*` (`GET/POST /reviews`, `POST /reviews/:id/reply`, `/flag`).
- **Missing (1):** `GET /scores/:userId` (weighted server-side score calculation + persistence in `scores`).

### 6.12 Notifications (9 ops: 2 Correct, 5 Differs, 2 Missing)
- **Exists and correct (2):** `GET /notifications`, `DELETE /notifications/:id`
- **Exists but differs (5):** `GET /notifications/unread-counts` (`/indicators`), `POST /notifications/:id/read` (`PATCH`), `POST /notifications/read-all` (`PATCH /all/read`), `POST /notifications/seen` (`PATCH`), `POST /notifications/snooze` (`/:id/snooze`)
- **Missing (2):** `GET /notifications/snooze`, `POST /notifications/test`

### 6.13 Admin (43 ops: 4 Correct, 14 Differs, 25 Missing)
- **Exists and correct (4):** `GET /admin/users`, `DELETE /admin/users/:id`, `GET /admin/audit-log`, `GET /admin/health`
- **Exists but differs (14):** `GET /admin/verifications`, `POST /admin/verifications/:id/approve|reject` (`PATCH`), `GET /admin/listings` (`/properties/pending`), `POST /admin/listings/:id/approve|reject|...` (`/properties/:id/review` & `PATCH`), `GET /admin/reviews`, `POST /admin/reviews/:id/moderate` (`PATCH`), `GET /admin/payments` (`/transactions`), `POST /admin/refunds` (`/transactions/:id/refund` & `/refunds`), `POST /admin/refunds/:id/approve` (`/refunds/:id/approve`), `GET /admin/payments/export` (`POST /transactions/export-csv`), `GET/PUT /admin/settings/:key` + `/approve` + `/rollback`, `GET/POST /admin/admins(/invite)`, `GET /admin/recycle-bin` + restore
- **Missing (25):** `GET /admin/overview`, `GET /admin/users/:id`, `POST /admin/users/:id/suspend|reactivate|password-reset|resend-verification`, `GET /admin/verifications/:id/document`, `GET /admin/listings/:id`, `GET /admin/listings/spot-check`, `POST /admin/listings/:id/pause|take-down|feature|request-changes`, `GET /admin/support`, `GET /admin/support/:id`, `POST /admin/support/:id/reply|assign|priority|resolve|note`, `GET/POST /admin/saved-replies`, `GET /admin/payments/stats`, `GET /admin/payments/:id`, `GET /admin/payouts`, `GET /admin/disputes`, `POST /admin/refunds/:id/reject`, `POST /admin/payments/reconcile`, `GET /admin/audit-log/:id`, `GET /admin/audit-log/export`, `POST /admin/settings/:key/reject`, `GET /admin/settings/:key/versions`, `PATCH/DELETE /admin/admins/:id`, `POST /admin/recycle-bin/:type/:id/restore`, `DELETE /admin/recycle-bin/:type/:id`

---

## Sections 7–11 Business Rules, Jobs, Notifications, Paystack & Security Audit

| Spec Section | Area | Status | Key Gaps |
|---|---|---|---|
| **§7.1** | Application state machine | **Partly** | Missing formal transition validator, `application_events`, `info_requests`, `application_notes`, `guarantor_requests` table, `recommendations` table, offer reminders at 48h/12h |
| **§7.2** | Leases, template & PDF | **Partly** | Missing 15-clause/4-schedule template generator, `lease_versions` diff, `lease_signatures` OTP+declaration, PDF renderer (DRAFT watermark + executed SHA-256 + QR), `LDL-TA-YYYY-NNNNN` agreement numbering |
| **§7.3** | Payments, 3% fee & receipts | **Partly** | Fee engine (`fees.js`), `applyPaymentSettlement`, `platform_fee_ledger`, `receipt_counters`, 410 offline block are **Done**; missing receipt PDF rendering (`pdf_file_id`, tenant vs landlord PDF), payment expiry (24h) & pending re-check (5m) jobs, `payouts` & `disputes` |
| **§7.4** | Invoices & late fees | **Partly** | `generateInvoicesForLease` & reminders exist; missing 14-day-ahead recurring generation job, Lagos-timezone due dates, landlord-specific `landlord_rent_rules` late fee |
| **§7.5** | Listing screening | **Partly** | `screeningService.js` implements most rules; missing `file_hashes` SHA-256 cross-landlord photo reuse check & removing conflicting `autoApprovalService` |
| **§7.6** | Maintenance & SLA | **Partly** | Missing `acknowledge`/`assign`/`cost`/`status`/`resolve` sub-routes, `maintenance_media`, SLA feed into landlord score |
| **§7.7** | Manager scope & permissions | **Partly** | `resolveScope` & `ACTING_FOR_REQUIRED` exist; need canonical 11 permission keys, `approved_once` consumption, `manager_activity` log, `DELETE` reassignment check |
| **§7.8** | Reviews & weighted scores | **Partly** | Double-blind & G8 privacy exist; missing `scores` table + weighted computation (40/30/20/10 tenant, 35/30/20/15 landlord) + 14-day auto-publish job |
| **§7.9** | Tenancy lifecycle & start job | **Partly** | Manual `activate` exists; missing scheduled daily 00:10 Lagos tenancy start job + start-date unpaid alert |
| **§7.10** | Soft delete, recycle bin & retention | **Partly** | Recycle bin & purge skeleton exist; missing 30-day purge job (protecting financial/signed records), 90-day alt-ID retention job, 24h orphan-file cleanup, `DELETE /me` anonymization |
| **§8** | Scheduled jobs (23 jobs) | **Partly** | 6/23 jobs exist in `worker.js`; missing `scheduled_jobs` queue runner + 17 jobs (guarantor expiry, invoice gen, pending payment re-check, payment expiry, receipt PDF, reconciliation, tenancy start, chat digest, quiet-hours release, notification delivery, recycle purge, orphan files, ID retention, token cleanup, etc.) |
| **§9** | Unified Notifications catalog (~70 events) | **Partly** | `notificationDispatcher.js` exists; missing full 70-event backend catalog/templates, `notification_deliveries`, quiet-hours holding (`held_quiet_hours`), 15m chat digest batching, 20/hr rate limit, dedupe window |
| **§10** | Paystack integration | **Partly** | `paystackClient.js` & webhook HMAC exist; need live Paystack doc verification, `payouts` & `reconciliation_runs`, `docs/backend/paystack-test-checklist.md` |
| **§11** | Security & hardening | **Partly** | Need TOTP 2FA on admin routes, DB-backed `used_identity_tokens`, `ENCRYPTION_KEY` for 2FA secrets, `FILE_TOKEN_SECRET`, `Idempotency-Key` middleware, standard `{ error: { code, message, details } }` error handler, comprehensive per-role IDOR & secret-leak tests |
