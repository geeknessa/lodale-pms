# Data and API Health (`docs/audit/11-data-health.md`)

## 1. Database Tables & Columns Read/Written by Code

The active backend (`backend/src/`) uses Prisma (`backend/prisma/schema.prisma`) across **54 models** (PostgreSQL tables) plus **2 PostgreSQL sequences** (`invoice_number_seq`, `receipt_number_seq`) and raw SQL queries in `rentalRecord.service.ts`, `tokens.ts`, `tenancies.service.ts`, `payments.service.ts`, `listings.routes.ts`, and `notifications/notify.ts`:

- **Auth & Identity:** `users`, `tenant_profiles`, `landlord_profiles`, `refresh_tokens`, `purpose_tokens`, `signup_attempts`, `nin_lookup_logs`, `verification_cases`, `verification_case_events`, `verification_case_documents`
- **Properties & Listings:** `properties`, `units`, `files`, `property_photos`, `listings`, `listing_false_alarms`, `saved_listings`, `saved_searches`, `saved_search_matches`, `listing_views`
- **Managers:** `manager_access`, `approval_requests`, `manager_property_scopes`
- **Inbox & Tenancies:** `viewings`, `applications`, `conversations`, `messages`, `conversation_reads`, `notifications`, `tenancies`, `leases`, `renewal_offers`, `renewal_prompt_logs`
- **Payments & Finances:** `payout_accounts`, `invoices`, `reminder_logs`, `invoice_lines`, `payments`, `payment_events`, `receipts`, `idempotency_keys`
- **Repairs, Move-Out, Reviews & Admin:** `repair_requests`, `repair_events`, `repair_photos`, `move_out_records`, `move_out_deductions`, `move_out_photos`, `reviews`, `review_flags`, `reports`, `support_threads`, `support_messages`, `audit_logs`, `settings`

*(Full column-level list per model is documented in `docs/audit/02-backend.md` and `backend/prisma/schema.prisma`.)*

---

## 2. Schema vs. Code Comparison

- **Active TypeScript Rebuild (`backend/`):** **0 missing columns or tables.** All Prisma queries and raw SQL statements align with `backend/prisma/schema.prisma` and the 23 migrations in `backend/prisma/migrations/`.
- **Note on `legacy/`:** The old JavaScript code (`legacy/backend/src/db/db.js` and `schema.sql`) uses a different, superseded schema (`rent_invoices`, `rent_payments`, `property_applications`, etc.), but `legacy/` is not executed or imported by the active monorepo.
- **Orphaned Data Files:** `backend/uploads/avatar-*.jpg` (9 files) exist on disk, while active `LocalDiskStorage` writes to `backend/.data/uploads/` and no active `User` column stores avatars.

---

## 3. Mock or Hardcoded Data That Would Show in a Demo

1. **Fake Identity & SMS Providers (`IDENTITY_PROVIDER=fake`, `SMS_PROVIDER=fake` in `backend/.env.example` / `backend/.env`):**
   - `FakeIdentityProvider` (`backend/src/services/identity/fake-identity.provider.ts`) only recognizes test NINs from `FAKE_NIN_FIXTURES` (`docs/WALKTHROUGH.md`). Any real Nigerian NIN entered during a live demo will fail unless it is in the fixture list or the user uses the alternative ID fallback.
   - `FakeSmsProvider` (`backend/src/services/sms/index.ts`) and `ConsoleMailer` (`backend/src/services/mailer/console.mailer.ts`) do not send real SMS or emails; they write JSON files to `backend/.data/outbox/` (viewable at `/dev/outbox` in `DEV` mode only).
2. **Fake Payments Provider (`PAYMENTS_PROVIDER=fake`):**
   - `FakePaymentsProvider` (`backend/src/services/payments/fake-payments.provider.ts`) uses `FIXTURE_BANKS` and `FIXTURE_ACCOUNTS` for payout resolution and routes online payments to `/dev/pay/:reference` (`DevPaymentSimulatorPage`, `DEV`-only) with `[DEV SIMULATOR] Fake Paystack Checkout` copy.
3. **Placeholder Public Contact & Video (`env.ts`, `WhyVideo.tsx`, `SiteFooter.tsx`):**
   - In `NODE_ENV=development`, `backend/src/config/env.ts` falls back to `DEV_CONTACT` (`support@example.com`, `+234 000 000 0000`, `Abuja, Nigeria`).
   - `web/public/landing/why-lodale.mp4` (`WhyVideo.tsx:13`) is marked `TODO(launch)` as a placeholder video.
   - `web/src/pages/Design.tsx` (`/design`, `DEV`-only) has hardcoded `'42 Adeola Odeku Street'` sample text.
4. **Seeded Sample Accounts & Listings (`backend/scripts/seed.ts`):**
   - Seeded properties/listings and reviews (e.g., `Flat 2, Wuse 2 Flats`, `Emeka Okafor`) also appear in static landing page screenshots (`web/public/screens/*.webp`).

---

## 4. Raw Database or API Errors Reaching the User's Screen

- **Backend (`backend/src/middleware/errorHandler.ts`):**
  - Well-protected: masks all non-`AppError` exceptions (including Prisma/DB errors) and `5xx` `AppError`s in production to `{ error: { code: 'INTERNAL', message: 'An internal server error occurred' } }`.
  - `PaystackProvider` (`paystack.provider.ts`) catches fetch/HTTP/JSON errors and returns `503 PAYOUT_PROVIDER_UNAVAILABLE` without forwarding raw Paystack error bodies.
- **Frontend (`web/src/lib/errorMessage.ts` vs. direct `err.message`):**
  - `errorMessage()` maps known `ErrorCode`s (`BY_CODE`) and network `TypeError`s, **but unmapped `ErrorCode`s fall through to `err.message || fallback`**.
  - **Files bypassing `errorMessage()` and rendering raw `err.message` directly:**
    - `web/src/features/identity/IdentityPanel.tsx:25` (`err instanceof ApiError ? err.message : ...`)
    - `web/src/pages/SignUp.tsx:40` (`err instanceof ApiError ? err.message : ...`)
    - `web/src/layouts/AppShell.tsx:310` (`err instanceof Error ? err.message : ...`)
    - `web/src/pages/Account.tsx:201,252,600,629,799` (`err.message`)
    - `web/src/pages/ForgotPassword.tsx:39`, `web/src/pages/Login.tsx:85,113`, `web/src/pages/ResetPassword.tsx:71` (`err.message`)

