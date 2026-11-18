# Demo Risk and Security Quick Scan (`docs/audit/13-demo-risks.md`)

## 1. Live Demo Risks (Friday Presentation)

1. **`APP_BASE_URL` missing from `backend/src/config/env.ts`:**
   - `managers.service.ts` (`:354, :950`) and `tenancies.service.ts` (`:1642, :1723, :2120`) use `process.env.APP_BASE_URL || 'http://localhost:5173'` for manager invite and tenancy claim links instead of `env.FRONTEND_URL`. If demoed on a LAN IP, tunnel, or staging URL without `APP_BASE_URL` set, email links point to `localhost:5173`.
2. **NIN-First Sign-Up Uses `FakeIdentityProvider` (`IDENTITY_PROVIDER=fake`):**
   - `FakeIdentityProvider` only accepts specific test NINs from `FAKE_NIN_FIXTURES` (`docs/WALKTHROUGH.md`). Entering a real NIN or unseeded number during a live demo will fail NIN lookup unless you use a documented test NIN or the alternative ID manual case flow.
3. **Emails & SMS Only Go to `backend/.data/outbox/`:**
   - `ConsoleMailer` and `FakeSmsProvider` do not send real emails/SMS. Demoing password reset, email verification, OTP, or manager invites requires opening `/dev/outbox` (in `DEV` mode) or reading `backend/.data/outbox/*.json`.
4. **Placeholder Contact Details & Video on Public Site:**
   - `backend/src/config/env.ts` defaults `SUPPORT_EMAIL` to `support@example.com` and `SUPPORT_PHONE` to `+234 000 000 0000` in dev.
   - `web/public/landing/why-lodale.mp4` (`WhyVideo.tsx`) is a placeholder video (`TODO(launch)`).
5. **Fake Paystack Checkout Requires `DEV` Mode:**
   - With `PAYMENTS_PROVIDER=fake`, "Pay online" redirects to `/dev/pay/:reference` (`DevPaymentSimulatorPage`), which is **only registered when `import.meta.env.DEV` is true** (`web/src/routes.tsx:129`). Demoing a production build (`vite preview` / Docker) with `PAYMENTS_PROVIDER=fake` will hit 404 on `/dev/pay/:reference` (and `env.ts` blocks `PAYMENTS_PROVIDER=fake` in `NODE_ENV=production`).
6. **Map Tiles Depend on Public OpenStreetMap Server (`env.ts:112`):**
   - `MAP_TILE_URL` defaults to `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Offline or rate-limited demo Wi-Fi will leave property maps blank.
7. **Manager Countersign Button Hidden in `myActions` (`tenancies.service.ts:1171`):**
   - `getTenancyDetail` only adds `'countersign'` to `myActions` when `role === 'owner'`, even though `signLease` (`:637`) allows a `manager` with `canSignLeases` (or `APPROVED_ONCE`) to countersign. A manager demoing lease countersigning may not see the action CTA.
8. **Raw `err.message` Shown on Auth & Identity Screens:**
   - `Login.tsx`, `SignUp.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `Account.tsx`, `IdentityPanel.tsx`, and `AppShell.tsx` display `err.message` directly instead of `errorMessage()`.
9. **Background Rent Worker Not Started by `npm run dev`:**
   - `package.json` `dev` runs `backend` and `web` only; `npm run worker` must be run separately (or triggered via `POST /api/v1/dev/worker/tick` in dev) if demoing scheduled rent invoices/overdue/late fees.
10. **Repository Bloat (`lodale-web/` ~148 MB + `legacy/` ~7 MB assets):**
    - Doesn't break runtime, but slows git/IDE operations and risks confusion if someone opens `legacy/` or `lodale-web/` by mistake.

---

## 2. Security Quick Scan

### Secrets & Exposed Keys
- **No committed live secrets or frontend API keys found:** `git grep` for `pk_live`, `pk_test`, `sk_*`, `AIza` in `web/src/` returned 0 matches. `backend/.env` is gitignored.
- **Production guards in `backend/src/config/env.ts`:** Refuses `EXAMPLE_SECRETS`, `PAYMENTS_PROVIDER=fake`, `IDENTITY_PROVIDER=fake`, `SMS_PROVIDER=fake`, `localhost` in `CORS_ORIGIN`/`FRONTEND_URL`, default `ADMIN_PASSWORD`, and placeholder `SUPPORT_EMAIL`/`SUPPORT_PHONE` when `NODE_ENV=production`.
- **Stale unused keys in `backend/.env`:** `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL`, `ENABLE_ID_DEMO` are present in `backend/.env` even though `env.ts` does not read them.

### Role Checks & Access Control
- **Backend enforcement:** All protected endpoints enforce `requireAuth`, `requireRole(...)`, `resolveAccessContext`, `assertCan(...)`, `assertManagerPermission(...)`, and `landlordOnly` on the server.
- **Frontend role checks (`RouteGuards.tsx`, `AppShell.tsx`):** Gate UI only; minor quirk in `web/src/routes.tsx:243,259,267` where `ADMIN` is included in `RequireRole` for `/app/properties*` even though `ADMIN` uses `/admin/*`.
- **Rate limiter ordering (`backend/src/modules/listings/listings.routes.ts:441-444`):** `listingViewLimiter` runs before `optionalAuth`, so `req.user` is always `undefined` in its `keyGenerator` (falls back to IP-based limiting).
- **Dual refresh token delivery (`backend/src/modules/auth/auth.routes.ts:140-144`):** Refresh token is set in an `HttpOnly` cookie (`lodale_rt`) **and** returned in the JSON response body on login/refresh/signup/reactivate/change-password.

---

## 3. Sign-Up & Login Fragility

- **No real `IDENTITY_PROVIDER` or `SMS_PROVIDER` implemented yet:** `env.ts` only supports `'fake' | 'none'`. In `NODE_ENV=production`, `fake` is blocked, leaving only `'none'` — meaning production sign-ups hit the identity-service-unavailable path until a real NIN/SMS provider is integrated.
- **Manager `X-Acting-For` silent fallback (`backend/src/lib/auth/middleware.ts:28-35`):** If a `MANAGER` sends a request without `X-Acting-For`, the middleware silently selects the oldest `ACTIVE` `ManagerAccess` and executes an `UPDATE manager_access SET last_active_at = now` on every request (including `GET`s).
- **Identity gate on `/app/*` (`AppShell.tsx`):** Non-admin users with `idVerificationStatus === 'NONE' | 'DEMO'` are blocked from all `/app/*` pages except `/app/support` by `ConfirmIdentityScreen`.

