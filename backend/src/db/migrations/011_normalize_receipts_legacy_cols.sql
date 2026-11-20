-- 011_normalize_receipts_legacy_cols.sql
-- Rollback note: Re-add NOT NULL if needed after backfilling.
-- Makes legacy Prisma receipts columns nullable and backfills receipt_number.

ALTER TABLE receipts
  ALTER COLUMN payment_id DROP NOT NULL,
  ALTER COLUMN number DROP NOT NULL;

UPDATE receipts SET receipt_number = COALESCE(receipt_number, number) WHERE receipt_number IS NULL;

