# Lodale Operations & Developer Runbook

Single-source-of-truth specification: [`docs/spec/Lodale_Operating_Specification.md`](./spec/Lodale_Operating_Specification.md).

---

## 1. Prerequisites

- **Node.js** 20+ (tested on Node 24.x) and **npm** 10+
- **PostgreSQL** 16–18 (`psql`, `pg_dump` on PATH or in PostgreSQL `bin/`)
- **Playwright Chromium** (`npx --prefix lodale-web playwright install chromium`) for E2E & QA suites

---

## 2. Installation

```bash
# Install backend dependencies
npm --prefix backend install

# Install frontend dependencies
npm --prefix lodale-web install

# Install Playwright browser binary (first time only)
npx --prefix lodale-web playwright install chromium
```

---

## 3. Environment Variables (Names Only — Never Commit Secrets)

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and supply real values:

| Variable | Purpose / Notes |
|---|---|
| `DATABASE_URL` | PostgreSQL connection URI (`postgresql://<user>:<pass>@<host>:<port>/<db>`). |
| `DB_USER`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, `DB_PORT` | Individual PostgreSQL settings (used when `DATABASE_URL` is omitted). |
| `PORT` | Express HTTP port (default `5050`; integration tests use `5051`). |
| `NODE_ENV` | `development`, `test`, or `production`. |
| `FRONTEND_ORIGIN` | Allowed browser origin for CORS and links (e.g. `http://localhost:5173` or `https://app.lodale.ng`). |
| `CORS_ORIGINS` | Optional comma-separated list of additional allowed origins. |
| `JWT_SECRET` | 32+ byte signing secret for access tokens (required in `production`). |
| `JWT_REFRESH_SECRET` | 32+ byte signing secret for refresh tokens. |
| `NIN_HASH_SECRET` | Keyed HMAC-SHA256 secret used to hash NIN values (`nin_hash`). |
| `ADMIN_EMAIL` | Optional non-interactive email for `npm run admin:create`. |
| `ADMIN_PASSWORD` | Optional non-interactive password for `npm run admin:create` (min 8 chars). |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | Optional display name for `npm run admin:create`. |
| `IDENTITY_PROVIDER` | `real` (required in `production`; production rejects `mock` with `503`). Non-production dev/test may use sandbox NIN lookup until live NIMC/Dojah credentials are supplied. |
| `IDENTITY_API_URL` | Live identity verification endpoint URL (required when `IDENTITY_PROVIDER=real`). |
| `IDENTITY_API_KEY` | Live identity provider API key (required when `IDENTITY_PROVIDER=real`). |
| `PAYMENTS_PROVIDER` | `paystack` (required in `production`; uses Paystack test/live keys; production rejects `fake` with `503`). |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_...` in staging/dev, `sk_live_...` in production). Server-only — **never** expose to frontend. |
| `PAYSTACK_PUBLIC_KEY` | Paystack public key (`pk_test_...` / `pk_live_...`). |
| `PAYSTACK_CALLBACK_URL` | Browser return URL after Paystack checkout (e.g. `http://localhost:5173/payments/callback`). |
| `PAYSTACK_DVA_ENABLED` | `true` once Dedicated Virtual Accounts are approved on your Paystack business account; `false` otherwise. |
| `LODALE_PLATFORM_FEE_BPS` | Default platform fee in basis points (`300` = **3.00%**). Runtime fee policy is stored in `platform_settings.fees`. |
| `STORAGE_PROVIDER` | `local` (writes to `backend/uploads/`) or `s3` (S3-compatible object storage). |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Object storage configuration when `STORAGE_PROVIDER=s3`. |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY` | `outbox` (writes JSON to `backend/.data/outbox/` in dev/test) or `resend` (production). |
| `SMS_PROVIDER`, `SMS_API_KEY` | `outbox` or `termii`. |
| `WHATSAPP_PROVIDER`, `WHATSAPP_API_KEY` | `outbox` or `whatsapp`. |

### Frontend (`lodale-web/.env` or Vite mode env)

| Variable | Purpose / Notes |
|---|---|
| `VITE_API_BASE_URL` | Backend API base URL (e.g. `http://localhost:5050/api` or `https://api.lodale.ng/api`). Frontend is live-only (no mock/demo mode). |
| `VITE_PAYMENTS_PROVIDER` | `paystack`. |
| `VITE_PAYSTACK_PUBLIC_KEY` | Optional public key (`pk_test_...` / `pk_live_...`). **Never** put any secret key in `lodale-web`. |

---

## 4. Database Migrations & Integrity Checks

Canonical migrations live **only** in `backend/src/db/migrations/` (`000_baseline.sql` through `017_chat_attachments_and_user_settings.sql`). Checksums are locked in `docs/backend/migration-checksums.json`.

**Rule:** Never edit an already-applied migration. Always add a new numbered `.sql` file and update `docs/backend/migration-checksums.json`.

```bash
# Apply all pending migrations (transactional, verifies SHA-256 checksums)
npm --prefix backend run db:migrate

# Inspect applied/pending migrations and fail on checksum drift
npm --prefix backend run db:status
node backend/src/db/migrate.js status --fail-on-drift

# Verify all 195 foreign keys, unique emails, valid roles, and money consistency
npm --prefix backend run db:verify
```

---

## 5. Creating the First Admin Account

```bash
# Interactive prompt (asks for email and hidden password)
npm --prefix backend run admin:create
```

After creating the first Senior Admin, sign in at `/login/admin` and invite additional admins via **Settings -> Admin roles -> Invite Admin** (`/invite/admin/:token`, no NIN required).

---

## 6. Starting the System

