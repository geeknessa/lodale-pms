-- 021_stage4_billing_payments_receipts.sql
-- Stage 4: payment_invoices, disputes, payouts, reconciliation_runs, receipts PDF & immutability guard,
-- webhook_events status/signature_valid, payment_transactions initiated_at/needs_review_reason, rent_invoices tenancy_id/dispute_status.

-- 1. payment_invoices junction table (§4.6)
CREATE TABLE IF NOT EXISTS payment_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payment_transactions(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES rent_invoices(id) ON DELETE CASCADE,
  amount_kobo BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_payment_invoices_invoice ON payment_invoices(invoice_id);

-- 2. disputes table (§4.6)
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES rent_invoices(id) ON DELETE SET NULL,
  payment_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
  raised_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  resolution_note TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_disputes_invoice ON disputes(invoice_id);
CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(status, created_at DESC);

-- 3. payouts table (§4.6)
CREATE TABLE IF NOT EXISTS payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_kobo BIGINT NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'NGN',
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  provider_reference VARCHAR(120),
  settled_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payouts_landlord ON payouts(landlord_id, created_at DESC);

-- 4. reconciliation_runs table (§4.6 & §8)
CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  checked_count INT NOT NULL DEFAULT 0,
  mismatch_count INT NOT NULL DEFAULT 0,
  mismatches JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(30) NOT NULL DEFAULT 'completed'
);
CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_started ON reconciliation_runs(started_at DESC);

-- 5. Extend receipts with PDF columns + reversal_of + immutability trigger
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS pdf_file_id UUID REFERENCES files(id) ON DELETE SET NULL;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS pdf_sha256 VARCHAR(64);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS reversal_of UUID REFERENCES receipts(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION prevent_receipts_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'receipts are immutable; DELETE is forbidden (create a reversal receipt instead)';
  END IF;
  IF OLD.receipt_number IS DISTINCT FROM NEW.receipt_number
     OR OLD.verification_code IS DISTINCT FROM NEW.verification_code
     OR OLD.amount_kobo IS DISTINCT FROM NEW.amount_kobo
     OR OLD.platform_fee_kobo IS DISTINCT FROM NEW.platform_fee_kobo
     OR OLD.landlord_net_kobo IS DISTINCT FROM NEW.landlord_net_kobo
     OR (OLD.pdf_file_id IS NOT NULL AND OLD.pdf_file_id IS DISTINCT FROM NEW.pdf_file_id) THEN
    RAISE EXCEPTION 'receipts are immutable; UPDATE of financial fields or existing PDF is forbidden';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_receipts_immutable ON receipts;
CREATE TRIGGER trg_receipts_immutable
  BEFORE UPDATE OR DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION prevent_receipts_mutation();

-- 6. Extend webhook_events, payment_transactions, rent_invoices
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS signature_valid BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'processed';
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS error TEXT;

ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS initiated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS needs_review_reason TEXT;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS subaccount_code VARCHAR(80);
ALTER TABLE payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_status_check;
ALTER TABLE payment_transactions ADD CONSTRAINT payment_transactions_status_check
  CHECK (status IN ('initiated','pending','success','successful','failed','needs_review','refunded','expired','abandoned'));
CREATE INDEX IF NOT EXISTS idx_payment_txns_status_created ON payment_transactions(status, created_at);

ALTER TABLE rent_invoices ADD COLUMN IF NOT EXISTS tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL;
ALTER TABLE rent_invoices ADD COLUMN IF NOT EXISTS dispute_status VARCHAR(30) NOT NULL DEFAULT 'none';
ALTER TABLE rent_invoices ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_rent_invoices_tenancy ON rent_invoices(tenancy_id);
CREATE INDEX IF NOT EXISTS idx_rent_invoices_landlord_status ON rent_invoices(landlord_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_rent_invoices_tenant_status ON rent_invoices(tenant_id, status, due_date);
