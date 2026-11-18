# Database Schema Mismatch Report

> **Generated:** 2026-11-18  
> **Database:** PostgreSQL (`DATABASE_URL` in `backend/.env`)  
> **ORM / Driver:** Raw `pg` (`Pool` in `backend/src/db/db.js`)

---

## 1. Summary

The live `lodale` PostgreSQL database currently holds **55 tables** created by the earlier Prisma (TypeScript) schema, whereas the active JavaScript backend (`backend/src/db/schema.sql`, `backend/src/db/db.js`, and `backend/src/models|controllers|routes/*.js`) expects **19 tables** (`users`, `properties`, `property_amenities`, `landlord_profiles`, `tenant_profiles`, `listing_approval_queue`, `property_applications`, `leases`, `chat_messages`, `rent_invoices`, `rent_payments`, `maintenance_requests`, `notifications`, `property_inspections`, `ratings`, `property_blocks`, `property_units`, `support_messages`, `saved_properties`).

---

## 2. Missing Tables (Needed by Code, Absent in DB — 12 Tables)

| Table | Used by |
|---|---|
| `property_amenities` | `schema.sql`, `propertyModel.js`, `adminModel.js` |
| `listing_approval_queue` | `schema.sql`, `db.js`, `adminModel.js`, `propertyModel.js`, `propertyController.js` |
| `property_applications` | `schema.sql`, `db.js`, `applicationController.js`, `leaseController.js`, `rentController.js` |
| `chat_messages` | `schema.sql`, `db.js`, `chatController.js`, `applicationController.js` |
| `rent_invoices` | `schema.sql`, `db.js`, `rentController.js`, `leaseController.js`, `applicationController.js`, `userController.js` |
| `rent_payments` | `schema.sql`, `db.js`, `rentController.js` |
| `maintenance_requests` | `schema.sql`, `db.js`, `maintenanceController.js` |
| `property_inspections` | `schema.sql`, `db.js`, `inspectionController.js`, `applicationController.js` |
| `ratings` | `schema.sql`, `db.js`, `ratingModel.js`, `ratingController.js`, `propertyModel.js` |
| `property_blocks` | `db.js`, `propertyModel.js`, `adminModel.js`, `autoApprovalService.js` |
| `property_units` | `db.js`, `propertyModel.js`, `adminModel.js`, `applicationController.js`, `autoApprovalService.js` |
| `saved_properties` | `propertyModel.js` (`INSERT`/`DELETE`/`JOIN saved_properties`), `propertyController.js` *(note: was missing from `schema.sql` too)* |

---

## 3. Missing Columns on Existing Shared Tables (99 Columns across 7 Tables)

- **`users` (10):** `phone_number`, `primary_role`, `avatar_url`, `account_status`, `deleted_at`, `deletion_reason`, `restoration_fee_amount`, `restoration_fee_status`, `restoration_fee_paid_at`, `restoration_payment_reference`
- **`properties` (35):** `slug`, `address_line1`, `property_type`, `bedrooms`, `bathrooms`, `rent_amount`, `rent_period`, `status`, `cover_image`, `ownership_doc`, `ownership_doc_url`, `ownership_doc_type`, `rules`, `images`, `is_occupied`, `tenant_name`, `tenant_contact`, `lease_start_date`, `available_from`, `deletion_reason`, `minimum_income_required`, `requires_guarantor`, `auto_approve_at`, `verification_score`, `approval_type`, `risk_level`, `verification_results`, `approved_at`, `latitude`, `longitude`, `employment_requirement`, `house_rules`, `is_deleted`, `deleted_at`, `restoration_fee_amount`, `restoration_fee_status`
- **`landlord_profiles` (14):** `business_type`, `tax_id`, `bank_name`, `bank_account_number`, `bank_account_name`, `total_properties_managed`, `years_in_business`, `professional_license`, `website_url`, `bio`, `gender`, `date_of_birth`, `location`, `postal_code`
- **`tenant_profiles` (16):** `date_of_birth`, `nationality`, `employer_name`, `monthly_income`, `marital_status`, `number_of_dependants`, `emergency_contact_name`, `emergency_contact_phone`, `emergency_contact_relationship`, `preferred_move_in_date`, `max_budget`, `gender`, `address`, `location`, `postal_code`, `bio`
- **`leases` (16):** `property_id`, `tenant_id`, `landlord_id`, `application_id`, `start_date`, `end_date`, `rent_amount`, `rent_period`, `security_deposit`, `custom_clauses`, `include_pets`, `include_smoking`, `include_late_fee`, `status`, `tenant_signature_ip`, `landlord_signature_ip`
- **`notifications` (4):** `message`, `reference_type`, `reference_id`, `is_read`
- **`support_messages` (4):** `user_id`, `sender_role`, `message`, `is_read`

---

## 4. Type Mismatches & `NOT NULL` Constraints

- **9 `UUID` vs `TEXT` mismatches:** `users.id`, `properties.id`, `properties.landlord_id`, `landlord_profiles.user_id`, `tenant_profiles.user_id`, `leases.id`, `notifications.id`, `notifications.user_id`, `support_messages.id` are `TEXT` in the live DB (from Prisma) whereas `schema.sql` declared `UUID`. All new tables and FK columns added by `001_reconcile_js_backend_schema.sql` use `TEXT` (with `DEFAULT gen_random_uuid()::text`) so foreign keys and `= $1` comparisons work cleanly without altering existing PK types.
- **Prisma `NOT NULL` columns without defaults:** Shared tables (`users`, `properties`, `landlord_profiles`, `tenant_profiles`, `leases`, `notifications`, `support_messages`) have Prisma `NOT NULL` columns without defaults (`role`, `updated_at`, `type`, `address`, `tenancy_id`, `rent_kobo`, `period`, `periods_upfront`, `terms_hash`, `letting_fee_bps`, `body`, `link`, `thread_id`, `author_id`, etc.). Migration `001` sets safe `DEFAULT` values on those columns so JS `INSERT` statements do not fail.

---

## 5. Existing DB Tables Unused by JS Backend (48 Tables)

`_prisma_migrations`, `applications`, `approval_requests`, `audit_logs`, `conversation_reads`, `conversations`, `files`, `idempotency_keys`, `invoice_lines`, `invoices`, `listing_false_alarms`, `listing_views`, `listings`, `manager_access`, `manager_property_scopes`, `messages`, `move_out_deductions`, `move_out_photos`, `move_out_records`, `nin_lookup_logs`, `payment_events`, `payments`, `payout_accounts`, `property_photos`, `purpose_tokens`, `receipts`, `refresh_tokens`, `reminder_logs`, `renewal_offers`, `renewal_prompt_logs`, `repair_events`, `repair_photos`, `repair_requests`, `reports`, `review_flags`, `reviews`, `saved_listings`, `saved_search_matches`, `saved_searches`, `settings`, `signup_attempts`, `support_threads`, `tenancies`, `units`, `verification_case_documents`, `verification_case_events`, `verification_cases`, `viewings`.  
*(Kept untouched per additive-only rule.)*

