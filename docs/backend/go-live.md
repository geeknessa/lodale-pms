# Lodale Production Go-Live Checklist (`go-live.md`)

Complete every item below before directing live traffic or live Paystack funds to the Lodale backend.

## 1. Environment & Secrets (`backend/.env` / Secret Manager)
- [ ] `NODE_ENV=production`
- [ ] `DATABASE_URL` pointing to production PostgreSQL (`lodale_prod`) with TLS enabled (`?sslmode=require`)
- [ ] Strong random 32+ byte secrets set for: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `NIN_HASH_SECRET`, `FILE_TOKEN_SECRET`, `ENCRYPTION_KEY`
- [ ] `CORS_ORIGINS` locked strictly to production frontend domain(s) (e.g., `https://app.lodale.ng`)
- [ ] `FRONTEND_URL` and `API_BASE_URL` set to production HTTPS URLs
- [ ] No `.env` file committed to Git; startup masked config log reviewed

## 2. Payments & Paystack Approvals
- [ ] `PAYMENTS_PROVIDER=paystack` (production refuses startup with `fake`/`mock`)
- [ ] Live keys configured: `PAYSTACK_SECRET_KEY=sk_live_...` and `PAYSTACK_PUBLIC_KEY=pk_live_...`
- [ ] Webhook URL `https://api.lodale.ng/api/webhooks/paystack` registered in Paystack Live Dashboard
- [ ] Paystack business approvals confirmed: rent collection, Subaccount Split Settlements (3% platform fee), and Dedicated Virtual Accounts (set `PAYSTACK_DVA_ENABLED=true` only after approval)
- [ ] Commercial check of Paystack processing fee vs 3% Lodale fee (`feeBelowProcessingCost` flag in Admin → Payments)

## 3. Identity & Notification Providers
- [ ] `IDENTITY_PROVIDER=real`, `IDENTITY_API_URL`, and `IDENTITY_API_KEY` configured (production refuses `mock`)
- [ ] Transactional Email (`EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`), SMS (`SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`), and WhatsApp (`WHATSAPP_PROVIDER`, `WHATSAPP_API_KEY`) configured

## 4. Storage & Backups
- [ ] `STORAGE_DRIVER=s3` configured with private bucket (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`) and server-side encryption at rest for `id-documents/`
- [ ] Automated daily PostgreSQL `pg_dump` backups + object-storage replication enabled
- [ ] Backup & restore test verified on a fresh database (`pg_restore` / `psql` + `npm run db:verify` = 0 failures)

## 5. Legal & Compliance Sign-Off (Nigerian Counsel)
- [ ] 3% platform fee disclaimer wording approved and updated in Admin → Settings → `fees`
- [ ] Terms of Service, Privacy Policy (NDPA 2023), and account-deletion retention wording approved
- [ ] Residential tenancy lease template (Clauses 1–15, Schedules 1–4, Clause 4 Lodale-only payment) approved and `template_version` updated from `1.0-pending-legal-review`

## 6. Database, Processes & Monitoring
- [ ] All migrations applied cleanly (`npm --prefix backend run db:migrate`), `db:status --fail-on-drift` exits 0, `db:verify` reports 0 failures
- [ ] Initial Senior Admin created via `npm --prefix backend run admin:create` with TOTP 2FA enabled immediately (zero test or demo accounts)
- [ ] Both API (`npm --prefix backend start`) and Background Worker (`npm --prefix backend run worker`) supervised under process manager (systemd / PM2 / container orchestrator)
- [ ] HTTPS/TLS termination active; uptime monitoring hitting `GET /api/health` and alerting on `status !== 200` or failed `job_runs`
