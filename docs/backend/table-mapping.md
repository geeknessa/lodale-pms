# Lodale Database Table Mapping (`table-mapping.md`)

Maps all **88** tables specified in `docs/Lodale_Backend_and_Database_Specification.md` (§4.1–§4.12) to the **92** tables currently present in `lodale_it` (migrations `000`–`017`) / `lodale_dev` (`000`–`013`).

## Summary
- **Spec tables total:** 88
- **Exact table-name matches:** 46 (most require additive columns/constraints/indexes)
- **Existing equivalent table (different name):** 18
- **Net-new tables to create in Stages 1–6:** 24

---

## 4.1 Identity & Access (11 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `users` | `users` | Exists (extend) | Has `primary_role`, `nin_hash`, `nin_last4`, `verified_full_name`, `name_locked_at`, `id_verification_status`, `consent_accepted_at`, `over_18_confirmed_at`, `two_factor_enabled`, `two_factor_secret_enc`, `account_status`, `deleted_at`, `admin_role_level`, `settings_json`. Add `suspended_until`, `suspend_reason`, `last_login_at`, `photo_file_id`, unique partial `(nin_hash, primary_role)` index. |
| `admin_profiles` | *(none; `users.admin_role_level` only)* | **Missing (create Stage 1)** | Create `admin_profiles(user_id, admin_role, invited_by, created_at, updated_at)`. |
| `refresh_tokens` | `refresh_tokens` | Exists (extend) | Check `replaced_by`, `ip`, `user_agent_hash`, indexes `(family_id)` and `(token_hash)`. |
| `password_reset_tokens` | `password_reset_tokens` | Exists (verify) | Verify `token_hash`, `expires_at`, `used_at`, FK index. |
| `email_verifications` | `purpose_tokens` (generic) | **Missing dedicated (create Stage 1)** | Create `email_verifications(id, user_id, token_hash, expires_at, used_at, created_at)`. |
| `phone_otps` | `otp_verifications` | Exists (different name) | Map to `otp_verifications` (or add `phone_otps` view/table if columns missing; verify `code_hash`, `attempts`, `expires_at`). |
| `nin_lookup_logs` | `nin_lookup_logs` | Exists (extend) | Verify `device_hash`, `ip_hash`, `nin_hash`, `user_id`, `result`, `cost_kobo`, indexes. |
| `used_identity_tokens` | *(none; in-memory Set only!)* | **Missing (create Stage 1)** | Critical bug: currently in-memory `Set` lost on restart. Create `used_identity_tokens(jti PRIMARY KEY, used_at)`. |
| `verification_requests` | `verification_requests` (+ `verification_cases`) | Exists (extend) | Add `document_file_id`, `document_kind`, standardize `status` CHECK (`pending, approved, rejected`). |
| `invite_tokens` | `invite_tokens` | Exists (extend) | Verify `type` (`manager, tenant, admin`), `token_hash`, `email`, `phone`, `inviter_id`, `landlord_id`, `payload`, `expires_at`, `used_at`, `declined_at`, `status`. |
| `fee_acknowledgements` | `landlord_fee_acknowledgements` | Exists (different name) | Map `fee_acknowledgements` → `landlord_fee_acknowledgements`; verify index `(user_id, session_id, fee_version)`. |

## 4.2 Profiles, Payouts & Per-User Settings (6 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `landlord_profiles` | `landlord_profiles` | Exists (extend) | Add `approx_properties`, `display_name` if absent. |
| `tenant_profiles` | `tenant_profiles` | Exists (extend) | Add `monthly_income_kobo BIGINT`. |
| `payout_accounts` | `payout_accounts` | Exists (extend) | Ensure `account_last4`, `verified_at`, unique active per landlord; never store full account number. |
| `landlord_rent_rules` | *(none; stored in `users.settings_json`)* | **Missing (create Stage 1/4)** | Create `landlord_rent_rules(landlord_id PK/FK, due_day, grace_days, late_fee_type, late_fee_value, created_at, updated_at)`. |
| `invoice_branding` | *(none; stored in `users.settings_json`)* | **Missing (create Stage 1/4)** | Create `invoice_branding(landlord_id PK/FK, logo_file_id, signature_file_id, footer_text, created_at, updated_at)`. |
| `notification_preferences` | `notification_preferences` | Exists (extend) | Add `quiet_hours_start`, `quiet_hours_end`, `chat_digest`, `sound` columns alongside `channels`/`events`. |

