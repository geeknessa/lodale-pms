-- 014_platform_fee_and_disclosure.sql
-- Rollback note: Drop platform_fee_ledger, landlord_fee_acknowledgements, remove added fee columns from payment_transactions, payments, receipts, and delete 'fees' from platform_settings.

-- 1. Platform settings "fees" defaults (300 bps = 3.00%, fee_line_types = ["rent"], paystack_fee_bearer = "account")
INSERT INTO platform_settings (section, current_value, versions, updated_at)
VALUES (
  'fees',
  jsonb_build_object(
    'version', 1,
    'platform_fee_bps', 300,
    'fee_line_types', jsonb_build_array('rent'),
    'paystack_fee_bearer', 'account',
    'effective_from', NOW(),
    'disclosure_template', 'Lodale charges a {fee}% service fee on every rent payment collected through Lodale. The fee is deducted automatically before your payout. Example: on rent of ₦1,000,000, the fee is {example_fee} and you receive {example_net}.' || E'\n' || 'All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.'
  ),
  '[]'::jsonb,
  NOW()
)
ON CONFLICT (section) DO UPDATE
SET current_value = CASE
  WHEN platform_settings.current_value ? 'platform_fee_bps' THEN platform_settings.current_value
  ELSE EXCLUDED.current_value
END;

-- 2. Normalize invoice_lines to reference rent_invoices and enforce line_type in ('rent','service_charge','deposit','late_fee','other')
DROP TABLE IF EXISTS invoice_lines CASCADE;

CREATE TABLE invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES rent_invoices(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL DEFAULT 'rent',
  line_type VARCHAR(30) NOT NULL DEFAULT 'rent'
    CHECK (line_type IN ('rent', 'service_charge', 'deposit', 'late_fee', 'other')),
  description TEXT NOT NULL,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo >= 0),
  payee VARCHAR(30) DEFAULT 'landlord',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines (invoice_id, sort_order);

-- Backfill invoice_lines for any existing rent_invoices without lines
INSERT INTO invoice_lines (id, invoice_id, type, line_type, description, amount_kobo, payee, sort_order, created_at)
SELECT
  gen_random_uuid(),
  ri.id,
  CASE
    WHEN LOWER(COALESCE(ri.invoice_type, 'rent')) IN ('rent', 'service_charge', 'deposit', 'late_fee', 'other')
      THEN LOWER(COALESCE(ri.invoice_type, 'rent'))
    ELSE 'rent'
  END,
  CASE
    WHEN LOWER(COALESCE(ri.invoice_type, 'rent')) IN ('rent', 'service_charge', 'deposit', 'late_fee', 'other')
      THEN LOWER(COALESCE(ri.invoice_type, 'rent'))
    ELSE 'rent'
  END,
  COALESCE(ri.notes, 'Rent installment'),
  GREATEST(0, COALESCE(ri.amount_kobo, 0)),
  'landlord',
  0,
  COALESCE(ri.created_at, NOW())
FROM rent_invoices ri
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_lines il WHERE il.invoice_id = ri.id
);

-- 3. Add fee breakdown columns & CHECK constraints to payment_transactions and payments
ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS platform_fee_bps INTEGER NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS fee_basis_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS landlord_net_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_settings_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS paystack_fee_bearer VARCHAR(30) NOT NULL DEFAULT 'account',
  ADD COLUMN IF NOT EXISTS paystack_fee_kobo BIGINT,
  ADD COLUMN IF NOT EXISTS fee_below_processing_cost BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE payment_transactions
SET
  platform_fee_bps = COALESCE(platform_fee_bps, 300),
  fee_basis_kobo = CASE WHEN fee_basis_kobo = 0 THEN amount_kobo ELSE fee_basis_kobo END,
  platform_fee_kobo = CASE
    WHEN platform_fee_kobo > amount_kobo THEN ((amount_kobo * 300 + 5000) / 10000)
    ELSE platform_fee_kobo
  END,
  landlord_net_kobo = amount_kobo - CASE
    WHEN platform_fee_kobo > amount_kobo THEN ((amount_kobo * 300 + 5000) / 10000)
    ELSE platform_fee_kobo
  END;

