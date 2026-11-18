# Folder Audit: `backend/`

## 1. Purpose & Relationship to Other Folders

- **`backend/` (`@lodale/backend`)**: Active Node.js + Express + TypeScript + Prisma (PostgreSQL 16) REST API (`/api/v1`) and background rent worker (`src/worker.ts`).
- **Relationship to `shared/` (`@lodale/shared`)**: Imports shared Zod schemas, TypeScript types, kobo money math, Lagos time helpers, and Nigerian reference data from `@lodale/shared`.
- **Relationship to `web/` (`@lodale/web`)**: Serves `/api/v1/*` and `/l/:listingId` share links to the React SPA.
- **Relationship to `legacy/`**: Completely independent of `legacy/backend/` (which is read-only reference).

---

## 2. Database Schema (`backend/prisma/schema.prisma`)

54 Prisma models mapped to PostgreSQL tables, plus 2 sequences (`invoice_number_seq`, `receipt_number_seq`) and partial unique indexes in `backend/prisma/migrations/*/migration.sql`:
- **Auth & Identity:** `users`, `tenant_profiles`, `landlord_profiles`, `refresh_tokens`, `purpose_tokens`, `signup_attempts`, `nin_lookup_logs`, `verification_cases`, `verification_case_events`, `verification_case_documents`
- **Properties & Listings:** `properties`, `units`, `files`, `property_photos`, `listings`, `listing_false_alarms`, `saved_listings`, `saved_searches`, `saved_search_matches`, `listing_views`
- **Managers:** `manager_access`, `approval_requests`, `manager_property_scopes`
- **Inbox & Tenancies:** `viewings`, `applications`, `conversations`, `messages`, `conversation_reads`, `notifications`, `tenancies`, `leases`, `renewal_offers`, `renewal_prompt_logs`
- **Payments & Finances:** `payout_accounts`, `invoices`, `reminder_logs`, `invoice_lines`, `payments`, `payment_events`, `receipts`, `idempotency_keys`
- **Repairs, Move-Out, Reviews & Admin:** `repair_requests`, `repair_events`, `repair_photos`, `move_out_records`, `move_out_deductions`, `move_out_photos`, `reviews`, `review_flags`, `reports`, `support_threads`, `support_messages`, `audit_logs`, `settings`

---

## 3. File-by-File Inventory (`backend/`, excluding `node_modules` & `dist`)

### A. Root Config, Prisma & Runtime Artifacts

| Path | What it does | Key exports / symbols | Used by | Status |
|---|---|---|---|---|
| `backend/.env` | Local dev environment variables (values redacted). | — | `dotenv` (`env.ts`) | Used |
| `backend/.env.example` | Environment variable template. | — | Devs / `README.md` | Used |
| `backend/.pino-prettyrc` | Pino pretty-print configuration. | — | `npm run dev` | Used |
| `backend/Dockerfile` | Multi-stage Docker build for API & worker. | — | `docker-compose.prod.yml` | Used |
| `backend/docker-compose.yml` | Local Postgres 16 container (`lodale-db`). | — | `npm run db:up` | Used |
| `backend/package.json` | `@lodale/backend` manifest and scripts. | — | npm workspaces | Used |
| `backend/tsconfig.json`, `tsconfig.scripts.json` | TypeScript configs for `src/`+`tests/` and `scripts/`. | — | `tsc` | Used |
| `backend/tsup.config.ts` | Bundles `src/server.ts` & `src/worker.ts` into `dist/`. | — | `npm run build` | Used |
| `backend/vitest.config.ts` | Vitest configuration (`globalSetup`, `setupFiles`). | — | `npm test` | Used |
| `backend/prisma/schema.prisma` | Prisma schema (54 models, enums). | — | Prisma CLI & Client | Used |
| `backend/prisma/migrations/` (23 migrations + `migration_lock.toml`) | PostgreSQL schema migrations, sequences, partial unique indexes. | — | `prisma migrate` | Used |
| `backend/.data/outbox/*.json` (53 files), `backend/.data/uploads/**/*` (41 files) | Runtime dev outbox emails/SMS & local uploads. | — | `ConsoleMailer`, `FakeSmsProvider`, `LocalDiskStorage`, `dev.routes.ts` | Used (runtime artifacts) |
| `backend/uploads/avatar-*.jpg` (9 files) | Orphaned avatar JPEGs; `LocalDiskStorage` uses `.data/uploads` and no code references `backend/uploads/`. | — | **None** | **Unused** |

