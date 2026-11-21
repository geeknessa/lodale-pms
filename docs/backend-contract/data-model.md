# Lodale Data Model & Schema Comparison

> **Sources:** `lodale-web/src/lib/demoStore/seed.js`, `lodale-web/src/lib/demoStore/selectors.js`, `database/schema.sql`, `database/MISMATCH_REPORT.md`.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--o| landlord_profiles : has
  users ||--o| tenant_profiles : has
  users ||--o{ properties : owns
  users ||--o{ manager_access : delegates
  properties ||--o{ property_blocks : contains
  properties ||--o{ property_units : has_units
  properties ||--o{ property_applications : receives
  users ||--o{ property_applications : submits
  property_applications ||--o| leases : produces
  leases ||--o{ rent_invoices : schedules
  rent_invoices ||--o{ rent_payments : settled_by
  rent_payments ||--o| receipts : issues
  leases ||--o{ maintenance_requests : covers
  leases ||--o{ ratings : reviewed_under
  users ||--o{ payout_accounts : configures
  users ||--o{ audit_logs : performs
```

---

## 2. Demo Store Entities & Target Field Definitions

### 2.1 `users`
- **Fields:** `id` (UUID/TEXT PK), `first_name` (string, req), `last_name` (string, req), `email` (string unique, req), `password_hash` (string, req for password auth), `phone_number` (string, opt), `primary_role` (enum: `tenant | landlord | manager | admin`, req), `id_verification_status` (enum: `unverified | pending | verified`, default `unverified`), `nin_hash` (string, opt — HMAC/hash for duplicate NIN detection only; never return raw NIN), `account_status` (enum: `active | suspended | deactivated | pending_restoration_fee`, default `active`), `avatar_url` (text, opt), `two_factor_enabled` (bool, default `false`), `deleted_at` (timestamptz, opt), `created_at` (timestamptz, req).

### 2.2 `landlord_profiles` & `tenant_profiles`
- **`landlord_profiles`:** `user_id` (PK/FK -> `users.id`), `business_name`, `business_type`, `tax_id`, `bio`, `address`, `location`, `postal_code`, `paystack_subaccount_code`, `payout_bank_code`, `payout_bank_name`, `payout_account_number`, `payout_account_name`.
- **`tenant_profiles`:** `user_id` (PK/FK -> `users.id`), `date_of_birth`, `nationality`, `occupation`, `employer_name`, `employment_status`, `monthly_income_kobo` (bigint), `marital_status`, `number_of_dependants` (smallint), `guarantor_name`, `guarantor_phone`, `guarantor_email`, `guarantor_relationship`, `emergency_contact_name`, `emergency_contact_phone`, `preferred_move_in_date`, `max_budget_kobo` (bigint).

### 2.3 `properties`, `property_blocks`, `property_units`
- **`properties`:** `id` (PK), `landlord_id` (FK -> `users.id`), `title` (req), `slug` (unique), `description`, `property_type` (`apartment | duplex | terrace | bungalow | studio | commercial`), `address_line1`, `area`, `lga`, `city` (req), `state` (req), `latitude`, `longitude`, `status` (enum: `draft | pending_review | approved | live | paused | rejected | rented | suspended | deleted`), `approval_type` (`auto | manual`), `verification_score` (numeric), `risk_level` (`low | medium | high`), `cover_image`, `images` (jsonb/text[]), `amenities` (text[]), `ownership_doc_url`, `ownership_doc_type`, `house_rules` (text), `minimum_income_kobo` (bigint), `requires_guarantor` (bool), `is_featured` (bool), `deleted_at` (timestamptz), `created_at`, `updated_at`.
- **`property_blocks`:** `id`, `property_id`, `name`, `description`.
- **`property_units`:** `id`, `property_id` (FK), `block_id` (FK, opt), `unit_name` (req), `bedrooms` (smallint), `bathrooms` (smallint), `annual_rent_kobo` (bigint, req), `payment_plan` (enum: `annual | bi-annual | quarterly | monthly`, req), `status` (`vacant | occupied | reserved | maintenance`), `images` (jsonb), `updated_at`.

### 2.4 `saved_properties` & `saved_searches`
- **`saved_properties`:** `(user_id, property_id)` PK, `note` (text), `price_alert` (bool), `created_at`.
- **`saved_searches`:** `id`, `user_id` (FK), `name`, `filters` (jsonb), `alerts_enabled` (bool), `channels` (text[] e.g. `['in_app','email']`), `frequency` (`instant | daily | weekly`), `paused_at` (timestamptz — auto-paused after 60 days), `created_at`. (Enforce max 10 active per user).

### 2.5 `property_applications` & `application_drafts`
- **`property_applications`:** `id`, `property_id` (FK), `unit_id` (FK, opt), `tenant_id` (FK), `status` (enum: `pending | under_review | shortlisted | approved | rejected | withdrawn`), `notes`, `rejection_reason`, `occupants` (jsonb), `rental_history` (jsonb), `guarantor_confirmation_status` (`none | sent | confirmed`), `approved_at` (timestamptz), `offer_expires_at` (timestamptz — `approved_at + 72 hours`), `created_at`, `updated_at`.
- **`application_drafts`:** `id`, `tenant_id`, `property_id`, `payload` (jsonb), `updated_at`.

### 2.6 `leases`
- **`leases`:** `id`, `property_id`, `unit_id`, `tenant_id`, `landlord_id`, `application_id` (unique FK), `start_date` (date, req), `end_date` (date, req), `annual_rent_kobo` (bigint, req), `payment_plan` (enum: `annual | bi-annual | quarterly | monthly`), `security_deposit_kobo` (bigint), `custom_clauses`, `include_pets`, `include_smoking`, `include_late_fee`, `status` (enum: `draft | sent | active | signed | ended | terminated`), `tenant_signed_at`, `landlord_signed_at`, `tenant_signature_ip`, `landlord_signature_ip`, `addendums` (jsonb), `move_out_requested_at`, `move_out_date`, `move_out_reason`.

### 2.7 `rent_invoices`, `invoice_lines`, `rent_payments`, `receipts`, `payment_transactions`, `platform_fee_ledger`, `landlord_fee_acknowledgements`
- **`rent_invoices`:** `id`, `invoice_number` (unique), `lease_id`, `property_id`, `unit_id`, `tenant_id`, `landlord_id`, `invoice_type` (`rent | service_charge | deposit | late_fee | other`), `subtotal_kobo` (bigint), `lodale_fee_kobo` (bigint), `amount_kobo` (bigint), `paid_amount_kobo` (bigint, default `0`), `due_date` (date, req), `issue_date` (date), `status` (enum: `draft | sent | unpaid | part-paid | paid | overdue | void | disputed`), `items` (jsonb), `notes`, `void_reason`, `dispute_reason`, `paid_at`, `created_at`.
- **`invoice_lines`:** `id`, `invoice_id` (FK -> `rent_invoices.id` ON DELETE CASCADE), `line_type` (`rent | service_charge | deposit | late_fee | other`), `description`, `amount_kobo` (bigint >= 0), `sort_order`, `created_at`.
- **`payment_transactions` (Paystack):** `id`, `reference` (unique), `tenant_id`, `landlord_id`, `invoice_ids` (text[]), `amount_kobo` (bigint), `platform_fee_bps` (int, default `300`), `fee_basis_kobo` (bigint), `platform_fee_kobo` (bigint), `landlord_net_kobo` (bigint, `CHECK (landlord_net_kobo = amount_kobo - platform_fee_kobo)`), `fee_settings_version` (int), `paystack_fee_bearer` (`account | subaccount`), `paystack_fee_kobo` (bigint), `fee_below_processing_cost` (bool), `split_skipped` (bool), `channel` (`card | bank_transfer | ussd | dedicated_account`), `provider` (`paystack`), `provider_ref`, `authorization_url`, `access_code`, `status` (enum: `pending | success | failed | abandoned | refunded | needs_review`), `failure_reason`, `raw_webhook_payload` (jsonb), `created_at`, `verified_at`.
- **`rent_payments` & `receipts`:** `id`, `receipt_number` (sequential unique e.g. `RCP-2026-0001`), `verification_code` (unique short code for `/verify/:code`), `invoice_id` (FK), `transaction_id` (FK, opt), `amount_kobo` (bigint), `platform_fee_bps` (int), `platform_fee_kobo` (bigint), `landlord_net_kobo` (bigint), `payment_method`, `recorded_by` (FK -> `users.id`), `confirmation_status` (`confirmed`), `paid_at` (timestamptz).
- **`platform_fee_ledger` (append-only):** `id`, `payment_id` (FK -> `payment_transactions.id`), `landlord_id` (FK -> `users.id`), `fee_kobo` (bigint >= 0), `status` (`earned | reversed`), `created_at`, `reversed_at`, `reason`. Protected by `trg_platform_fee_ledger_no_mutation`.
- **`landlord_fee_acknowledgements`:** `id`, `user_id` (FK -> `users.id`), `session_id` (text), `fee_version` (int), `fee_bps` (int), `accepted_at` (timestamptz), `ip`, `user_agent_hash`, `disclosure_text_hash`.

### 2.8 `maintenance_requests`, `maintenance_comments`, `recurring_services`
- **`maintenance_requests`:** `id`, `property_id`, `unit_id`, `lease_id`, `tenant_id`, `reported_by`, `title`, `description`, `category` (`plumbing | electrical | generator | borehole | roofing | security | other`), `priority` (`low | medium | high | urgent | emergency`), `status` (`pending | acknowledged | assigned | in_progress | resolved`), `assignee`, `estimated_cost_kobo` (bigint), `actual_cost_kobo` (bigint), `attachments` (jsonb), `resolved_at`, `created_at`, `updated_at`.
- **`maintenance_comments`:** `id`, `request_id` (FK), `author_id` (FK), `body`, `created_at`.
- **`recurring_services`:** `id`, `property_id`, `landlord_id`, `title`, `category`, `cadence`, `next_due_date`, `paused` (bool).

### 2.9 `chat_messages`, `support_messages`, `notifications`, `property_inspections`, `ratings`
- **`chat_messages`:** `id`, `sender_id`, `receiver_id`, `property_id`, `message`, `attachments` (jsonb), `is_read`, `created_at`.
- **`support_messages`:** `id`, `user_id`, `sender_role`, `message`, `status` (`open | pending | resolved`), `priority` (`normal | high`), `assignee_id`, `is_read`, `created_at`.
- **`notifications`:** `id`, `user_id`, `title`, `message`, `type`, `reference_type`, `reference_id`, `is_read`, `created_at`.
- **`property_inspections`:** `id`, `application_id`, `property_id`, `tenant_id`, `landlord_id`, `date`, `time`, `location`, `notes`, `status` (`Scheduled | Completed | Cancelled`).
- **`ratings`:** `id`, `rater_id`, `ratee_id`, `rating_type` (`landlord_rates_tenant | tenant_rates_landlord`), `property_id`, `lease_id`, `rating` (numeric 1.0–5.0), `comment`, `reply_text`, `is_hidden` (bool), `flagged_reason`, `reveal_at` (timestamptz — double-blind release after both rate or 14 days).

### 2.10 `manager_access`, `manager_approvals`, `invitations`, `documents`
- **`manager_access`:** `id`, `landlord_id`, `manager_id`, `property_ids` (text[]), `permissions` (jsonb), `cost_limit_kobo` (bigint), `exclusive` (bool), `status` (`invited | active | suspended`), `created_at`.
- **`manager_approvals`:** `id`, `manager_id`, `landlord_id`, `perm_key`, `target`, `note`, `status` (`pending | approved_once | granted | declined`), `responded_at`.
- **`invitations`:** `id`, `token` (unique), `inviter_id`, `email`, `role` (`manager | tenant`), `payload` (jsonb), `status` (`pending | accepted | declined | expired`), `expires_at`.
- **`documents`:** `id`, `owner_id`, `property_id`, `lease_id`, `name`, `category`, `file_url`, `shared_with_tenant` (bool), `reuse_in_applications` (bool), `deleted_at`.

### 2.11 Admin & Compliance Entities
- **`verification_requests`:** `id`, `user_id`, `type` (`alternative_id | name_correction`), `document_type`, `document_url`, `returned_name`, `requested_name`, `reason`, `status` (`pending | approved | rejected`), `reviewer_id`, `review_note`, `submitted_at`, `reviewed_at`.
- **`audit_logs` (append-only):** `id`, `actor_id`, `actor_name`, `actor_role`, `action`, `target`, `reason`, `before_state` (jsonb), `after_state` (jsonb), `ip_address`, `user_agent`, `created_at`.
- **`platform_settings`:** `section` (PK: `autoApproval | verification | paymentPartner | fees | notifications | legal | adminRoles`), `current_value` (jsonb), `versions` (jsonb), `updated_at`.
- **`nin_lookup_logs`:** `id`, `nin_hash`, `device_or_ip`, `user_id`, `success`, `created_at` (for 3/day rate limit).

---

## 3. Server-Computed Derived Values (`selectors.js`)
Never trust client-computed financial or KPI totals; the server computes:
1. **Tenant Balance:** `SUM(amount_kobo - paid_amount_kobo)` across non-void invoices for `tenant_id`.
2. **Overdue State:** `status != 'paid' AND status != 'void' AND due_date < CURRENT_DATE`.
3. **Next Rent Due:** Earliest unpaid/scheduled invoice with `due_date >= CURRENT_DATE` (after any overdue invoices).
4. **Lease Progress:** `daysLeft = MAX(0, end_date - CURRENT_DATE)`, `pctElapsed = CLAMP((CURRENT_DATE - start_date) / (end_date - start_date) * 100, 0, 100)`, `canRenew = daysLeft <= 90`.
5. **Landlord / Manager KPIs (scoped by `property_ids` when `X-Acting-For` is active):**
   - `totalProperties`, `totalUnits`, `occupiedUnits`, `occupancyPct = ROUND(occupiedUnits / totalUnits * 100)`.
   - `collectedThisMonthKobo`, `totalCollectedKobo`, `outstandingKobo`, `collectionRatePct`.
   - `needsAttentionCount` (overdue invoices + pending applications + urgent/open maintenance + leases expiring <= 60d).
6. **Admin KPIs:** `totalUsers`, `pendingIdReviews` (pending `alternative_id` + `name_correction`), `liveListings`, `pendingListings`, `flaggedListings`, `openSupportThreads`, `volumeKobo`.

---

## 4. Differences vs `database/schema.sql` & Migration Plan

From `database/schema.sql` and `database/MISMATCH_REPORT.md`:
1. **Duplicate / mismatched ID types:** Existing live Prisma DB has `TEXT` IDs on 9 core tables while `schema.sql` used `TEXT` with `gen_random_uuid()::text` defaults as a workaround; target schema standardizes new tables on `UUID` (or keeps `TEXT` FKs on legacy tables during phased migration).
2. **Money precision (`NUMERIC(20,2)` vs `BIGINT` kobo):** `schema.sql` stores Naira decimals (`NUMERIC(20,2)`). Target contract standardizes on **`BIGINT` kobo** (`amount * 100`) to match Paystack and eliminate floating-point drift.
3. **Duplicate `role` vs `primary_role`:** Prisma DB created `users.role` (`NOT NULL`), while JS backend reads `users.primary_role`. Migration must sync `primary_role = COALESCE(primary_role, role)` and deprecate `users.role`.
4. **Missing tables in `schema.sql` (22+):** `saved_properties` (exists in code/DB mismatch, absent in `schema.sql`), `payment_transactions`, `receipts`, `payout_accounts`, `webhook_events`, `manager_access`, `manager_approvals`, `invitations`, `saved_searches`, `application_drafts`, `maintenance_comments`, `recurring_services`, `documents`, `verification_requests`, `audit_logs`, `platform_settings`, `nin_lookup_logs`.
5. **Missing columns on existing tables:** `rent_invoices.paid_amount_kobo`, `rent_invoices.invoice_type`, `property_applications.offer_expires_at`, `properties.deleted_at`, `leases.payment_plan`, `ratings.reply_text`, `ratings.is_hidden`.

### Zero-Downtime Migration Plan
1. **Stage A (Additive):** Add new `_kobo` `BIGINT` columns, `deleted_at` timestamps, and all missing tables (`payment_transactions`, `receipts`, `manager_access`, `audit_logs`, `verification_requests`, `platform_settings`) without dropping existing columns.
2. **Stage B (Backfill):** Run idempotent SQL backfill (`UPDATE rent_invoices SET amount_kobo = ROUND(amount * 100), paid_amount_kobo = ...`; sync `users.primary_role`).
3. **Stage C (Dual-Read / Cutover):** Update controllers to read/write `_kobo` columns and compute Naira equivalents in API responses where legacy UI still expects Naira, then drop deprecated columns in a later release.