ALTER TABLE payment_transactions
  DROP CONSTRAINT IF EXISTS chk_payment_txns_fee_bounds,
  ADD CONSTRAINT chk_payment_txns_fee_bounds
    CHECK (
      platform_fee_kobo >= 0
      AND platform_fee_kobo <= amount_kobo
      AND landlord_net_kobo = amount_kobo - platform_fee_kobo
      AND fee_basis_kobo >= 0
      AND platform_fee_bps >= 0
      AND platform_fee_bps <= 10000
    );

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS fee_basis_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS landlord_net_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_settings_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS paystack_fee_bearer VARCHAR(30) NOT NULL DEFAULT 'account',
  ADD COLUMN IF NOT EXISTS paystack_fee_kobo BIGINT,
  ADD COLUMN IF NOT EXISTS split_skipped BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE payments
SET
  platform_fee_bps = COALESCE(platform_fee_bps, 300),
  platform_fee_kobo = COALESCE(platform_fee_kobo, 0),
  fee_basis_kobo = COALESCE(fee_basis_kobo, amount_kobo),
  landlord_net_kobo = amount_kobo - COALESCE(platform_fee_kobo, 0);

ALTER TABLE payments
  DROP CONSTRAINT IF EXISTS chk_payments_fee_bounds,
  ADD CONSTRAINT chk_payments_fee_bounds
    CHECK (
      platform_fee_kobo >= 0
      AND platform_fee_kobo <= amount_kobo
      AND landlord_net_kobo = amount_kobo - platform_fee_kobo
    );

-- 4. Add fee breakdown columns to receipts
ALTER TABLE receipts
  ADD COLUMN IF NOT EXISTS platform_fee_bps INTEGER NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS fee_basis_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS platform_fee_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS landlord_net_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_settings_version INTEGER NOT NULL DEFAULT 1;

UPDATE receipts
SET
  fee_basis_kobo = COALESCE(NULLIF(fee_basis_kobo, 0), COALESCE(amount_kobo, 0)),
  platform_fee_kobo = CASE
    WHEN platform_fee_kobo = 0 AND COALESCE(amount_kobo, 0) > 0
      THEN ((COALESCE(amount_kobo, 0) * COALESCE(platform_fee_bps, 300) + 5000) / 10000)
    ELSE platform_fee_kobo
  END,
  landlord_net_kobo = COALESCE(amount_kobo, 0) - CASE
    WHEN platform_fee_kobo = 0 AND COALESCE(amount_kobo, 0) > 0
      THEN ((COALESCE(amount_kobo, 0) * COALESCE(platform_fee_bps, 300) + 5000) / 10000)
    ELSE platform_fee_kobo
  END
WHERE COALESCE(amount_kobo, 0) > 0;

-- 5. Append-only platform_fee_ledger
CREATE TABLE IF NOT EXISTS platform_fee_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payment_transactions(id) ON DELETE RESTRICT,
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  fee_kobo BIGINT NOT NULL CHECK (fee_kobo >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('earned', 'reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reversed_at TIMESTAMPTZ,
  reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_platform_fee_ledger_landlord ON platform_fee_ledger (landlord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_fee_ledger_payment ON platform_fee_ledger (payment_id, status);

CREATE OR REPLACE FUNCTION prevent_fee_ledger_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'platform_fee_ledger is append-only: % is forbidden. Insert a reversal row instead.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_platform_fee_ledger_no_mutation ON platform_fee_ledger;
CREATE TRIGGER trg_platform_fee_ledger_no_mutation
  BEFORE UPDATE OR DELETE ON platform_fee_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_fee_ledger_mutation();

-- 6. Server-enforced landlord_fee_acknowledgements
CREATE TABLE IF NOT EXISTS landlord_fee_acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id VARCHAR(128) NOT NULL,
  fee_version INTEGER NOT NULL,
  fee_bps INTEGER NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip VARCHAR(64),
  user_agent_hash VARCHAR(64),
  disclosure_text_hash VARCHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_landlord_fee_ack_user_session_version
  ON landlord_fee_acknowledgements (user_id, session_id, fee_version);
