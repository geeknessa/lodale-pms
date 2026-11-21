# Lodale Business Rules & Security Specification

> Every rule below MUST be enforced server-side. Client checks are UX-only. Each section includes a concrete acceptance test case.

---

## 1. Authentication & Sessions
- **Password hashing:** Argon2id or bcrypt (cost >= 12). Never store or log plaintext passwords.
- **Role source:** Always derive `req.user.role` from `users.primary_role` (deprecating legacy `users.role`). Reject requests where a client attempts to escalate `primary_role` during registration (`admin` registration is CLI/seed-only).
- **JWT / Session lifetime:** Access JWT expires in **15 minutes** (or 1 hour with refresh token rotation in `refresh_tokens` table, 7-day expiry, revoked on password change/logout). Include `{ sub: user.id, role: user.primary_role, iat, exp }`.
- **Password reset:** `POST /auth/forgot-password` ALWAYS returns `200` neutral message regardless of whether email exists; token is single-use, cryptographically random (32 bytes), hashed in DB, expires in **30 minutes**.
- **Invite tokens:** Single-use token with `expires_at` (7 days). Accepting links the invited user to `manager_access` or `tenant` record without exposing `defaultPassword` in JSON.
- **Test case:** `POST /auth/register` with `role: "admin"` returns `400` or coerces to `tenant`; `POST /auth/login` with suspended user returns `403`.

## 2. Role & Data Isolation Checks
- **Landlord:** Only reads/writes `properties`, `leases`, `rent_invoices`, `maintenance_requests`, `property_applications` where `landlord_id === req.user.id`.
- **Tenant:** Only reads/writes records where `tenant_id === req.user.id` (public `/properties` excluded).
- **Admin:** Cannot access landlord/tenant private chat content unless a message/thread was explicitly reported (`POST /chat/:partnerId/report`).
- **Test case:** Tenant A calling `GET /rent/invoices` never receives Tenant B's invoices; Landlord A calling `PUT /properties/:id` owned by Landlord B returns `403`.

## 3. Manager Scoping (`X-Acting-For`)
- Every manager request against landlord resources MUST include `X-Acting-For: <landlordId>`.
- Server verifies active row in `manager_access` (`manager_id = req.user.id`, `landlord_id = header`, `status = 'active'`, `deleted_at IS NULL`). Missing or invalid header returns `403`.
- **Property filter:** All queries filter `property_id = ANY(manager_access.property_ids)`.
- **Permissions:** Enforce JSON flags (`view_properties`, `edit_properties`, `publish_listings`, `review_applications`, `decide_applications`, `handle_maintenance`, `manage_invoices`, `view_financials`, `create_leases`, `sign_leases`, `manage_tenancies`). Never grant `void_receipts`, `manage_bank_details`, or `add_managers` to managers.
- **Cost limit:** `PATCH /maintenance/:id` rejects `actual_cost_kobo > manager_access.cost_limit_kobo` with `403` and prompts creating a `manager_approvals` request.
- **Exclusive manager:** If `exclusive = true`, reject inviting that manager to another landlord while active.
- **Test case:** Manager with `decide_applications: false` calling `PATCH /applications/:id/status` with `{ status: "approved" }` receives `403`; with `X-Acting-For` of an unassigned landlord receives `403`.

## 4. Invoices, Payment Plans, Late Fees & Reminders
- **Plan math (kobo integer):**
  - `annual`: `annual_rent_kobo` (1/yr)
  - `bi-annual`: `ROUND(annual_rent_kobo / 2)` (every 6 months)
  - `quarterly`: `ROUND(annual_rent_kobo / 4)` (every 3 months)
  - `monthly`: `ROUND(annual_rent_kobo / 12)` (every month)
