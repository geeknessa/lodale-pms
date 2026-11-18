# Lodale Project Overview

> **Audit Date:** 2026-11-18  
> **Git Branch:** `redesign/tenant-dashboard` (head commit `148bb8d`, merged `origin/Landlord/Tenant-Dashboard`)  
> **Status:** Active TypeScript monorepo (`shared/`, `backend/`, `web/`) alongside leftover read-only legacy JavaScript code (`legacy/`) and unreferenced 3D assets (`lodale-web/`) introduced by the `origin/Landlord/Tenant-Dashboard` merge.

---

## 1. Tech Stack

| Layer | Technology | Evidence |
|---|---|---|
| **Monorepo / Workspaces** | npm workspaces (`shared`, `backend`, `web`), Node.js `>=22` | `package.json`, `tsconfig.base.json` |
| **Language** | TypeScript (`^5.7.3`, `strict: true`, `noUncheckedIndexedAccess: true`) in `shared/`, `backend/`, `web/`; leftover JavaScript in `legacy/` | `tsconfig.base.json`, `web/package.json`, `backend/package.json` |
| **Frontend Framework** | React `^19.0.0`, React DOM `^19.0.0` | `web/package.json` |
| **Build Tool** | Vite `^6.2.0` (`web/`), tsup `^8.4.0` (`backend/`), `tsx` for scripts/dev | `web/package.json`, `backend/package.json` |
| **Routing** | React Router `^7.2.0` (`react-router`) | `web/package.json`, `web/src/routes.tsx` |
| **State & Data Fetching** | TanStack Query (`@tanstack/react-query` `^5.66.9`), React Context (Auth/Theme), `react-hook-form` + `@hookform/resolvers` + `zod` | `web/package.json` |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/vite` `^4.0.8`), `lucide-react`, `clsx`, `tailwind-merge`, `@fontsource-variable/inter`, `@fontsource/inria-serif`, `gsap`, `lenis`, `leaflet` | `web/package.json` |
| **Backend Framework** | Express `^4.21.2` (`/api/v1`), `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, `multer`, `pdfkit`, `pino` / `pino-http`, `sharp`, `zod` | `backend/package.json` |
| **Database & ORM** | PostgreSQL 16 (Docker `lodale-db` in dev, `postgres:16-alpine` in prod) + Prisma `^6.4.1` (`@prisma/client`) | `backend/package.json`, `docker-compose.prod.yml`, `README.md` |
| **Authentication** | JWT (`jsonwebtoken` `^9.0.3`, HTTP-only cookies / access+refresh tokens), `bcryptjs` `^3.0.3`, NIN-first identity verification (encrypted/hashed NIN via `NIN_ENCRYPTION_KEY` / `NIN_HASH_KEY`) | `backend/package.json`, `backend/src/config/env.ts` |
| **Payments** | Paystack (`PAYMENTS_PROVIDER=paystack` with `PAYSTACK_SECRET_KEY`) or `fake` provider in dev/test | `backend/src/config/env.ts`, `backend/src/services/payments/` |
| **Linting & Testing** | `oxlint` (`^0.15.11`), Vitest `^3.0.7` (workspace projects), `supertest`, `@testing-library/react`, `jsdom`, Playwright (`@playwright/test`, `@axe-core/playwright`) | `vitest.config.ts`, `web/package.json`, `backend/package.json` |

---

## 2. Top-Level Folders & Files