## 4.3 Properties & Listings (11 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `properties` | `properties` | Exists (extend) | Add `lga`, `area`, `lat`, `lng` check; keep legacy `rent_amount` until final contract migration. |
| `units` | `property_units` (+ legacy `units`) | Exists (extend) | `property_units` is active table; ensure `annual_rent_kobo`, `payment_plan` (required), `service_charge_kobo`, `caution_deposit_kobo`, `occupancy` (`vacant|occupied`). |
| `property_amenities` | `property_amenities` | Exists (verify) | Verify FK index and amenity values. |
| `property_images` | `property_images` (+ legacy `property_photos`) | Exists (extend) | Add `file_id UUID REFERENCES files(id)`, `position`, `is_cover`, partial unique cover index. |
| `listings` | `listings` | Exists (extend) | Currently legacy Prisma table; add/align `unit_id`, `property_id`, `landlord_id`, `status`, `submitted_at`, `live_at`, `decision_reason`, `featured`, FTS index. |
| `listing_screenings` | `listing_screenings` | Exists (verify) | Verify `listing_id`/`property_id`, `decision`, `reasons`, `rules_version`, `created_at`. |
| `listing_reports` | `reports` | Exists (different name) | Map or create `listing_reports(id, listing_id, reporter_id, reason, status, created_at, updated_at)`. |
| `file_hashes` | *(none)* | **Missing (create Stage 2)** | Create `file_hashes(id, sha256, file_id, listing_id, property_id, landlord_id, created_at)` with index on `sha256`. |
| `favourites` | `saved_properties` (+ `saved_listings`) | Exists (different name) | `saved_properties` is active; ensure `listing_id`, `note`, `price_alert`, `price_at_save_kobo`, unique `(tenant_id, property_id/listing_id)`. |
| `saved_searches` | `saved_searches` | Exists (extend) | Ensure `channels`, `frequency`, `paused_at`, `last_activity_at`, `last_checked_at`. |
| `saved_search_matches` | `saved_search_matches` | Exists (verify) | Verify unique `(saved_search_id, listing_id/property_id)` & `notified_at`. |

## 4.4 Applications (8 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `viewing_requests` | `viewings` (+ `property_inspections`) | Exists (different name) | Extend `viewings` with `proposed_slots jsonb`, `confirmed_slot`, `property_id`, `unit_id`. |
| `applications` | `property_applications` (+ legacy `applications`) | Exists (different name) | `property_applications` is active; extend with `listing_id`, `form jsonb`, `submitted_at`, `under_review_at`, `offer_sent_at`, `offer_expires_at`, `offer_extended`, `decided_by`, `decision_reason`, `closed_reason`, partial unique index for active app per tenant+unit. |
| `application_documents` | *(none)* | **Missing (create Stage 3)** | Create `application_documents(id, application_id, file_id, kind, created_at)`. |
| `application_events` | *(none)* | **Missing (create Stage 3)** | Create append-only `application_events(id, application_id, actor_id, type, data jsonb, created_at)`. |
| `application_notes` | *(none)* | **Missing (create Stage 3)** | Create `application_notes(id, application_id, author_id, body, created_at)`. |
| `info_requests` | *(none)* | **Missing (create Stage 3)** | Create `info_requests(id, application_id, requested_by, checklist jsonb, response jsonb, status, answered_at, created_at, updated_at)`. |
| `guarantor_requests` | *(none; columns on `property_applications`)* | **Missing (create Stage 3)** | Create `guarantor_requests(id, application_id, name, email, phone, token_hash, status, expires_at, reminded_at, confirmed_at, identity_ref, consent_at, signature_name, created_at, updated_at)`. |
| `recommendations` | *(none; columns on `applications`)* | **Missing (create Stage 3)** | Create `recommendations(id, application_id, manager_id, note, status, decided_by, decided_at, created_at, updated_at)`. |

