-- 016_fix_reminder_logs_fk.sql
-- Re-points reminder_logs.invoice_id FK from legacy invoices table to rent_invoices(id)
-- so worker rent reminders and late-fee logs persist cleanly against rent_invoices.

DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'reminder_logs'
      AND c.contype = 'f'
  LOOP
    EXECUTE format('ALTER TABLE reminder_logs DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE reminder_logs
  ADD CONSTRAINT reminder_logs_rent_invoice_id_fkey
  FOREIGN KEY (invoice_id) REFERENCES rent_invoices(id) ON DELETE CASCADE;
