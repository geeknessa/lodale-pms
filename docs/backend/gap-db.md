# Lodale Database Gap Analysis (`gap-db.md`)

Audited against `docs/Lodale_Backend_and_Database_Specification.md` (§4, §5, §7, §8, §9, §11) using full live introspection of `lodale_it` (18 applied migrations `000`–`017`, 92 tables, 53 enums, 13 triggers) and `lodale_dev` (14 applied `000`–`013`, 90 tables, 0 business rows).

## Summary Totals
- **Net-new tables required (Stages 1–6):** **24**
- **Existing tables requiring additive columns/constraints:** **28**
- **Legacy `NUMERIC` money columns to preserve during expand & contract later:** **14** across 8 tables (`leases`, `maintenance_requests`, `payout_accounts`, `properties`, `property_units`, `rent_invoices`, `rent_payments`, `users`)
- **Missing `updated_at` triggers:** ~35 mutable tables currently lack an `updated_at` trigger (only 11 tables have `trg_*_updated_at`)
- **Missing append-only triggers:** `application_events`, `lease_versions`, `lease_signatures`, `receipts` (note: `audit_logs` and `platform_fee_ledger` already have append-only triggers)

---

## 1. Missing Tables (24 net-new)
- **Stage 1 (Foundations — 7 tables):** `admin_profiles`, `email_verifications`, `used_identity_tokens` (currently volatile in-memory `Set`!), `landlord_rent_rules`, `invoice_branding`, `notification_deliveries`, `scheduled_jobs`, `platform_settings_versions` (8 tables total).
- **Stage 2 (Properties & Listings — 1 table):** `file_hashes` (SHA-256 reused-photo detection across landlords).
- **Stage 3 (Applications, Leases & Documents — 10 tables):** `application_documents`, `application_events`, `application_notes`, `info_requests`, `guarantor_requests`, `recommendations`, `lease_versions`, `lease_change_requests`, `lease_signatures`, `lease_addenda`, `move_in_checklists`, `deposit_settlements` (12 tables total; `move_out_deductions` exists as legacy).
- **Stage 4 (Billing & Payments — 4 tables):** `payment_invoices`, `disputes`, `payouts`, `reconciliation_runs`.
- **Stage 5 (Maintenance, Chat, Managers, Reviews — 5 tables):** `maintenance_media`, `chat_participants`, `chat_reports`, `manager_activity`, `scores`.
- **Stage 6 (Admin — 1 table):** `saved_replies`.

*(Note: `chat_attachments` was added in migration `017` — extend if needed for `file_id` FK to `files`.)*

---

## 2. Critical Column, Constraint & Trigger Gaps on Existing Tables

1. **`users`**:
   - Missing columns: `suspended_until TIMESTAMPTZ`, `suspend_reason TEXT`, `last_login_at TIMESTAMPTZ`, `photo_file_id UUID REFERENCES files(id)`.
   - Missing constraint: unique partial index `UNIQUE (nin_hash, primary_role) WHERE nin_hash IS NOT NULL AND deleted_at IS NULL` (one NIN per role).
2. **`refresh_tokens`**:
   - Ensure `replaced_by UUID`, `ip TEXT`, `user_agent_hash TEXT`, indexes on `(family_id)` and `(token_hash)`.
3. **`files`**:
   - Verify `owner_id`, `purpose`, `storage_key` (unique), `original_name`, `mime`, `size_bytes`, `sha256`, `visibility` (`public|private`), `scan_status`, `deleted_at`, index `(deleted_at, created_at)` for orphan/purge jobs.
4. **`audit_logs`**:
   - Already append-only (`trg_audit_logs_no_update`); add `actor_type VARCHAR(20)`, `target_type VARCHAR(60)`, `target_id TEXT`, `outcome VARCHAR(20) DEFAULT 'success'`, `user_agent_hash TEXT`.
5. **`notifications`**:
   - Add `event_key VARCHAR(80)`, `dedupe_key VARCHAR(160)`, `read_at TIMESTAMPTZ`, `deleted_at TIMESTAMPTZ`, plus index `(user_id, dedupe_key, created_at DESC)` and `(user_id, resolved_at, seen_at)` for unread-counts performance.
6. **`notification_preferences`**:
   - Add `quiet_hours_start VARCHAR(5) DEFAULT '21:00'`, `quiet_hours_end VARCHAR(5) DEFAULT '07:00'`, `chat_digest BOOLEAN DEFAULT TRUE`, `sound BOOLEAN DEFAULT TRUE`.
