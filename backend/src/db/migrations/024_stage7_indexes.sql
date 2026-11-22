-- 024_stage7_indexes.sql
-- Stage 7.2 Performance indexes for the 10 heaviest read queries (search, dashboards, finance, notifications, chat, admin tables).

CREATE INDEX IF NOT EXISTS idx_properties_live_state_type
  ON properties(state, property_type, created_at DESC)
  WHERE deleted_at IS NULL AND LOWER(COALESCE(status,'')) IN ('live','approved','active_vacant','active');

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_cat
  ON notifications(user_id, category, created_at DESC)
  WHERE is_read = FALSE AND resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_payment_txns_landlord_status_created
  ON payment_transactions(landlord_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_txns_tenant_created
  ON payment_transactions(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rent_invoices_lease_due
  ON rent_invoices(lease_id, due_date ASC);

CREATE INDEX IF NOT EXISTS idx_maintenance_prop_status_created
  ON maintenance_requests(property_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs(actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_receipts_landlord_paid
  ON receipts(landlord_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS idx_leases_landlord_status
  ON leases(landlord_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_leases_tenant_status
  ON leases(tenant_id, status)
  WHERE deleted_at IS NULL;