- **Late fees:** Applied only if `lease.include_late_fee = true` and `invoice.due_date + grace_days < CURRENT_DATE`; capped by platform/landlord rent rules, never duplicated for the same billing period.
- **Reminders (Server Cron):** Daily job sends reminders at `T-7 days`, `T-1 day`, and `T+1 / T+7 / T+14 days` overdue, plus lease expiry notices at `60 days` and `30 days` before `end_date`. Deduplicated via `reminder_logs`.
- **Test case:** Creating a quarterly lease for ₦1,400,000/yr (`140,000,000` kobo) generates ₦350,000 (`35,000,000` kobo) invoices; running the reminder cron twice on the same day sends only 1 reminder per invoice.

## 5. Listing Auto-Approval Rules Engine
- Reads thresholds from `platform_settings['autoApproval'].current_value`: `maxRentNgn`, `requireVerifiedLandlord`, `requireOwnershipProof`, `bannedWords[]`.
- On `POST /properties`:
  - Checks: landlord `id_verification_status === 'verified'`, ownership document attached, `annual_rent_kobo <= maxRentNgn * 100`, no banned words in title/description, no duplicate `address_line1` across another active landlord.
  - If all pass -> `status = 'live'`, `approval_type = 'auto'`, `approved_at = NOW()`.
  - Otherwise -> `status = 'pending_review'`, `approval_type = 'manual'`, queued in `listing_approval_queue` with `risk_level` and `verification_results`.
- **Test case:** Verified landlord submitting ₦1.8M unit with ownership doc and clean text goes `live` immediately; ₦12M unit or unverified landlord enters `pending_review`.

## 6. Ratings & Reviews
- **Eligibility:** Only allowed when `leases.status IN ('ended', 'signed', 'active')` after lease completion/move-out window (completed lease only), **1 review per side per lease** (`UNIQUE(lease_id, rater_id)`).
- **Double-blind:** Reviews remain hidden (`reveal_at = NOW() + 14 days`) until **both** landlord and tenant submit for that lease, or 14 days elapse.
- **Moderation:** Admin `POST /admin/reviews/:id/moderate` can set `is_hidden = true` (`hidden`) or `kept`, **never** edit `comment` text.
- **Test case:** Second `POST /ratings` for the same `(lease_id, rater_id)` returns `409`; Tenant cannot read Landlord's review before submitting theirs until `reveal_at`.

## 7. Sequential Receipts & Public Verification
- **Sequential numbering:** Generated inside DB transaction using `receipt_number_seq`: `'RCP-' || EXTRACT(YEAR FROM NOW()) || '-' || LPAD(nextval('receipt_number_seq')::text, 4, '0')`.
- **Verification code:** Short URL-safe unique code (e.g. `LD-100001` or `crypto.randomBytes(4).toString('hex').toUpperCase()`).
- **Public endpoint:** `GET /receipts/verify/:code` returns only `{ found, receipt: { code, receiptNumber, amount, date, propertyName } }` — never tenant email, phone, or bank details.
- **Test case:** Concurrent payments never produce duplicate `receipt_number`; `GET /receipts/verify/INVALID` returns `{ found: false }`.

## 8. NIN Lookup & Alternative ID Review
- **NIN lookup (`POST /identity/nin-lookup`):**
  - Validate 11 digits + 18+ age check from provider response.
  - Rate-limit **3 lookups per day** per IP/device/user (`nin_lookup_logs`), returning `429`.
  - Store **only** verified `full_name` on `users` and `nin_hash = HMAC_SHA256(SERVER_NIN_PEPPER, nin)` for duplicate-account detection (`409` if `nin_hash` already exists for the same `primary_role`). **Never store or return raw NIN.**
- **Alternative ID:** Users without NIN upload passport/driver's licence (`verification_requests` with `type = 'alternative_id'`). Admin reviews in `AdminUsers` (`Review document` drawer); `approved` sets `id_verification_status = 'verified'` and logs to `audit_logs`.
- **Test case:** 4th NIN lookup in 24h returns `429`; DB inspection confirms no raw 11-digit `nin` column exists on `users`.