## 4.5 Tenancies, Leases & Documents (10 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `tenancies` | `tenancies` | Exists (extend) | Extend with `application_id`, `payment_plan`, `annual_rent_kobo`, `service_charge_kobo`, `caution_deposit_kobo`, `move_out_requested_at`, partial unique active tenancy per unit. |
| `leases` | `leases` | Exists (extend) | Add `tenancy_id`, `agreement_number` (unique), `verification_code` (unique), `current_version_id`, `template_version`, `locked_at`, `fully_signed_at`, `executed_pdf_file_id`, `executed_sha256`. |
| `lease_versions` | *(none)* | **Missing (create Stage 3)** | Create immutable `lease_versions(id, lease_id, version_no, content jsonb, variables jsonb, change_summary, created_by, pdf_file_id, created_at)`. |
| `lease_change_requests` | *(none)* | **Missing (create Stage 3)** | Create `lease_change_requests(id, lease_id, version_id, clause_id, comment, status, requested_by, resolved_in_version, created_at, updated_at)`. |
| `lease_signatures` | *(none)* | **Missing (create Stage 3)** | Create append-only `lease_signatures(id, lease_id, version_id, user_id, signer_role, method, typed_name, declaration_accepted, otp_verified, on_behalf_of_user_id, signed_at, ip, user_agent_hash)`. |
| `lease_addenda` | *(none)* | **Missing (create Stage 3)** | Create `lease_addenda(id, lease_id, content, status, pdf_file_id, proposed_by, landlord_signed_at, tenant_signed_at, created_at, updated_at)`. |
| `move_in_checklists` | *(none; JSON column on `leases`)* | **Missing (create Stage 3)** | Create `move_in_checklists(id, tenancy_id, lease_id, items jsonb, landlord_confirmed_at, tenant_confirmed_at, created_at, updated_at)`. |
| `inspections` | `property_inspections` | Exists (different name) | Extend `property_inspections` with `tenancy_id`, `type` (`move_in|move_out`), `data jsonb`, `created_by`. |
| `documents` | `documents` | Exists (extend) | Verify `owner_id`, `tenancy_id`, `landlord_id`, `kind`, `file_id`, `name`, `shared_with_tenant`, `reuse_in_applications`, `deleted_at`. |
| `deposit_settlements` | `move_out_deductions` + `move_out_records` | Exists (different name) | Create clean `deposit_settlements(id, tenancy_id, lease_id, deposit_kobo, deductions jsonb, returned_kobo, status, created_at, updated_at)`. |

