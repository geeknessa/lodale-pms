-- 006_billing_payments_receipts.sql
-- Rollback note: Drop payment_transactions, webhook_events, receipt_counters, refund_requests, virtual_accounts, reminder_logs
-- and added columns/indexes on rent_invoices, receipts, payout_accounts.

-- Rent invoices alignment
ALTER TABLE rent_invoices
  ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES property_units(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invoice_type VARCHAR(30) NOT NULL DEFAULT 'rent',
  ADD COLUMN IF NOT EXISTS period_key VARCHAR(40),
  ADD COLUMN IF NOT EXISTS subtotal_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lodale_fee_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS amount_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_amount_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS dispute_reason TEXT,
  ADD COLUMN IF NOT EXISTS late_fee_applied_at TIMESTAMPTZ;

UPDATE rent_invoices
SET
  subtotal_kobo = COALESCE(NULLIF(subtotal_kobo, 0), ROUND(COALESCE(subtotal, amount, 0) * 100)::bigint),
  lodale_fee_kobo = COALESCE(NULLIF(lodale_fee_kobo, 0), ROUND(COALESCE(lodale_fee, 0) * 100)::bigint),
  amount_kobo = COALESCE(NULLIF(amount_kobo, 0), ROUND(COALESCE(grand_total, amount, 0) * 100)::bigint)
WHERE amount_kobo = 0 AND COALESCE(grand_total, amount, 0) > 0;

DO $$ BEGIN
  ALTER TABLE rent_invoices ADD CONSTRAINT chk_rent_invoices_amounts
    CHECK (subtotal_kobo >= 0 AND lodale_fee_kobo >= 0 AND amount_kobo >= 0 AND paid_amount_kobo >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_rent_invoices_lease_period_type
  ON rent_invoices (lease_id, period_key, invoice_type)
  WHERE lease_id IS NOT NULL AND period_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rent_invoices_tenant_status ON rent_invoices (tenant_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_rent_invoices_landlord ON rent_invoices (landlord_id, status);

-- Payment transactions
CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference VARCHAR(120) UNIQUE NOT NULL,
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  invoice_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  platform_fee_kobo BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee_kobo >= 0),
  channel VARCHAR(30) NOT NULL DEFAULT 'paystack',
  provider VARCHAR(30) NOT NULL DEFAULT 'paystack',
  provider_ref VARCHAR(150),
  access_code VARCHAR(120),
  authorization_url TEXT,
  split_skipped BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'initiated', 'success', 'failed', 'abandoned', 'needs_review', 'refunded')),
  refund_status VARCHAR(30) NOT NULL DEFAULT 'none',
  disputed BOOLEAN NOT NULL DEFAULT FALSE,
  failure_reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_txns_tenant ON payment_transactions (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_txns_landlord ON payment_transactions (landlord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_txns_status ON payment_transactions (status, created_at);

-- Webhook events (idempotency log)
CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(30) NOT NULL DEFAULT 'paystack',
  event_id VARCHAR(150) UNIQUE NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  reference VARCHAR(120),
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_ref ON webhook_events (reference) WHERE reference IS NOT NULL;

-- Gapless per-landlord receipt counters (locked FOR UPDATE inside payment txn)
CREATE TABLE IF NOT EXISTS receipt_counters (
  landlord_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_number INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Receipts alignment (keep Prisma receipts columns intact, add missing JS contract columns)
ALTER TABLE receipts
  ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(60),
  ADD COLUMN IF NOT EXISTS verification_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES rent_invoices(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS transaction_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS amount_kobo BIGINT,
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmation_status VARCHAR(40) NOT NULL DEFAULT 'confirmed',
  ADD COLUMN IF NOT EXISTS reversal_of_id UUID REFERENCES receipts(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_verification_code
  ON receipts (verification_code)
  WHERE verification_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_landlord_number
  ON receipts (landlord_id, receipt_number)
  WHERE landlord_id IS NOT NULL;

-- Payout accounts alignment
ALTER TABLE payout_accounts
  ADD COLUMN IF NOT EXISTS account_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS paystack_subaccount_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS percentage_charge NUMERIC(5,2) NOT NULL DEFAULT 1.50,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE payout_accounts
SET
  account_name = COALESCE(account_name, resolved_account_name),
  paystack_subaccount_code = COALESCE(paystack_subaccount_code, provider_subaccount_code)
WHERE account_name IS NULL OR paystack_subaccount_code IS NULL;

-- Refund requests (maker-checker dual admin approval)
CREATE TABLE IF NOT EXISTS refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES payment_transactions(id) ON DELETE RESTRICT,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  reason TEXT NOT NULL,
  requested_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending_second_admin'
    CHECK (status IN ('pending_second_admin', 'approved', 'rejected', 'processed', 'failed')),
  provider_refund_ref VARCHAR(150),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Virtual accounts (Dedicated Virtual Accounts behind PAYSTACK_DVA_ENABLED)
CREATE TABLE IF NOT EXISTS virtual_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bank_name VARCHAR(120) NOT NULL,
  account_number VARCHAR(20) NOT NULL,
  account_name VARCHAR(200) NOT NULL,
  paystack_customer_code VARCHAR(100),
  paystack_dva_id VARCHAR(100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lease_id)
);

-- Reminder logs for dedupe
ALTER TABLE reminder_logs
  ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES rent_invoices(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS reminder_stage VARCHAR(40),
  ADD COLUMN IF NOT EXISTS channel VARCHAR(30) DEFAULT 'in_app';

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_logs_invoice_stage
  ON reminder_logs (invoice_id, reminder_stage)
  WHERE invoice_id IS NOT NULL AND reminder_stage IS NOT NULL;

