# Lodale Audit Summary (`docs/audit/99-summary.md`)

## 1. Plain-English Summary

Lodale is a Nigerian property rental and tenancy management platform built as a strict TypeScript monorepo (`shared/`, `backend/`, `web/`) on PostgreSQL 16 and Prisma. It serves four user roles: **tenants**, **landlords**, **property managers** (acting on behalf of landlords with granular permissions), and **admins**.

Public visitors can browse and compare verified listings, estimate fees, and view landlord Rental Records. Registered users verify their identity via a NIN-first sign-up flow (or manual alternative-ID review). Tenants can request viewings, submit rental applications with their Rental Record, message landlords, sign digital leases, pay rent via Paystack or bank-transfer proof, download PDF receipts, log repair requests, and leave double-blind tenancy reviews. Landlords and managers can create properties via a 5-step wizard, publish listings (screened by an automated risk-rule engine), manage applications and leases, track rent invoices/late fees (via a background worker), configure Paystack payout accounts, and handle move-out inspections and deposit deductions. Admins moderate flagged listings, identity cases, abuse reports, deposit disputes, support threads, and platform settings.

Codebase health in the active TypeScript workspaces is strong: 297 of 298 files in `web/` and all modules in `backend/` and `shared/` are actively wired, with zero Prisma schema mismatches. However, the repository still carries ~148 MB of unused 3D assets in `lodale-web/` (from the `origin/Landlord/Tenant-Dashboard` merge) and 203 unreferenced files in `legacy/`, plus a few small demo/config gaps (`APP_BASE_URL` fallback, manager countersign UI action, and fake identity/payment/outbox defaults).

---

## 2. Top 15 Cleanup Actions Ranked by Value for Friday

| Rank | Action | Risk | Est. Time |
|---|---|---|---|
| 1 | Remove `lodale-web/` (~148 MB of duplicate, unused 3D `.glb`/`.png` assets and leftover uploads) | Low | 5 min |
| 2 | Set `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `SUPPORT_ADDRESS`, `APP_BASE_URL`, and `FRONTEND_URL` in demo `.env` so footer/emails show real details | Low | 10 min |
| 3 | Fix `APP_BASE_URL` vs `env.FRONTEND_URL` in `managers.service.ts` and `tenancies.service.ts` | Low | 15 min |
| 4 | Add `'countersign'` to `myActions` for managers with `canSignLeases` in `tenancies.service.ts:1171` | Low | 15 min |
| 5 | Route `err.message` through `errorMessage()` in `Login.tsx`, `SignUp.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `Account.tsx`, `IdentityPanel.tsx`, `AppShell.tsx` | Low | 30 min |
| 6 | Remove `legacy/` (203 unreferenced pre-rebuild JS files) once walkthrough sign-off is complete | Low | 5 min |
| 7 | Delete orphaned `backend/uploads/avatar-*.jpg` (9 files) and stale `lodale-web/uploads/` | Low | 5 min |
| 8 | Remove unused `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL`, `ENABLE_ID_DEMO` from `backend/.env` | Low | 5 min |
| 9 | Remove unused barrel file `web/src/components/layout/index.ts` | Low | 2 min |
| 10 | Remove unused `shared/src/contracts/files.ts` (and its export in `shared/src/index.ts`) | Low | 5 min |
| 11 | Move `optionalAuth` before `listingViewLimiter` on `POST /listings/:id/view` in `listings.routes.ts:441` | Low | 10 min |
| 12 | Clean up empty residual `.agents/` and `.claude/` directories | Low | 2 min |
| 13 | Replace placeholder `web/public/landing/why-lodale*.mp4` video if final media is ready | Medium | 20 min |
| 14 | Remove `ADMIN` from `RequireRole` on `/app/properties*` in `web/src/routes.tsx` (or confirm intentional) | Medium | 10 min |
| 15 | Guard `resolveAccessContext` in `auth/middleware.ts` so `MANAGER` requests without `X-Acting-For` don't silently pick an arbitrary landlord | High | 45 min |

---

## 3. Top 10 Demo Risks (Ranked)

1. **`FakeIdentityProvider` only accepts test NINs** (`docs/WALKTHROUGH.md`) — real NINs fail during live sign-up.
2. **`APP_BASE_URL` defaults to `localhost:5173`** in `managers.service.ts` & `tenancies.service.ts` — breaks invite/claim links if demoed over LAN/tunnel.
3. **Emails & SMS only write to `backend/.data/outbox/`** — password reset, OTP, and invites require `/dev/outbox` (`DEV` mode).
4. **Fake Paystack checkout (`/dev/pay/:reference`) only exists in `DEV` mode** — `vite preview` / prod build hits 404 with `PAYMENTS_PROVIDER=fake`.
5. **Background rent worker (`npm run worker`) doesn't start with `npm run dev`** — scheduled invoices/late fees need manual worker or `/dev/worker/tick`.
6. **Manager countersign CTA missing in `getTenancyDetail`** (`tenancies.service.ts:1171`) when acting as a manager with `canSignLeases`.
7. **Dev placeholder contact info** (`support@example.com`, `+234 000 000 0000`) appears in footer if `SUPPORT_*` env vars are unset.
8. **Placeholder landing video** (`why-lodale.mp4`, marked `TODO(launch)`).
9. **OpenStreetMap public tiles (`MAP_TILE_URL`)** fail if demo Wi-Fi is offline or rate-limited.
10. **Raw `err.message`** displayed on auth/account/identity screens if an unexpected API error occurs.

---

## 4. Audit Index

- [00-overview.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/00-overview.md) — Stack, top-level structure, scripts, env vars, git branch & JS/TS split
- [01-web.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/01-web.md) — `web/` folder-by-folder inventory (298 files)
- [02-backend.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/02-backend.md) — `backend/` folder-by-folder inventory, Prisma schema & endpoints
- [03-shared.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/03-shared.md) — `shared/` folder-by-folder inventory (50 files)
- [04-legacy.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/04-legacy.md) — `legacy/` folder-by-folder inventory (203 files)
- [05-lodale-web.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/05-lodale-web.md) — `lodale-web/` leftover 3D assets inventory (39 files, ~150 MB)
- [06-docs-and-handoff.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/06-docs-and-handoff.md) — `docs/` (19 files) and `handoff/` (27 files) inventory
- [10-routes-and-roles.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/10-routes-and-roles.md) — All routes, role guards, and sidebar menus per role
- [11-data-health.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/11-data-health.md) — DB tables, schema alignment, mock data, raw error leakage
- [12-cleanup-candidates.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/12-cleanup-candidates.md) — Unimported files, duplicates, `TODO`s, `console.log`, large assets
- [13-demo-risks.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/13-demo-risks.md) — Live demo blockers, security scan, auth/signup fragility
- [99-summary.md](file:///c:/Users/PC%20USER/my%20projects/my%20projects/LODALE-BACKUP/docs/audit/99-summary.md) — Executive summary, top 15 cleanup actions, top 10 demo risks, index