## 4.6 Billing & Payments (13 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `invoices` | `rent_invoices` (+ legacy `invoices`) | Exists (different name) | `rent_invoices` is active; ensure `tenancy_id`, `number`, `type`, `period_key`, `total_kobo`/`amount_kobo`, `voided_at`, `void_reason`, `dispute_status`, unique `(lease_id/tenancy_id, period_key, type)`. |
| `invoice_lines` | `invoice_lines` | Exists (verify) | Already has `invoice_id`, `line_type`, `description`, `amount_kobo`, `fee_bearing`. |
| `payments` | `payment_transactions` (+ legacy `payments`, `rent_payments`) | Exists (different name) | `payment_transactions` is active; ensure `access_code`, `authorization_url`, `initiated_at`, `failure_reason`, `needs_review_reason`, `status` supports `initiated|pending|successful|failed|needs_review|refunded|expired`. |
| `payment_invoices` | *(none; `invoice_ids` array/single FK)* | **Missing (create Stage 4)** | Create `payment_invoices(id, payment_id, invoice_id, amount_kobo, created_at)`. |
| `receipts` | `receipts` | Exists (extend) | Ensure `pdf_file_id`, `pdf_sha256`, `reversal_of`, `gross_kobo`/`fee_kobo`/`net_kobo`. |
| `receipt_counters` | `receipt_counters` | Exists (verify) | Already exists with `(landlord_id, year, last_number)`. |
| `webhook_events` | `webhook_events` | Exists (extend) | Add `signature_valid`, `status` (`received|processed|ignored|failed`), `error`. |
| `platform_fee_ledger` | `platform_fee_ledger` | Exists (verify) | Already append-only with DB trigger `trg_platform_fee_ledger_no_mutation`. |
| `refunds` | `refund_requests` | Exists (different name) | Map `refunds` → `refund_requests`; verify `approved_by != requested_by` check, `provider_refund_id`. |
| `disputes` | *(none)* | **Missing (create Stage 4)** | Create `disputes(id, invoice_id, payment_id, raised_by, reason, status, resolved_by, resolved_at, created_at, updated_at)`. |
| `payouts` | *(none)* | **Missing (create Stage 4)** | Create `payouts(id, landlord_id, amount_kobo, status, provider_reference, settled_at, metadata jsonb, created_at, updated_at)`. |
| `reconciliation_runs` | *(none)* | **Missing (create Stage 4)** | Create `reconciliation_runs(id, started_at, finished_at, mismatches jsonb, status, created_at)`. |
| `idempotency_keys` | `idempotency_keys` | Exists (verify) | Verify `(key, user_id, route)` unique, `response jsonb`, `expires_at`. |

## 4.7 Maintenance (4 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `maintenance_requests` | `maintenance_requests` (+ legacy `repair_requests`) | Exists (extend) | Ensure `tenancy_id`, `cost_kobo`, `cost_approval`, `assignee_user_id`, `vendor_name`, `acknowledged_at`, `resolved_at`, `closed_at`, `reopened_at`, status check `new|acknowledged|assigned|in_progress|resolved|closed`. |
| `maintenance_comments` | `maintenance_comments` | Exists (verify) | Ensure `visibility` (`tenant|internal`). |
| `maintenance_media` | `repair_photos` | Exists (different name) | Create `maintenance_media(id, request_id, file_id, created_at)`. |
| `recurring_services` | `recurring_services` | Exists (verify) | Verify `property_id`, `service_type`, `interval_days`, `next_due_at`, `paused`. |

## 4.8 Chat & Support (8 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `chat_threads` | `conversations` | Exists (different name) | Extend or add `chat_threads(id, type, context_type, context_id, created_by, created_at, updated_at)`. |
| `chat_participants` | `conversation_reads` | Exists (different name) | Create `chat_participants(id, thread_id, user_id, muted, last_read_at, added_by, created_at, updated_at)`. |
| `chat_messages` | `chat_messages` (+ legacy `messages`) | Exists (extend) | Add `thread_id`, `deleted_at` while keeping `sender_id`/`receiver_id` compatibility. |
| `chat_attachments` | *(JSON column on `chat_messages`)* | **Missing (create Stage 5)** | Create `chat_attachments(id, message_id, file_id, created_at)` (note: migration `017` created `chat_attachments` — verify columns!). |
| `chat_reports` | `reports` | Exists (different name) | Create `chat_reports(id, message_id, thread_id, reporter_id, reason, status, created_at, updated_at)`. |
| `support_tickets` | `support_tickets` (+ `support_threads`) | Exists (extend) | Verify `subject`, `category`, `status`, `priority`, `assignee_id`, `urgent`. |
| `support_messages` | `support_messages` | Exists (extend) | Ensure `ticket_id`, `sender_id`, `body`, `internal boolean NOT NULL DEFAULT FALSE`. |
| `saved_replies` | *(none)* | **Missing (create Stage 6)** | Create `saved_replies(id, admin_id, title, body, created_at, updated_at)`. |

