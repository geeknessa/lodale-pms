# Items Needed From Owner Before Production Go-Live

Add real values for these variables in production `backend/.env` (never commit secrets). Until provided, sandbox adapters are used in non-production environments and production startup (`NODE_ENV=production`) will refuse to boot with missing/mock provider configuration.

1. **Identity / NIN Lookup (`IDENTITY_PROVIDER=real`)**:
   - `IDENTITY_API_URL` (NIMC / Dojah / SmileID endpoint)
   - `IDENTITY_API_KEY`
2. **Paystack (`PAYMENTS_PROVIDER=paystack`)**:
   - `PAYSTACK_SECRET_KEY` (`sk_live_...` for production; `sk_test_...` currently configured in local dev)
   - `PAYSTACK_PUBLIC_KEY` (`pk_live_...` for production)
   - `PAYSTACK_DVA_ENABLED` (`true` once Paystack Dedicated Virtual Accounts business approval is active)
   - Business account approvals from Paystack: rent collection approval, Split Settlements / Subaccounts approval, Dedicated Virtual Accounts approval, and commercial fee review (Paystack processing fee vs 3% platform fee on smaller invoices).
3. **Production Security Secrets & Origins**:
   - `JWT_SECRET` (strong 32+ byte secret)
   - `JWT_REFRESH_SECRET` (strong 32+ byte secret)
   - `NIN_HASH_SECRET` (keyed HMAC-SHA256 secret for `nin_hash`)
   - `FILE_TOKEN_SECRET` (HMAC secret for signed file download URLs)
   - `ENCRYPTION_KEY` (32-byte key for encrypting TOTP 2FA secrets at rest)
   - `CORS_ORIGINS` (comma-separated allowlist, e.g., `https://app.lodale.ng`)
   - `FRONTEND_URL` (`https://app.lodale.ng`)
   - `API_BASE_URL` (`https://api.lodale.ng/api`)
4. **Transactional Notifications**:
   - `EMAIL_PROVIDER` + `EMAIL_API_KEY` + `EMAIL_FROM` (e.g., Resend / Postmark)
   - `SMS_PROVIDER` + `SMS_API_KEY` + `SMS_SENDER_ID` (e.g., Termii)
   - `WHATSAPP_PROVIDER` + `WHATSAPP_API_KEY`
5. **Object Storage (`STORAGE_DRIVER=s3`)**:
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (private bucket with encryption at rest for `id-documents/`)
6. **Legal & Compliance Review (Operating Spec §13)**:
   - Nigerian lawyer sign-off on: 3% platform fee disclaimer wording, Terms of Service, Privacy Policy (NDPA 2023), residential tenancy lease template (Clauses 1–15 & 4 Schedules), notice templates, account-deletion retention wording, and state-specific lease stamping/registration requirements.
7. **Production Operations**:
   - Production PostgreSQL (`lodale_prod`) hosting, HTTPS/TLS termination, automated daily `pg_dump` + object-storage backups with periodic restore testing, uptime/error monitoring, and a supervised process manager running both `npm start` (API) and `npm run worker` (scheduled jobs).
