# Lodale Backend Go-Live Checklist

1. **Environment Variables (`backend/.env`):**
   - Set `NODE_ENV=production`, `PORT=5050` (or reverse-proxy port).
   - Set `DATABASE_URL` pointing to managed PostgreSQL with SSL enabled.
   - Set strong 32+ byte `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `NIN_HASH_SECRET`.
   - Set `FRONTEND_ORIGIN=https://app.lodale.ng`.
2. **Database & Migrations:**
   - Run `npm run db:migrate` and `npm run db:verify` before starting the server (the server refuses to start in `production` if migrations are pending).
   - Enable automated daily `pg_dump` backups and point-in-time recovery.
   - Remove or disable `demo-*@lodale.demo` accounts (`db:seed:demo` refuses to run in `production`).
3. **Paystack Live Mode:**
   - Set `PAYMENTS_PROVIDER=paystack`, `PAYSTACK_SECRET_KEY=sk_live_...`, `PAYSTACK_PUBLIC_KEY=pk_live_...`, `PAYSTACK_CALLBACK_URL=https://app.lodale.ng/payments/callback`.
   - Register `https://api.lodale.ng/api/webhooks/paystack` in the Paystack Dashboard.
   - Confirm business approval on Paystack for **Split Settlements (Subaccounts)** and **Dedicated Virtual Accounts** (`PAYSTACK_DVA_ENABLED=true` once approved).
4. **Identity & Notifications & Storage:**
   - Set `IDENTITY_PROVIDER=real`, `IDENTITY_API_URL`, `IDENTITY_API_KEY`.
   - Configure `EMAIL_PROVIDER`, `SMS_PROVIDER`, `WHATSAPP_PROVIDER` and `STORAGE_PROVIDER=s3`.
5. **Worker & Frontend Cutover:**
   - Run `npm run worker` as a separate supervised process (uses PostgreSQL advisory locks).
   - Build `lodale-web/` with `VITE_DATA_MODE=live`, `VITE_API_BASE_URL=https://api.lodale.ng/api`, `VITE_PAYMENTS_PROVIDER=paystack`.
   - Run `CONTRACT_TARGET=live CONTRACT_API_URL=https://api.lodale.ng/api npx playwright test qa/contract.spec.js` against staging before DNS cutover.