| Path | One-Line Purpose |
|---|---|
| `web/` | Active React 19 + TypeScript + Vite frontend workspace (`@lodale/web`). |
| `backend/` | Active Express + TypeScript + Prisma REST API and rent worker (`@lodale/backend`). |
| `shared/` | Shared Zod API schemas, TypeScript types, and kobo money helpers (`@lodale/shared`). |
| `legacy/` | Old JavaScript frontend (`legacy/web/`) and backend (`legacy/backend/`) kept for reference only. |
| `lodale-web/` | Leftover folder from `origin/Landlord/Tenant-Dashboard` merge containing 3D `.glb`/`.png` assets (`public/3d/`, `src/assets/3d/`). |
| `docs/` | Project documentation (PRD, SRS, ADRs, design tokens, walkthrough, project status, and this `docs/audit/`). |
| `handoff/` | Session-by-session engineering handoff notes (`handoff/sessions/`). |
| `.agents/` / `.claude/` | Empty/residual AI agent skill directories left over from stash/branch operations. |
| `.vscode/` | Editor workspace settings. |
| `uploads/` | Local upload storage directory. |
| `node_modules/` | Installed npm workspace dependencies. |
| `package.json` | Root npm workspaces configuration and orchestration scripts. |
| `package-lock.json` | Locked npm dependency tree. |
| `tsconfig.base.json` | Shared strict TypeScript compiler configuration inherited by workspaces. |
| `vitest.config.ts` | Root Vitest project configuration aggregating `backend`, `web`, and `shared`. |
| `docker-compose.prod.yml` | Production container stack (`db`, `migrate`, `api`, `worker`, `web`). |
| `.env.prod.example` | Production environment variable template (values redacted; variable names listed below). |
| `.gitignore` | Git ignore rules for dependencies, builds, env files, and artifacts. |
| `.npmrc` | npm configuration (`engine-strict` / registry settings). |
| `README.md` | Developer setup, daily commands, phone testing, and production deployment guide. |

---

## 3. Scripts (`package.json`)

### Root (`package.json`)
| Script | Command | What It Does |
|---|---|---|
| `db:up` | `docker compose -f backend/docker-compose.yml up -d lodale-db` | Starts PostgreSQL 16 container for local dev/test. |
| `db:down` | `docker compose -f backend/docker-compose.yml down` | Stops the local Docker Postgres container. |
| `db:fresh` | `npm --prefix backend run db:fresh` | Resets dev DB, applies migrations, and seeds sample data. |
| `db:clean-test-rows` | `tsx backend/scripts/clean-test-rows.ts` | Removes leftover test rows from DB. |
| `dev` | `concurrently ... backend web` | Runs API (`:5050`) and Vite web (`:5173`) concurrently. |
| `check` | `npm run typecheck && npm run lint && npm run test && npm run build` | Full CI-style verification across all workspaces. |
| `worker` | `npm --prefix backend run worker` | Runs the background rent invoicing/overdue/reminder worker. |
| `typecheck` | `npm run typecheck --workspaces --if-present` | Runs `tsc --noEmit` across all workspaces. |
| `lint` | `npm run lint --workspaces --if-present` | Runs `oxlint` across all workspaces. |
| `test` | `npm run test --workspaces --if-present` | Runs Vitest suites across all workspaces. |
| `build` | `npm run build --workspaces --if-present` | Builds `backend` (`tsup`) and `web` (`vite build`). |
| `prod-check:local` | `npm --prefix backend run prod-check:local` | Spins up throwaway prod Docker stack, verifies it, and tears down. |

### `@lodale/web` (`web/package.json`)
| Script | What It Does |
|---|---|
| `dev` | Starts Vite dev server (`:5173`). |
| `build` | Runs `tsc --noEmit && vite build`. |
| `preview` | Serves the production Vite build locally. |
| `typecheck` | Runs `tsc --noEmit`. |
| `lint` | Runs `oxlint`. |
| `test` | Runs `vitest run`. |
| `screenshots` | Captures Playwright screenshots across viewports (`scripts/screenshots.ts`). |
| `mobile-audit` | Runs Playwright mobile viewport checks (`scripts/mobile-audit.ts`). |
| `a11y-audit` | Runs `@axe-core/playwright` accessibility audit (`scripts/a11y-audit.ts`). |
| `landing-check` | Verifies landing page layout/assets (`scripts/landing-check.ts`). |
| `public-check` | Verifies public pages, wordmark, scroll, axe, and asset bytes (`scripts/public-check.ts`). |