### B. `backend/src/` Entrypoints, Config & Middleware

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `backend/src/server.ts` | Starts Express HTTP server on `env.PORT` with SIGTERM handler. | `server` | `package.json`, `Dockerfile` | Used |
| `backend/src/app.ts` | Configures Helmet, CORS, reqId, raw webhook body, JSON parser, Pino HTTP, mounts all routers, 404 & `errorHandler`. | `createApp()` | `server.ts`, `scripts/routes.ts`, tests | Used |
| `backend/src/worker.ts` | Runs `runWorkerTick()` immediately and on `env.WORKER_TICK_INTERVAL_MS` interval. | `main()` | `package.json`, `tsup.config.ts` | Used |
| `backend/src/config/env.ts` | Zod-validates `process.env` and enforces production safety checks. | `env`, `envSchema`, `EXAMPLE_SECRETS`, `DEV_CONTACT`, `isPlaceholderEmail`, `isPlaceholderPhone` | All `src/`, `seed.ts`, `smoke.ts` | Used |
| `backend/src/middleware/errorHandler.ts` | Global Express error handler; maps `MulterError`, `AppError`, `ZodError`, masks 500s. | `errorHandler` | `app.ts` | Used |
| `backend/src/middleware/idempotency.ts` | Caches 2xx JSON responses in `idempotency_keys` by `(userId, key, route)`. | `idempotency()` | `tenancies.routes.ts`, `payments.routes.ts` | Used |

### C. `backend/src/lib/`

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `backend/src/lib/asyncHandler.ts` | Wraps async Express handlers to forward rejections. | `asyncHandler` | All `*.routes.ts` | Used |
| `backend/src/lib/audit.ts` | Writes `audit_logs` rows with `managerAccessId` & `onBehalfOfId`. | `logAudit()` | Almost all services/routes | Used |
| `backend/src/lib/dbUrl.ts` | Extracts DB name; asserts `*_test` DB name in tests. | `databaseNameFromUrl`, `assertTestDatabaseUrl` | `prisma.ts`, `clean-test-rows.ts`, `globalSetup.ts` | Used |
| `backend/src/lib/errors.ts` | `AppError` class & factory helpers (`notFound`, `forbidden`, `conflict`, etc.). | `AppError`, helpers | All `src/` | Used |
| `backend/src/lib/logger.ts` | `PINO_REDACT_PATHS` & `logger` console wrappers. | `PINO_REDACT_PATHS`, `logger` | `app.ts`, `server.ts`, `worker.ts`, services | Used |
| `backend/src/lib/names.ts` | Name formatters ("First L.", full, short). | `displayNameOf`, `fullNameOf`, `shortNameOf` | Almost all modules | Used |
| `backend/src/lib/prisma.ts` | Singleton `PrismaClient` with test-DB guard. | `prisma` | Almost all `src/`, `scripts/`, `tests/` | Used |
| `backend/src/lib/rateLimit.ts` | 8 `express-rate-limit` instances for auth, payout, uploads, views, payments, NIN, OTP. | 8 limiters | `*.routes.ts`, `scripts/routes.ts` | Used |
| `backend/src/lib/requestLog.ts` | Pino HTTP message/level formatters stripping query strings. | `requestSuccessMessage`, `requestErrorMessage`, `requestLogLevel` | `app.ts` | Used |
| `backend/src/lib/uploads.ts` | Multer memory-storage uploaders (`photoUpload`, `documentUpload`, `proofUpload`) + `mapMulterError`. | Uploaders, `mapMulterError` | `errorHandler.ts`, `*.routes.ts` | Used |
| `backend/src/lib/validate.ts` | Express Zod validation middleware for `body`, `query`, `params`. | `validate()` | All `*.routes.ts` | Used |
| `backend/src/lib/access/{index,types,context,permissions,assertCan,resolvePropertyAccess,manageableProperties,audit}.ts` (8 files) | `AsyncLocalStorage` `AccessContext`, property/manager permission policies, `APPROVED_ONCE` consumption. | `runWithAccessContext`, `assertCan`, `assertManagerPermission`, `assertPayoutAccess`, `resolvePropertyAccess`, `manageablePropertyIds`, `auditAccessAction` | `auth/middleware.ts`, `*.routes.ts`, `*.service.ts` | Used |
| `backend/src/lib/auth/{cookies,jwt,middleware,password,tokens,userMapper}.ts` (6 files) | `lodale_rt` refresh cookie, 15m HS256 JWTs, `requireAuth`/`requireRole`/`resolveAccessContext`, bcrypt, atomic `claimPurposeToken`, `toMeResponse`. | Auth middlewares & token helpers | `*.routes.ts`, `*.service.ts`, `seed.ts` | Used |
| `backend/src/lib/identity/{nin,ninRotation}.ts` (2 files) | AES-256-GCM NIN encryption, HMAC-SHA256 `hashNin`, batch NIN key rotation. | `encryptNin`, `hashNin`, `rotateNinKey` | `identity.service.ts`, `scripts/rotate-nin-key.ts`, tests | Used |