## 4.9 Managers (4 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `manager_links` | `manager_access` | Exists (different name) | Verify `landlord_id`, `manager_id`, `status`, `exclusive`, `permissions jsonb`, `cost_limit_kobo`, `invited_at`, `accepted_at`. |
| `manager_properties` | `manager_property_scopes` | Exists (different name) | Verify `(link_id/manager_access_id, property_id)` unique + FK indexes. |
| `approval_requests` | `approval_requests` (+ `manager_approvals`) | Exists (verify) | Standardize on `approval_requests` (`pending|approved_once|granted|declined`, `consumed_at`). |
| `manager_activity` | *(none)* | **Missing (create Stage 5)** | Create `manager_activity(id, link_id, action, target_type, target_id, created_at)` — actions only, never message text. |

## 4.10 Reviews & Scores (3 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `reviews` | `ratings` (+ legacy `reviews`) | Exists (extend) | Ensure `tenancy_id`/`lease_id`, `reviewer_role`, `ratings jsonb`, `would_rent_again`, `status` (`pending_both|published|hidden`), `published_at`, `reply`, `reply_at`, unique `(tenancy_id, reviewer_id)`. |
| `review_flags` | `review_flags` | Exists (verify) | Verify `review_id`, `reporter_id`, `reason`, `status`, `decision`, `moderated_by`. |
| `scores` | *(none; computed ad hoc)* | **Missing (create Stage 5)** | Create `scores(id, user_id, role, stars, summary, components jsonb, updated_at)` with unique `(user_id, role)`. |

## 4.11 Notifications & Jobs (5 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `notifications` | `notifications` | Exists (extend) | Ensure `category`, `kind` (`action|update`), `event_key`, `entity_type`, `entity_id`, `link`, `priority`, `dedupe_key`, `seen_at`, `read_at`, `resolved_at`, `snoozed_until`, `deleted_at`. |
| `notification_deliveries` | *(none)* | **Missing (create Stage 1)** | Create `notification_deliveries(id, notification_id, channel, recipient_contact, subject, body, status, sent_at, provider_id, attempts, next_retry_at, created_at, updated_at)`. |
| `notification_templates` | `notification_templates` | Exists (verify) | Verify `event_key`, `channel`, `title_template`, `body_template`, `version`. |
| `scheduled_jobs` | *(none)* | **Missing (create Stage 1)** | Create `scheduled_jobs(id, type, entity_type, entity_id, payload jsonb, due_at, status, attempts, last_error, created_at, updated_at)`. |
| `job_runs` | `job_runs` | Exists (verify) | Already exists (`job_name`, `started_at`, `finished_at`, `status`, `processed`, `error`). |

## 4.12 Admin, Files & System (5 spec tables)
| Spec Table | Existing Equivalent | Status | Notes |
|---|---|---|---|
| `audit_logs` | `audit_logs` | Exists (extend) | Append-only trigger exists (`trg_audit_logs_no_update`); add `actor_type`, `target_type`, `target_id`, `outcome`, `user_agent_hash`. |
| `platform_settings` | `platform_settings` (+ legacy `settings`) | Exists (extend) | Verify `key`, `value jsonb`, `version`, `status`, `changed_by`, `approved_by`. |
| `platform_settings_versions` | *(none; inline JSON history)* | **Missing (create Stage 1)** | Create `platform_settings_versions(id, key, version, value jsonb, changed_by, approved_by, created_at)`. |
| `files` | `files` | Exists (extend) | Verify `owner_id`, `purpose`, `storage_key`, `original_name`, `mime`, `size_bytes`, `sha256`, `visibility`, `scan_status`, `deleted_at`. |
| `schema_migrations` | `schema_migrations` | Exists (exact) | Canonical migration history table. |