### `@lodale/backend` (`backend/package.json`)
| Script | What It Does |
|---|---|
| `dev` | Runs `tsx watch src/server.ts` piped through `pino-pretty`. |
| `build` | Bundles backend with `tsup --config tsup.config.ts`. |
| `start` | Runs compiled `node dist/server.js`. |
| `typecheck` | Typechecks `src` and `scripts` (`tsconfig.scripts.json`). |
| `lint` | Runs `oxlint`. |
| `test` | Runs parallel Vitest tests, then `tests/serial` sequentially. |
| `db:migrate` | Runs `prisma migrate deploy`. |
| `db:migrate:test` | Applies migrations to `lodale_test` (`scripts/migrate-test.cjs`). |
| `db:seed` / `seed` | Seeds sample accounts, properties, tenancies, invoices (`scripts/seed.ts`). |
| `db:fresh` | Drops/resets dev DB, migrates, and seeds (`scripts/db-fresh.ts`). |
| `db:clean-test-rows` | Cleans test rows (`scripts/clean-test-rows.ts`). |
| `smoke` | Runs end-to-end API smoke journey (`scripts/smoke.ts`). |
| `routes` | Prints/inventories backend routes (`scripts/routes.ts`). |
| `prod:check` | Verifies running production container health and auth (`scripts/prod-check.ts`). |
| `prod-check:local` | Runs full local Docker production check (`scripts/prod-check-local.ts`). |
| `nin:rotate` | Rotates NIN encryption/hash keys (`scripts/rotate-nin-key.ts`). |
| `worker` | Runs background rent worker (`tsx src/worker.ts`). |
| `postinstall` / `db:generate` | Generates Prisma client (`prisma generate`). |

### `@lodale/shared` (`shared/package.json`)
| Script | What It Does |
|---|---|
| `typecheck` | Runs `tsc --noEmit`. |
| `lint` | Runs `oxlint`. |
| `test` | Runs `vitest run`. |

---

## 4. Environment Variables (Names Only)