## 9. Soft Delete, Recycle Bin & Append-Only Audit Log
- **Soft delete:** `DELETE /properties/:id` and `DELETE /admin/users/:id` set `deleted_at = NOW()`. Block user deletion if user has an active lease (`409`).
- **30-day retention:** Items in Recycle Bin remain restorable for 30 days before scheduled purge job removes PII.
- **Audit log:** Every admin action (user status, ID review, listing review, refund, settings change, CSV export, audit log view) inserts a row into `audit_logs` with `before_state` & `after_state`. `UPDATE`/`DELETE` revoked at DB role level. Risky settings changes require a second admin's approval before activating.
- **Test case:** Deleting a tenant with an active lease returns `409`; `UPDATE audit_logs` fails at PostgreSQL permission level.

## 10. File Uploads, Rate Limiting, CORS, Auth Transport & Notifications
- **File uploads:** Allow MIME `image/jpeg, image/png, image/webp, application/pdf` verified by magic bytes (not extension). Max size: **2 MB** avatars, **10 MB** ownership/ID/maintenance docs. Store in private S3/R2 bucket with signed short-lived URLs (or ClamAV scan hook before marking `clean`).
- **Rate limiting:** Auth (`/login`, `/register`, `/forgot-password`): `15 req / 15 min` per IP. NIN lookup: `3 / 24h`. General `/api/*`: `300 req / 15 min` per IP/user.
- **Validation & CORS:** Zod strict schemas on all `body/params/query`. CORS allowlist restricted to `FRONTEND_ORIGIN` (`https://app.lodale.ng`, `http://localhost:5173` in dev) with `credentials: true`.
- **Cookie vs Bearer:** `lodale-web` currently sends `Authorization: Bearer <token>` from `sessionStorage`. Keep Bearer support for API clients/mobile, and optionally migrate web to `HttpOnly; Secure; SameSite=Lax` refresh cookie + short-lived access token.
- **Notifications:** Triggers (invoice issued/overdue, payment receipt, application status, lease sent/signed, maintenance update, manager approval) fan out to `notifications` (in-app) + email (Resend/Postmark) + SMS/WhatsApp (Termii) respecting user preferences.

## 12. 3% Platform Fee, Payment Exclusivity & Landlord Session Disclosure Gate
- **3% platform fee (`300` bps):** Deducted from the landlord's side on rent lines (`fee_line_types`, default `["rent"]`). The tenant pays the invoice amount; the landlord receives `net = amount - fee`. Per-line rounding is half-up to the nearest kobo (`(lineAmountKobo * bps + 5000n) / 10000n`), then summed across lines.
- **All payments through Lodale:** Offline or cash payment recording is disabled across the platform (`POST /api/rent/invoices/:id/offline-payment`, `POST /api/rent/receipts/:id/confirm`, `POST /api/rent/pay/:invoiceId` return `410 Gone` with `code: "OFFLINE_PAYMENTS_DISABLED"`).
- **Landlord disclosure gate (`requireFeeAck`):** Every landlord sign-in session (`sid` in JWT bound to `refresh_tokens.family_id`) must accept the active `fees.version` via `POST /api/fees/disclosure/accept` before calling any protected landlord endpoint (`403 { code: "FEE_ACK_REQUIRED" }`). Incrementing `fees.version` (via 2nd-admin approval on `PUT /api/admin/settings/fees`) forces re-acceptance on all active landlord sessions. Managers and admins are exempt.
- **Append-only fee ledger (`platform_fee_ledger`):** Every settled rent payment writes an `'earned'` row; refunds append a proportional `'reversed'` row. `UPDATE` and `DELETE` are blocked by a PostgreSQL trigger.
- **Test case:** `₦350,000` quarterly rent invoice produces `platform_fee_kobo = 1,050,000` (`₦10,500`) and `landlord_net_kobo = 33,950,000` (`₦339,500`); unacknowledged landlord session calling `GET /api/finance/performance` receives `403 FEE_ACK_REQUIRED`.