7. **`properties` & `property_units` & `listings`**:
   - `property_units`: enforce `payment_plan` non-null check (`annual|bi_annual|quarterly|monthly`), `service_charge_kobo BIGINT CHECK (>= 0)`, `caution_deposit_kobo BIGINT CHECK (>= 0)`, `occupancy VARCHAR(20) DEFAULT 'vacant'`.
   - `property_images`: add `file_id UUID REFERENCES files(id)`, `position INT`, `is_cover BOOLEAN`, partial unique index `(property_id) WHERE is_cover = TRUE`.
   - `listings`: add full-text search GIN index (`to_tsvector('english', ...)`), align status CHECK (`draft, in_review, live, paused, rejected, changes_requested, rented, archived`), `submitted_at`, `live_at`, `decision_reason`, `featured`.
8. **`property_applications` & `viewings`**:
   - `property_applications`: add `listing_id`, `form JSONB`, `under_review_at`, `offer_extended BOOLEAN DEFAULT FALSE`, `closed_reason TEXT`, partial unique index enforcing max 1 active application per `(tenant_id, unit_id)`.
   - `viewings`: add `proposed_slots JSONB`, `confirmed_slot TIMESTAMPTZ`, `property_id UUID`, `unit_id UUID`.
9. **`tenancies` & `leases`**:
   - `tenancies`: ensure partial unique index enforcing max 1 active tenancy per `unit_id`, plus `application_id`, `payment_plan`, `annual_rent_kobo`, `service_charge_kobo`, `caution_deposit_kobo`, `move_out_requested_at`.
   - `leases`: add `tenancy_id`, `agreement_number` (unique `LDL-TA-YYYY-NNNNN`), `verification_code` (unique), `current_version_id`, `template_version`, `locked_at`, `fully_signed_at`, `executed_pdf_file_id`, `executed_sha256`.
10. **`rent_invoices`, `payment_transactions`, `receipts`, `webhook_events`**:
    - `rent_invoices`: ensure `tenancy_id`, `period_key`, `type`, `total_kobo BIGINT CHECK (>= 0)`, unique partial `(lease_id, period_key, type)` for idempotent generation.
    - `payment_transactions`: ensure `access_code`, `authorization_url`, `initiated_at`, `failure_reason`, `needs_review_reason`, status check including `initiated|pending|successful|failed|needs_review|refunded|expired`.
    - `receipts`: ensure `pdf_file_id`, `pdf_sha256`, `reversal_of UUID REFERENCES receipts(id)`, append-only trigger preventing UPDATE/DELETE on issued receipts (except initial `pdf_file_id`/`pdf_sha256` fill).
    - `webhook_events`: ensure `signature_valid BOOLEAN`, `status VARCHAR(20)`, `error TEXT`.
11. **`maintenance_requests`, `chat_messages`, `support_messages`, `ratings`**:
    - `maintenance_requests`: ensure `tenancy_id`, `cost_kobo BIGINT`, `cost_approval VARCHAR(20)`, `assignee_user_id`, `vendor_name`, `reopened_at`.
    - `chat_messages`: add `thread_id UUID`, `deleted_at TIMESTAMPTZ`.
    - `support_messages`: add `internal BOOLEAN NOT NULL DEFAULT FALSE`.
    - `ratings`: add `tenancy_id`, `reviewer_role`, `ratings_json JSONB`, `status VARCHAR(20)` (`pending_both|published|hidden`), `published_at`.

---

## 3. Type & Legacy Column Audit (Expand & Contract Plan)

- **Legacy `NUMERIC` money columns (14 columns — keep until final contract migration, backfill `*_kobo BIGINT CHECK (>= 0)` everywhere):**
  - `leases`: `rent_amount`, `security_deposit`
  - `maintenance_requests`: `actual_cost`, `estimated_cost`
  - `payout_accounts`: `percentage_charge` (rate, not currency — fine as numeric/bps)
  - `properties`: `rent_amount`, `restoration_fee_amount`
  - `property_units`: `rent_amount`
  - `rent_invoices`: `amount`, `subtotal`, `lodale_fee`, `grand_total`
  - `rent_payments`: `amount`
  - `users`: `restoration_fee_amount`
- **Legacy `TEXT`/`VARCHAR` ID columns:** Only external provider IDs (`webhook_events.event_id`, `payment_events.event_id`, `virtual_accounts.paystack_dva_id`, `landlord_profiles.tax_id`), polymorphic IDs (`audit_logs.entity_id`, `notifications.reference_id`, `notifications.entity_id`), and `landlord_fee_acknowledgements.session_id` / `_prisma_migrations.id`. All primary keys and FK IDs are already native `UUID`.
- **Missing FK & Query Indexes:** Audit and add indexes in Stages 1–7 for every new FK, cursor-pagination sort key `(created_at DESC, id DESC)`, search FTS GIN index, and admin filter columns (`audit_logs(created_at DESC)`, `payment_transactions(status, created_at DESC)`, `notifications(recipient_id/user_id, created_at DESC)`).
