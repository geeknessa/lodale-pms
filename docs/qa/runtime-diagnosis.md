# Runtime, Mode, Payments & Deep-Link Diagnosis

Generated on: 2026-11-20 (branch `fix/reset-and-modes`, baseline `pre-reset`)

## 1. Frontend Environment (`lodale-web/`)
- **Files found:** `.env.development` only.
- **Effective values:**
  - `VITE_DATA_MODE`: `mock`
  - `VITE_API_BASE_URL`: `(unset)` (defaults in `src/lib/apiClient.js:3` to `http://localhost:5050/api`)
  - `VITE_PAYMENTS_PROVIDER`: `(unset)`
  - `VITE_IDENTITY_PROVIDER`: `(unset)`
  - `VITE_PAYSTACK_PUBLIC_KEY`: defined = `no`
  - Paystack secret key in frontend env: `no`
- **Dev server:** Not running on `localhost:5173` at diagnosis time.

## 2. Backend Environment (`backend/`)
- **File:** `backend/.env` exists (`backend/.env.example` also exists).
- **Dotenv bug:** `backend/src/server.js:42` calls `dotenv.config()` **with no explicit path** and **after** top-level ES imports (`initDb`, `pool`, routes, services). Starting Node from the repo root loads the wrong directory, and any module reading `process.env` at import time sees unset values.
- **Masked variable status in `backend/.env`:**
  - `NODE_ENV`: `development`, `PORT`: `5050`
  - `PAYMENTS_PROVIDER`: `fake` (**root cause** why Paystack was not used despite keys being configured)
  - `IDENTITY_PROVIDER`: `(unset)`
  - `DATABASE_URL`: defined = `yes` (database: `lodale`, `localhost:5432`)
  - `PAYSTACK_SECRET_KEY`: defined = `yes` (`sk_test_`, last 4: `026d`)
  - `PAYSTACK_PUBLIC_KEY`: defined = `yes` (`pk_test_`, last 4: `a84a`)
  - `JWT_SECRET`: defined = `no`
  - `JWT_REFRESH_SECRET`: defined = `no`
  - `NIN_HASH_SECRET`: defined = `no`
- **Backend health:** Not running on `http://localhost:5050/api/health` at diagnosis time.

## 3. Database (`lodale` on `localhost:5432`)
- **Connected:** `yes` (`current_database() = lodale`)
- **Migrations:** `schema_migrations` (14 rows), `_prisma_migrations` (23 rows).
- **Tables (90 total, non-zero counts):** `users` (19), `landlord_profiles` (6), `tenant_profiles` (5), `properties` (17), `units` (34), `listings` (23), `applications` (5), `leases` (11), `tenancies` (11), `invoices` (11), `invoice_lines` (20), `payments` (3), `receipts` (2), `payout_accounts` (3), `notifications` (119), `audit_logs` (137), `messages` (27), `conversations` (6), `files` (51), `property_photos` (44), `repair_requests` (6), `reviews` (7), `viewings` (2), `refresh_tokens` (50).

## 4. Mode Mixing & Silent Fallbacks
- Even when `VITE_DATA_MODE=live`, these frontend modules statically import `src/lib/demoStore` or `src/services/mock/*`:
  - `src/hooks/useNotifications.js` (`getDemoStore`, `getUnreadNotificationCountsByCategory`)
  - `src/hooks/usePermissions.js` (`services/mock/managersMock`)
  - `src/context/ActingForContext.jsx` (`services/mock/managersMock`)
  - `src/components/NotificationPreferencesPanel.jsx` (`getDemoStore`)
  - `src/layouts/DashboardLayout.jsx` (`resetDemoData`, `clock.js`)
  - `src/pages/Login.jsx` (`DEMO_ACCOUNTS`)
  - `src/pages/VerifyReceiptPage.jsx` (`receiptVerificationMock`, `getDemoStore`)
  - `src/pages/documents/LeasePrintPage.jsx` & `ReceiptPrintPage.jsx` (`getDemoStore`)
  - `src/pages/ForgotPassword.jsx`, `ResetPassword.jsx`, `InvitePage.jsx`, `SignUp.jsx` (`services/mock/*`)
- No startup `GET /api/health` gate exists in live mode to show `"Can't reach the Lodale server"` when the backend is down.

## 5. Payments ("Paystack Card (Dev)" Root Cause)
- `lodale-web/src/pages/TenantDashboard/TenantReceipts.jsx:152-158` hardcodes `const methodLabel = payMethod === "card" ? "Paystack Card (Dev)" : ...` and posts directly to `rentService.recordPayment(id, ...)` (`POST /api/rent/pay/:id`), bypassing `/api/payments/initialize` and `paystackClient.js` completely.
- On the backend, `backend/.env` has `PAYMENTS_PROVIDER=fake` even though `PAYSTACK_SECRET_KEY` (`sk_test_...026d`) is set.

## 6. Deep-Link Bug (`/dashboard/tenant/receipts?open=inv-<id>`)
- `lodale-web/src/lib/notifications/catalog.js` emits `?open=<id>` without a type prefix (`invoice:` vs `receipt:`).
- `lodale-web/src/pages/TenantDashboard/TenantReceipts.jsx` and `ReceiptsPage.jsx` do not distinguish `invoice:<id>` vs `receipt:<id>` or open the unpaid invoice drawer vs paid receipt drawer (or show `"This item is no longer available"` for unknown IDs).