| Variable Name | Where Used | Documented? |
|---|---|---|
| `NODE_ENV` | `backend/src/config/env.ts`, `app.ts`, `prisma.ts`, `errorHandler.ts`, `dev.routes.ts`, `console.mailer.ts`, `sms/index.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `PORT` | `backend/src/config/env.ts`, `dev.routes.ts`, `scripts/smoke.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `DATABASE_URL` | `backend/src/config/env.ts`, `lib/prisma.ts`, `scripts/clean-test-rows.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `DATABASE_URL_TEST` | `backend/src/config/env.ts`, `scripts/migrate-test.cjs`, `tests/globalSetup.ts`, `tests/testEnvBootstrap.ts` | Yes (`backend/.env.example`) |
| `CORS_ORIGIN` | `backend/src/config/env.ts`, `app.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `FRONTEND_URL` | `backend/src/config/env.ts`, `payments.service.ts`, `fake-payments.provider.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `APP_BASE_URL` | `managers.service.ts`, `tenancies.service.ts` (invite/email links; defaults to `http://localhost:5173`) | Partial (`README.md` only; missing from `.env.prod.example` & `backend/.env.example` & `env.ts`!) |
| `JWT_ACCESS_SECRET` | `backend/src/config/env.ts`, auth token signing | Yes (`.env.prod.example`, `backend/.env.example`) |
| `STORAGE_SIGNING_SECRET` | `backend/src/config/env.ts`, signed file URLs | Yes (`.env.prod.example`, `backend/.env.example`) |
| `IDENTITY_PROVIDER` | `backend/src/config/env.ts` (`fake` \| `none`) | Yes (`.env.prod.example`, `backend/.env.example`) |
| `SMS_PROVIDER` | `backend/src/config/env.ts` (`fake` \| `none`) | Yes (`.env.prod.example`, `backend/.env.example`) |
| `NIN_ENCRYPTION_KEY` | `backend/src/config/env.ts` (32-byte base64 AES key) | Yes (`.env.prod.example`, `backend/.env.example`) |
| `NIN_HASH_KEY` | `backend/src/config/env.ts` (min 32 chars HMAC/hash key) | Yes (`.env.prod.example`, `backend/.env.example`) |
| `NIN_KEY_OLD`, `NIN_KEY_NEW` | `backend/scripts/rotate-nin-key.ts` | No (script-only) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SEED_PASSWORD` | `backend/src/config/env.ts`, `scripts/seed.ts`, `scripts/prod-check.ts` | Yes (`.env.prod.example`, `backend/.env.example`) |
| `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `SUPPORT_ADDRESS`, `SOCIAL_LINKS` | `backend/src/config/env.ts` (public footer/contact config) | Yes (`.env.prod.example`) |
| `PAYMENTS_PROVIDER` | `backend/src/config/env.ts` (`fake` \| `paystack`) | Yes (`.env.prod.example`, `backend/.env.example`) |
| `PAYSTACK_SECRET_KEY` | `backend/src/config/env.ts`, Paystack provider | Yes (`.env.prod.example`, `backend/.env.example`) |
| `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL` | Present in `backend/.env` (and `legacy/backend/.env.example`), NOT read by `backend/src/config/env.ts` | Undocumented / stale in `backend/.env` |
| `ENABLE_ID_DEMO` | Present in `backend/.env`, NOT read in `backend/src/config/env.ts` | Undocumented / stale in `backend/.env` |
| `PAYOUT_RESOLVE_LIMIT_PER_HOUR` | `backend/src/config/env.ts` | Yes (`.env.prod.example`) |
| `WORKER_TICK_INTERVAL_MS` | `backend/src/config/env.ts`, `src/worker.ts` | Yes (`.env.prod.example`, `README.md`) |
| `MAP_TILE_URL`, `MAP_ATTRIBUTION` | `backend/src/config/env.ts` | No (missing from `.env.prod.example` & `backend/.env.example`) |
| `MAIL_OUTBOX_DIR` | `dev.routes.ts`, `console.mailer.ts`, `sms/index.ts`, tests | No (dev/test internal) |
| `PROD_URL`, `PROD_CHECK_EMAIL`, `PROD_CHECK_PASSWORD`, `SMOKE_API_URL`, `PROD_ENV_FILE` | `backend/scripts/prod-check*.ts`, `smoke.ts`, `docker-compose.prod.yml` | Partial (`README.md`) |
| `LODALE_API_PROXY` | `web/vite.config.ts` | Partial (`README.md`) |
| `SHOTS_*`, `AUDIT_*`, `CHECK_ONLY`, `LANDING_BYTES_URL`, `BYTES_BASE_URL` | `web/scripts/*.ts` (Playwright audit/screenshot scripts) | Partial (`README.md`) |
| `import.meta.env.DEV` | `web/src/routes.tsx`, `SiteFooter.tsx`, `ForgotPassword.tsx`, `PropertyWizard.tsx` | Vite built-in |

---

## 5. Git Branch & Legacy JS vs TypeScript Rebuild

- **Current Git Branch:** `redesign/tenant-dashboard` (`148bb8d`, after merging `origin/Landlord/Tenant-Dashboard`).
- **TypeScript Rebuild vs Legacy JS:**
  - The active application is a **strict TypeScript** rebuild in `shared/`, `backend/`, and `web/`.
  - `legacy/` contains the **old JavaScript** version (`legacy/web/` and `legacy/backend/`), explicitly marked in `README.md` as *"read-only, for reference only"*.
  - `lodale-web/` contains 36 binary 3D asset files (`.glb` and `.png`) brought in by the merge with `origin/Landlord/Tenant-Dashboard`; they are not referenced by `web/` or any workspace.