### D. `backend/src/services/`

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `backend/src/services/files/fileProcessor.ts` | Magic-byte + `sharp` validation, EXIF stripping, WebP/JPEG/PNG/PDF storage. | `detectMagicBytes`, `processPropertyPhoto`, `processOwnershipDoc`, `processIdDocument`, `processPaymentProof`, `processRepairPhoto`, `processPrivatePhoto` | `*.routes.ts`, `*.service.ts`, `seed.ts` | Used |
| `backend/src/services/files/photoHash.ts` | 64-bit dHash, `hammingDistance`, `backfillPhotoHashes`. | `differenceHash`, `hammingDistance`, `backfillPhotoHashes` | `fileProcessor.ts`, `riskFlags.ts`, `seed.ts` | Used |
| `backend/src/services/identity/{identity.interface,fake-identity.provider,index}.ts` (3 files) | `IdentityProvider` interface, `FakeIdentityProvider` (`FAKE_NIN_FIXTURES`), `NoIdentityProvider`. | `getIdentityProvider`, `FakeIdentityProvider` | `identity.service.ts`, `seed.ts` | Used |
| `backend/src/services/mailer/{mailer.interface,console.mailer,index}.ts` + `templates/{email-change,identity,reset-password,verify-email}.ts` (7 files) | `ConsoleMailer` (writes JSON to `.data/outbox/` in non-prod) and email HTML templates. | `mailer`, `ConsoleMailer`, templates | `auth.routes.ts`, `me.routes.ts`, services | Used |
| `backend/src/services/payments/{payments.interface,fake-payments.provider,paystack.provider,index}.ts` (4 files) | `FakePaymentsProvider` (`FIXTURE_BANKS`, `FAKE_WEBHOOK_SECRET`) and live `PaystackProvider` (24h bank cache, 15s timeout). | `getPaymentsProvider`, `PaystackProvider`, `FakePaymentsProvider` | `payout.routes.ts`, `payments.service.ts`, `webhook.routes.ts`, `dev.routes.ts` | Used |
| `backend/src/services/sms/index.ts` | `FakeSmsProvider` (writes to `.data/outbox/`) and `NoSmsProvider`. | `getSmsProvider`, `SmsUnavailableError` | `identity.service.ts` | Used |
| `backend/src/services/storage/{storage.interface,local-disk.storage}.ts` (2 files) | Local disk storage under `.data/uploads/` with HMAC-signed URLs. | `LocalDiskStorage`, `getStorage` | `files.routes.ts`, `fileProcessor.ts`, services | Used |