```bash
# Terminal 1: Start Express API backend (default http://localhost:5050)
npm --prefix backend run dev

# Terminal 2: Start background worker (saved-search alerts, rent reminders/overdue, auto-close)
npm --prefix backend run worker

# Terminal 3: Start React + Vite frontend (default http://localhost:5173)
npm --prefix lodale-web run dev
```

For production, build the frontend (`npm --prefix lodale-web run build`), run `npm --prefix backend run db:migrate`, and start `npm --prefix backend start` + `npm --prefix backend run worker` behind HTTPS.

---

## 7. Running All Tests & Quality Checks

### Unit, Production Guard, Migration Lockfile & Live API Tests (Backend)

```bash
node --test backend/tests/fees.test.js backend/tests/migrationChecksums.test.js backend/tests/productionGuards.test.js
node --test backend/tests/stage5LiveEndpoints.test.js
node --test backend/tests/stage4ManagersAdmin.test.js
node --test backend/tests/platformFee.test.js
```

### Live Integration Environment (`lodale_it` — ports `5051` & `5174`)

```bash
# Terminal 1: Prepare clean empty migrated + verified lodale_it (no demo seed) and start backend on 5051
npm --prefix backend run db:setup:it
npm --prefix backend run dev:it

# Terminal 2: Start live frontend pointing at http://localhost:5051/api on port 5174
npm --prefix lodale-web run dev:it
```

### End-to-End Cross-Role Journeys (J1–J9 on Empty `lodale_it`)

*Requires `dev:it` servers on `5051` and `5174`. Each journey resets `lodale_it` to 0 rows and builds all users, properties, leases, invoices, and payments through the real UI and API.*

```bash
# Bash / macOS / Linux
PLAYWRIGHT_BASE_URL=http://localhost:5174 PLAYWRIGHT_API_BASE=http://localhost:5051/api \
  npx --prefix lodale-web playwright test --config=lodale-web/playwright.config.js qa/journeys

# PowerShell (Windows)
$env:PLAYWRIGHT_BASE_URL="http://localhost:5174"; $env:PLAYWRIGHT_API_BASE="http://localhost:5051/api"
npx --prefix lodale-web playwright test --config=lodale-web/playwright.config.js qa/journeys
```

### Full UI Quality Suite (Conformance, Audit, Fonts, Buttons, Typing, Lint, Build)

*QA specs automatically reset `lodale_it` to empty and bootstrap isolated test accounts via real API registration + `admin:create` (zero demo accounts).*

```bash
# PowerShell (Windows)
$env:PLAYWRIGHT_BASE_URL="http://localhost:5174"

# 1. Multi-role visual/overflow/console/image audit (390px & 1440px, light & dark)
$env:QA_VIEWPORTS="390,1440"; $env:QA_THEMES="light,dark"
npx --prefix lodale-web playwright test --config=lodale-web/playwright.config.js qa/audit.spec.js

# 2. Computed font audit + dead-button crawl across all 48 routes
$env:QA_FB_MODE="both"
npx --prefix lodale-web playwright test --config=lodale-web/playwright.config.js qa/fonts-and-buttons.spec.js --workers=4
node lodale-web/qa/aggregate-reports.mjs

# 3. Form focus retention / typing test
npx --prefix lodale-web playwright test --config=lodale-web/playwright.config.js qa/typing.spec.js

# 4. Lint (0 warnings / 0 errors) & Production Build
npm --prefix lodale-web run lint
npm --prefix lodale-web run build
```

---

## 8. Paystack Test Checklist

1. Confirm `/api/health` returns `"payments": "paystack"`, `"paystack": { "configured": true, "mode": "test" }`.
2. Verify landlord payout subaccount / bank setup and confirm the landlord has accepted the **3% fee disclaimer** (`/fee-disclosure`).
3. As a verified tenant, initialize payment for a rent invoice (e.g. `₦350,000`):
   - Confirm tenant JSON response contains **no** `platform_fee_kobo` / `landlord_net_kobo` fields.
   - Confirm Paystack checkout returns an `authorization_url` and redirects back to `/payments/callback?reference=...`.
4. Simulate a signed Paystack `charge.success` webhook (or complete Paystack test card checkout):
   ```bash
   node backend/src/scripts/testPaystackWebhook.js <PAYMENT_REFERENCE> 35000000
   ```
5. Verify settlement math & idempotency:
   - Re-sending the exact same webhook does **not** double-credit or duplicate receipts/ledger rows.
   - Landlord receipt shows Gross `₦350,000`, Lodale fee (3%) `₦10,500`, Landlord net `₦339,500`.
   - Tenant receipt shows `₦350,000` with `"Paid securely through Lodale"` and zero fee breakdown.
   - Admin **Payments & Revenue** ledger records `+₦10,500` (`earned`).
6. Verify 2nd-admin refund & proportional fee reversal:
   - Admin 1 requests a refund -> status `pending_second_admin`; Admin 1 attempting self-approval receives `403`.
   - Admin 2 approves via `POST /api/refunds/:id/approve` -> proportional negative `reversed` entry appears in `platform_fee_ledger`.
7. Confirm offline/cash rent payment recording returns `410 OFFLINE_PAYMENTS_DISABLED`.

---

## 9. Safe Development Database Reset

`db:reset:dev` refuses to run in `NODE_ENV=production` or against any database not matching `/^lodale(_dev|_test)?$/`, requires an explicit `--confirm=<db_name>` flag, creates a verified `pg_dump` backup in `backend/backups/` first, and truncates all data tables while preserving `schema_migrations`:

```bash
# ONLY against lodale_dev (NEVER run against production or lodale/lodale_test)
npm --prefix backend run db:reset:dev -- --confirm=lodale_dev

# Re-verify schema and create a fresh admin
npm --prefix backend run db:status
npm --prefix backend run admin:create
```
