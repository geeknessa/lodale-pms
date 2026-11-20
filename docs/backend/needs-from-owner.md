# Items Needed From Owner Before Production Go-Live

Add real values for these variables in production `backend/.env` (never commit secrets):

1. **Identity / NIN Lookup (`IDENTITY_PROVIDER=real`)**:
   - `IDENTITY_API_URL` (NIMC / Dojah / SmileID endpoint)
   - `IDENTITY_API_KEY`
2. **Paystack (`PAYMENTS_PROVIDER=paystack`)**:
   - `PAYSTACK_SECRET_KEY` (`sk_live_...` / `sk_test_...`)
   - `PAYSTACK_PUBLIC_KEY` (`pk_live_...` / `pk_test_...`)
   - `PAYSTACK_CALLBACK_URL`
   - `PAYSTACK_DVA_ENABLED` (`true` once business DVA approval is active on Paystack)
3. **Production Secrets**:
   - `JWT_SECRET` (strong 32+ byte secret)
   - `JWT_REFRESH_SECRET` (strong 32+ byte secret)
   - `NIN_HASH_SECRET` (keyed HMAC-SHA256 secret for `nin_hash`)
   - `FRONTEND_ORIGIN` (`https://app.lodale.ng`)
4. **Transactional Notifications**:
   - `EMAIL_PROVIDER` + `EMAIL_API_KEY` (e.g., Resend / Postmark)
   - `SMS_PROVIDER` + `SMS_API_KEY` (e.g., Termii)
   - `WHATSAPP_PROVIDER` + `WHATSAPP_API_KEY`
5. **Object Storage (`STORAGE_PROVIDER=s3`)**:
   - `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`