### E. `backend/src/modules/`

| Path | What it does | Key exports / endpoints / tables | Used by | Status |
|---|---|---|---|---|
| `modules/admin/admin.{routes,service}.ts` | Public `/fees`, `/map-config`, `/contact` + admin `/admin/overview`, `/admin/users*`, `/admin/listings/:id/takedown`, `/admin/audit`, `/admin/settings`, `/admin/verifications*`. | `adminRouter`, `readSettings`, `updateSettings` | `app.ts`, services | Used |
| `modules/applications/applications.{routes,rules,service}.ts` | `/listings/:id/applications`, `/me/applications`, `/applications/:id/withdraw`, `/landlord/applications*` (shortlist, recommend, approve, decline). | `applicationsRouter`, state machine, readiness | `app.ts`, `seed.ts` | Used |
| `modules/auth/auth.routes.ts` | `/auth/login`, `/refresh` (reuse detection), `/logout*`, `/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification`, `/reactivate`. | `authRouter` | `app.ts` | Used |
| `modules/conversations/conversations.{routes,service}.ts` | `/listings/:id/conversation`, `/conversations*` (60 msg/hr, 10 new/day limits). | `conversationsRouter`, `ensureConversation`, `postMessage` | `app.ts`, services, `seed.ts` | Used |
| `modules/dev/dev.routes.ts` | Dev-only `/dev/pay/:ref`, `/dev/outbox`, `/dev/worker/tick` (blocked in prod). | `devRouter` | `app.ts` | Used (dev/test) |
| `modules/endOfTenancy/endOfTenancy.{routes,service}.ts` | `/tenancies/:id/end-of-tenancy`, `/renewal*`, `/notice*`, `/move-out*`, `/admin/disputes*`. | `endOfTenancyRouter`, `expireStaleOffers` | `app.ts`, `rentSchedule.service.ts`, `seed.ts` | Used |
| `modules/files/files.routes.ts` | `GET /files/local/*` serving HMAC-signed local files. | `filesRouter` | `app.ts` | Used |
| `modules/health/health.routes.ts` | `GET /health` DB ping (`SELECT 1`). | `healthRouter` | `app.ts` | Used |
| `modules/identity/{signup.routes,identity.service}.ts` | `/auth/signup/*` NIN-first multi-step signup, OTP, `/me/identity/*`, admin `VerificationCase` queue. | `signupRouter`, `runSignupResumeJob` | `auth.routes.ts`, `me.routes.ts`, `admin.routes.ts`, worker | Used |
| `modules/inbox/{http,listingRefs,parties}.ts` | `landlordOnly`, `teamAccessFor`, `teamRoleFor`, `revealFor` (masks landlord phone until `APPROVED`). | Team & inbox helpers | Inbox, tenancies, payments, repairs, reports, admin | Used |
| `modules/listings/{adminListings.routes,listingApproval.service,listingFilters,listings.routes,listings.service,riskFlags,savedListingAlerts.service,savedSearches.service,share.routes,transitions}.ts` (10 files) | Public search/compare/detail, `/l/:listingId` OG share, landlord CRUD/submit/pause/resume, risk-rule engine, admin reviews/spot-checks, saved listings & saved searches. | `listingsRouter`, `adminListingsRouter`, `shareRouter`, `computeRiskFlags`, `runSavedSearchesJob` | `app.ts`, `properties`, `tenancies`, worker, `seed.ts` | Used |
| `modules/managers/managers.{routes,service}.ts` | `/landlord/managers*`, `/landlord/approval-requests*`, `/manager/approval-requests*`, `/manager-invites/:token*`. | `managersRouter` | `app.ts`, `seed.ts` | Used |
| `modules/me/me.routes.ts` | `/me`, `/me/profile`, `/me/change-password`, `/me/email-change*`, `/me/deactivate`, `/me/identity*`. | `meRouter` | `app.ts` | Used |
| `modules/notifications/{notifications.routes,notify}.ts` | `/me/notifications*` & `notify()` helper (unread `groupKey` upsert). | `notificationsRouter`, `notify()` | `app.ts`, all modules & worker | Used |
| `modules/payments/{adminPayments.routes,payments.routes,payments.service,pdf.service,receipts.routes,statements.routes,statements.service,webhook.routes}.ts` (8 files) | `/invoices*`, `/verify-payment`, `/payments/*`, `/landlord/rent`, `/receipts*`, `/statements*`, `POST /payments/webhook/:provider`, PDFKit receipts & statements. | `paymentsRouter`, `receiptsRouter`, `statementsRouter`, `adminPaymentsRouter`, `paymentsWebhookRouter`, `settlePayment` | `app.ts`, `tenancies.service.ts`, `seed.ts` | Used |
| `modules/payout/{nameMatch,payout.routes}.ts` | `/payout/banks`, `/payout/resolve`, `GET/PUT /payout`, token-based name matcher. | `payoutRouter`, `checkNameMatch` | `app.ts`, `listings.service.ts` | Used |
| `modules/properties/{draftExpiry,properties.routes,properties.service}.ts` | `/properties*` wizard/CRUD/complete/archive, `/units*`, `/photos*`, `/ownership-document`, draft expiry job. | `propertiesRouter`, `runDraftExpiryJob` | `app.ts`, worker | Used |
| `modules/rentalRecord/{rentalRecord.routes,rentalRecord.service,rentalRecordPdf.service}.ts` | `/landlords/:id/record`, `/app/record*`, `/tenancies/:id/reviews`, `/reviews/:id/flag`, `/admin/review-flags*`, PDF export. | `rentalRecordRouter`, `runReviewRevealJob` | `app.ts`, `listings.service.ts`, `applications.service.ts`, worker | Used |
| `modules/repairs/repairs.{routes,service}.ts` | `/repairs*` lifecycle, photos, `repairCostLimitKobo` check, `firstResponseAt` tracking. | `repairsRouter` | `app.ts`, `seed.ts` | Used |
| `modules/reports/reports.{routes,service}.ts` | `POST /reports` (5/day limit), `/admin/reports*`. | `reportsRouter` | `app.ts`, `admin.service.ts`, `seed.ts` | Used |
| `modules/support/support.{routes,service}.ts` | `/support/threads*` (1 open thread per user), `/admin/support*`. | `supportRouter` | `app.ts`, `seed.ts` | Used |
| `modules/tenancies/tenancies.{routes,rules,service}.ts` | Offers, cancel, sign, move-in, import, `/claims/:token*`, `nextInvoiceNumber`, `nextReceiptNumber`. | `tenanciesRouter`, rules & service | `app.ts`, `payments.service.ts`, worker, `seed.ts` | Used |
| `modules/viewings/viewings.{routes,rules,service}.ts` | `/listings/:id/viewings`, `/me/viewings`, `/landlord/viewings`, `/viewings/:id/:action`. | `viewingsRouter` | `app.ts`, `seed.ts` | Used |
| `modules/worker/rentSchedule.service.ts` | Advisory-locked `runWorkerTick` executing 9 scheduled jobs. | `runWorkerTick`, `runAllJobs` | `worker.ts`, `dev.routes.ts`, `seed.ts`, tests | Used |

### F. `backend/scripts/` (`11` files) & `backend/tests/` (`58` files)

- **Scripts (all `Used`):** `clean-test-rows.ts`, `db-fresh.ts`, `dbFreshGuard.ts`, `migrate-test.cjs`, `prod-check-local.ts`, `prod-check.ts`, `rotate-nin-key.ts`, `routes.ts`, `seed.ts`, `seedInvariants.ts`, `smoke.ts`.
- **Tests (all `Used` by Vitest):** 6 setup/fixture files (`globalSetup.ts`, `setup.ts`, `testEnvBootstrap.ts`, `helpers.ts`, `listingFixtures.ts`, `signupHelper.ts`) + 52 unit/integration/serial test suites.

