# Lodale Backend and Database Specification

**Version:** Draft 1 · 21 Nov 2026
**Companion to:** `Lodale_Operating_Specification.md` (what every user sees and does).
**This document:** what the server and the database must do, in full: databases, tables, endpoints, storage, files, money, jobs, notifications, Paystack, security, tests.

**Which document wins**
- Behaviour a user can see (pages, buttons, flows, statuses, who gets notified): the **Operating Specification** wins.
- Technical detail (tables, endpoints, storage, jobs, formats): **this document** wins.
- If they conflict, write the conflict in `docs/backend/spec-questions.md`, choose the simplest option, and continue.

---


## Contents

1. Architecture
2. Databases (read this first)
3. Conventions (environment, API format, errors, roles, sessions)
4. Database tables
5. Storage and files (including where receipts and leases are stored)
6. Endpoints
7. Business rules and state machines
8. Scheduled jobs
9. Notifications
10. Paystack
11. Security
12. Testing and quality
13. Operations
14. Build order and definition of done

---

## 1. Architecture

| Part | Choice |
|---|---|
| Runtime | Node.js, Express (the existing backend in `backend/`) |
| Database | PostgreSQL 16, `pg` driver, SQL migrations (no ORM required) |
| Processes | **API** (`npm run dev` / `npm start`) and **worker** (`npm run worker`, runs scheduled jobs). Both use the same code and database |
| Payments | Paystack (test mode now, live later) behind a provider interface |
| Providers behind interfaces | Identity (NIN), Email, SMS, WhatsApp, File storage, PDF generation. Each has a **sandbox adapter** used until credentials exist |
| Real-time | Server-Sent Events at `GET /api/events`, with polling fallback (`since` parameter) |
| Time zone | All timestamps are `timestamptz` in UTC. Business rules (due dates, quiet hours, reminders) use **Africa/Lagos** |

### Folder layout (inside `backend/src`)
`routes/` (thin, validation, auth) · `controllers/` · `services/` (business logic) · `middlewares/` · `db/` (`migrations/`, `migrate.js`, `verify.js`, `pool.js`) · `jobs/` · `providers/` (`paystack`, `identity`, `email`, `sms`, `whatsapp`, `storage`) · `documents/` (PDF templates) · `utils/` (`money.js`, `fees.js`, `codes.js`, `dates.js`) · `scripts/` (admin:create, db:reset:dev, storage:purge, paystack:test-webhook).

---

## 2. Databases (read this first)

| Database | What it is | Rule |
|---|---|---|
| **`lodale_dev`** | **The app's database.** The one the running app uses while developing. Holds real data once users sign up | **This is the target of all work.** Changes only through new numbered migrations. Never wiped without a backup |
| **`lodale_it`** | A scratch database created only for automated tests. Always rebuilt from zero | Tests may create, fill and drop it. The app never uses it |
| **`lodale`** | The old database. It also contains another project's `spanr` schema | **Never touched** (no reads for the app, no writes, no drops) |
| **`lodale_test`** | An older test database | **Never touched** |
| `lodale_prod` (later) | Production | Built by running the same migrations on an empty database |

**Migration rules**
1. Migrations live only in `backend/src/db/migrations/` (the backend must run when only `backend/` is deployed). Numbered `NNN_name.sql`.
2. **An applied migration is never edited.** Every change is a new file. `docs/backend/migration-checksums.json` records the checksum of every migration; a test fails if one changes.
3. Every migration runs in a transaction, is idempotent where possible, and states its rollback note in a comment.
4. Expand and contract: add new, backfill, switch the code, drop the old one only in a later migration.
5. The server refuses to start in production when migrations are pending, or when an applied migration's checksum differs from its file. `db:status` shows the checksum state per file and exits non-zero on drift.
6. Before any migration on `lodale_dev`: take a `pg_dump` backup outside the repo, run the migration on a copy first, then apply.
7. Existing state: migrations `000` to `014` exist (baseline, reconcile, UUID conversion, identity, properties, applications and leases, billing, maintenance and chat and managers and admin, normalizations, property images, platform fee). Check `db:status` for each database before adding `015` onwards.

---

## 3. Conventions

### 3.1 Environment variables (names only; never print or commit values)
`NODE_ENV`, `PORT`, `TZ`, `LOG_LEVEL`, `DATABASE_URL`, `CORS_ORIGINS`, `FRONTEND_URL`, `API_BASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `NIN_HASH_SECRET`, `FILE_TOKEN_SECRET`, `ENCRYPTION_KEY` (for 2FA secrets), `PAYMENTS_PROVIDER` (= `paystack`), `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_DVA_ENABLED`, `IDENTITY_PROVIDER`, `IDENTITY_API_URL`, `IDENTITY_API_KEY`, `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`, `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, `WHATSAPP_PROVIDER`, `WHATSAPP_API_KEY`, `STORAGE_DRIVER` (`local` or `s3`), `STORAGE_LOCAL_PATH`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MAX_UPLOAD_MB`, `DEV_OUTBOX_ENABLED`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (used only by `admin:create`, never logged).
The server loads `backend/.env` by absolute path, validates required variables at startup, refuses to start with a clear masked message if one is missing, and prints a masked config report. `GET /api/health` returns no secrets.

### 3.2 API format
| Topic | Rule |
|---|---|
| Base | `/api`, JSON only (multipart for uploads) |
| Field names | Follow `docs/backend-contract/openapi.yaml` (the contract). Where a field is not in the contract, use `camelCase` in the API and `snake_case` in the database. Any change to the contract is written in the same commit as the code |
| **Money** | Database: integer **kobo** (`BIGINT`). API: integer kobo in fields ending `Kobo` (for example `amountKobo`). **Never floats.** One helper formats naira for display. If the current frontend or contract uses naira numbers, convert them in the frontend service layer and list it in `docs/backend/frontend-changes.md` |
| Ids | UUID v4 for every table. Public codes (receipt code, agreement number, invitation token) are separate random values |
| Dates | ISO 8601 UTC strings in the API |
| Pagination | Cursor: `?limit=20&cursor=...` (max 100). Response `{ items, nextCursor, total? }`. Stable sort with an id tiebreaker |
| Filtering | Query parameters named after the fields. `q` is free text |
| Errors | `{ "error": { "code": "STRING", "message": "plain English", "details": {} } }` |
| Idempotency | `Idempotency-Key` header accepted on POSTs that create money, messages or documents; the same key returns the first result for 24 hours |
| Headers | `Authorization: Bearer <access token>`, `X-Acting-For: <landlordId>` (managers), `X-Request-Id` (generated if absent, returned in every response and in every log line) |

### 3.3 Standard error codes
| HTTP | Code | When |
|---|---|---|
| 400 | `ACTING_FOR_REQUIRED` | A manager linked to several landlords sent no `X-Acting-For` |
| 401 | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `TWO_FACTOR_REQUIRED` | |
| 403 | `FORBIDDEN` | Role or ownership not allowed |
| 403 | `FEE_ACK_REQUIRED` | Landlord has not accepted the fee disclaimer in this session |
| 403 | `PERMISSION_REQUIRED` (+ `permKey`) | Manager lacks a permission |
| 403 | `VERIFICATION_REQUIRED` | User is Pending document review |
| 404 | `NOT_FOUND` | Missing **or not visible to the caller** (never reveal existence) |
| 409 | `CONFLICT`, `INVALID_STATE` | Wrong status for the action |
| 410 | `OFFLINE_PAYMENTS_DISABLED` | Any attempt to record offline or cash payments |
| 413/415 | `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` | |
| 422 | `VALIDATION_ERROR` | With `details` per field |
| 429 | `RATE_LIMITED` | With `Retry-After` |

### 3.4 Roles and access
- Roles: `tenant`, `landlord`, `manager`, `admin` (admin has a sub-role `senior` or `support`). `users.primary_role` is the single source of truth.
- Middlewares in this order: request id, logging, CORS and helmet, body limits, rate limit, `requireAuth`, `requireRole(...)`, `requireVerified` (blocks users Pending document review from listing, applying and paying), `requireFeeAck` (landlord routes), `resolveScope` (landlord id, allowed property ids and permissions; for managers from `X-Acting-For`), `requirePermission(key)`, validation, handler.
- **Every query that touches user data is filtered by ownership or scope.** Tests prove it with an IDOR check on every `:id` route for every role.
- Managers with one active landlord link are scoped to that landlord automatically. With several links and no header the answer is `ACTING_FOR_REQUIRED`, never an arbitrary landlord.
- Admin routes require role `admin` and a two-factor session. Senior-only routes (audit log, settings approvals) check `admin_role = senior`.

### 3.5 Sessions and tokens
- Access token (JWT, about 15 minutes) with `sub`, `role`, `sid` (session id).
- Refresh token: random, stored **hashed**, rotated on every use, with a family id. Reuse of an old token revokes the whole family. The family id is the **session id** used for the fee acknowledgement.
- Logout revokes the family. Password change revokes all other sessions.
- Login rate limits by IP and by account, with progressive lockout. Error messages are generic ("invalid email or password").
- `/auth/login` accepts tenant, landlord and manager accounts only. `/auth/admin/login` accepts admin accounts only and always requires two-factor. Each rejects the other's accounts with the same generic message.

---

## 4. Database tables

**How to use this section.** The database already has about 90 tables from earlier migrations. For every table below: find the existing equivalent (the name may differ), extend it with a **new** migration if columns are missing, and record the mapping in `docs/backend/table-mapping.md`. Create only what does not exist. Legacy columns (old `role`, naira `NUMERIC` money columns, `TEXT` ids) are removed only in a final "contract" migration after the code no longer reads them.

**Defaults for every table:** `id UUID PK DEFAULT gen_random_uuid()`, `created_at`, `updated_at` (trigger), and where the row can be deleted by a user: `deleted_at`, `deleted_by`, `delete_reason` (soft delete). Foreign keys are indexed. Every status column has a `CHECK` or enum for the allowed values. Money columns are `BIGINT` kobo with `CHECK (>= 0)`.

### 4.1 Identity and access
| Table | Purpose | Key columns | Rules and indexes |
|---|---|---|---|
| `users` | Every account | `role` (primary_role), `email` (unique, case-insensitive), `phone`, `password_hash`, `full_name`, `name_locked`, `verification_status` (verified, pending_document, rejected, staff), `nin_last4`, `nin_hash`, `nin_verified_at`, `consent_at`, `policy_version`, `over18_confirmed_at`, `status` (active, suspended, deactivated), `suspended_until`, `suspend_reason`, `two_factor_enabled`, `two_factor_secret_enc`, `last_login_at`, `photo_file_id` | Unique `(nin_hash, role)` (one NIN per role). Admins have `verification_status = staff` and null NIN fields |
| `admin_profiles` | Admin extras | `user_id`, `admin_role` (senior, support), `invited_by` | At least one senior admin must always exist (enforced in code and a test) |
| `refresh_tokens` | Sessions | `user_id`, `family_id`, `token_hash`, `expires_at`, `revoked_at`, `replaced_by`, `ip`, `user_agent_hash` | Index `(family_id)`, `(token_hash)` |
| `password_reset_tokens`, `email_verifications` | One-time tokens | `user_id`, `token_hash`, `expires_at`, `used_at` | Single use, 1 hour (reset), 24 hours (email) |
| `phone_otps` | Phone codes | `user_id` or `phone`, `code_hash`, `attempts`, `expires_at` | 5 attempts, 10 minutes. The code is never returned by the API |
| `nin_lookup_logs` | Lookup history and cost | `device_hash`, `ip_hash`, `nin_hash`, `user_id` (nullable), `result` (found, not_found, error), `cost_kobo` | Used for the 3-lookups-per-day limit |
| `used_identity_tokens` | Single-use identity tokens | `jti`, `used_at` | The signed identity token (15 minutes) is consumed by registration |
| `verification_requests` | Alternative ID documents | `user_id`, `type` (alternative_id), `status` (pending, approved, rejected), `document_file_id`, `document_kind`, `reason`, `reviewed_by`, `reviewed_at` | Admin queue |
| `invite_tokens` | All invitations | `type` (manager, tenant, admin), `token_hash`, `email`, `phone`, `inviter_id`, `landlord_id`, `payload` (jsonb: property ids, permissions, unit or application id, admin role), `expires_at` (7 days), `used_at`, `declined_at`, `status` | Single use, bound to the invited email. Stored hashed |
| `fee_acknowledgements` | Landlord disclaimer acceptances | `user_id`, `session_id`, `fee_version`, `fee_bps`, `disclosure_text_hash`, `accepted_at`, `ip`, `user_agent_hash` | Index `(user_id, session_id, fee_version)` |

### 4.2 Profiles, payouts, settings per user
| Table | Key columns |
|---|---|
| `landlord_profiles` | `user_id`, `approx_properties`, `bio`, `display_name` |
| `tenant_profiles` | `user_id`, `occupation`, `employer`, `monthly_income_kobo`, `guarantor_name`, `guarantor_phone`, `guarantor_email` |
| `payout_accounts` | `landlord_id`, `bank_code`, `bank_name`, `account_last4`, `account_name`, `paystack_subaccount_code`, `status`, `verified_at`. **The full account number is not stored** (Paystack holds it). One active account per landlord |
| `landlord_rent_rules` | `landlord_id`, `due_day`, `grace_days`, `late_fee_type` (none, flat, percent), `late_fee_value` |
| `invoice_branding` | `landlord_id`, `logo_file_id`, `signature_file_id`, `footer_text` |
| `notification_preferences` | `user_id`, `category`, `channel`, `enabled`, plus per-user `quiet_hours_start/end`, `chat_digest`, `sound` |

### 4.3 Properties and listings
| Table | Purpose | Key columns | Rules |
|---|---|---|---|
| `properties` | A building or house | `landlord_id`, `name`, `type`, `address_line`, `state`, `lga`, `area`, `lat`, `lng`, `description`, `status` (draft, in_review, live, paused, rejected, archived), `deleted_at` | Archive blocked while any unit has an active tenancy |
| `units` | A rentable unit | `property_id`, `name`, `type`, `bedrooms`, `bathrooms`, `annual_rent_kobo`, `payment_plan` (annual, bi_annual, quarterly, monthly; **required, no default**), `service_charge_kobo`, `caution_deposit_kobo`, `occupancy` (vacant, occupied) | |
| `property_amenities` | Amenities | `property_id`, `amenity` (generator, borehole, security, prepaid_meter, parking, water, furnished) | |
| `property_images` | Photos | `property_id`, `file_id`, `position`, `is_cover` | One cover per property |
| `listings` | A unit offered for rent | `unit_id`, `property_id`, `landlord_id`, `status` (draft, in_review, live, paused, rejected, rented, archived), `submitted_at`, `live_at`, `decision_reason`, `featured` | Search reads only `live` listings whose unit is vacant |
| `listing_screenings` | Result of the automatic check | `listing_id`, `decision` (approved, flagged), `reasons` (jsonb), `rules_version`, `created_at` | |
| `listing_reports` | User reports | `listing_id`, `reporter_id`, `reason`, `status` | |
| `file_hashes` | Reused-photo detection | `sha256`, `file_id`, `listing_id` | Index on `sha256` |
| `favourites` | Saved homes | `tenant_id`, `listing_id`, `note`, `price_alert`, `price_at_save_kobo` | Unique `(tenant_id, listing_id)` |
| `saved_searches` | Saved searches | `tenant_id`, `name`, `filters` (jsonb), `channels` (text[]), `frequency` (instant, daily), `paused_at`, `last_activity_at`, `last_checked_at` | Maximum 10 per tenant |
| `saved_search_matches` | Dedupe of alerts | `saved_search_id`, `listing_id`, `notified_at` | Unique pair |

### 4.4 Applications
| Table | Purpose | Key columns |
|---|---|---|
| `viewing_requests` | Viewings | `listing_id`, `tenant_id`, `status` (requested, confirmed, rescheduled, done, cancelled), `proposed_slots` (jsonb, up to 3), `confirmed_slot`, `proposed_by` |
| `applications` | An application, also the draft | `listing_id`, `unit_id`, `tenant_id`, `landlord_id`, `status` (see 7.1), `form` (jsonb: personal, employment, income, move-in date, message), `submitted_at`, `under_review_at`, `offer_sent_at`, `offer_expires_at`, `offer_extended` (bool), `decided_by`, `decision_reason`, `closed_reason` | Unique partial index: one active application per tenant and unit |
| `application_documents` | Attachments | `application_id`, `file_id`, `kind` |
| `application_events` | Timeline | `application_id`, `actor_id`, `type`, `data` (jsonb), `created_at`. **Append-only** |
| `application_notes` | Internal notes | `application_id`, `author_id`, `body`. Never returned to the tenant |
| `info_requests` | Request more info | `application_id`, `requested_by`, `checklist` (jsonb), `status` (open, answered), `answered_at` |
| `guarantor_requests` | Guarantor | `application_id`, `name`, `email`, `phone`, `token_hash`, `status` (sent, confirmed, expired), `expires_at` (5 days), `reminded_at`, `confirmed_at`, `identity_ref`, `consent_at`, `signature_name` |
| `recommendations` | Manager recommendation | `application_id`, `manager_id`, `note`, `status` (pending, approved, declined), `decided_by`, `decided_at` |

### 4.5 Tenancies, leases, documents
| Table | Purpose | Key columns |
|---|---|---|
| `tenancies` | A tenant living in a unit | `unit_id`, `tenant_id`, `landlord_id`, `application_id`, `status` (pending, awaiting_payment, ready, active, ended), `start_date`, `end_date`, `payment_plan`, `annual_rent_kobo`, `service_charge_kobo`, `caution_deposit_kobo`, `move_out_requested_at`, `ended_at`. Unique partial index: one active tenancy per unit |
| `leases` | The agreement | `tenancy_id`, `agreement_number` (unique, `LDL-TA-<year>-<5 digits>`), `verification_code` (unique, random), `status` (draft, sent, changes_requested, revised, signed_by_tenant, fully_signed, active, expired, terminated), `current_version_id`, `template_version`, `locked_at`, `fully_signed_at`, `executed_pdf_file_id`, `executed_sha256` |
| `lease_versions` | Every version | `lease_id`, `version_no`, `content` (jsonb: clauses), `variables` (jsonb), `change_summary`, `created_by`, `pdf_file_id`. Immutable once created |
| `lease_change_requests` | Tenant change requests | `lease_id`, `version_id`, `clause_id`, `comment`, `status` (open, resolved), `requested_by`, `resolved_in_version` |
| `lease_signatures` | Signatures | `lease_id`, `version_id`, `user_id`, `signer_role` (tenant, landlord, manager, guarantor, witness), `method`, `typed_name`, `declaration_accepted`, `otp_verified`, `on_behalf_of_user_id`, `signed_at`, `ip`, `user_agent_hash`. Append-only |
| `lease_addenda` | Changes after signing | `lease_id`, `content`, `status` (proposed, signed_by_one, executed), `pdf_file_id` |
| `move_in_checklists` | Checklist | `tenancy_id`, `items` (jsonb: rooms, items, condition, photos, meter readings, key handover date), `landlord_confirmed_at`, `tenant_confirmed_at` |
| `inspections` | Reports | `tenancy_id`, `type` (move_in, move_out), `data` (jsonb), `created_by` |
| `documents` | Uploaded and generated documents | `owner_id`, `tenancy_id`, `landlord_id`, `kind` (lease, inspection, other, tenant_upload), `file_id`, `name`, `shared_with_tenant`, `reuse_in_applications`, `deleted_at` |
| `deposit_settlements` | Deposit return | `tenancy_id`, `deposit_kobo`, `deductions` (jsonb), `returned_kobo`, `status` |

### 4.6 Billing and payments
| Table | Purpose | Key columns | Rules |
|---|---|---|---|
| `invoices` | Invoices | `tenancy_id`, `landlord_id`, `tenant_id`, `number`, `type` (rent, move_in, manual), `status` (draft, sent, paid, overdue, void), `issue_date`, `due_date`, `period_start`, `period_end`, `period_key`, `total_kobo`, `paid_at`, `voided_at`, `void_reason`, `dispute_status` | Unique `(tenancy_id, period_key, type)` for generated invoices (idempotent generation) |
| `invoice_lines` | Lines | `invoice_id`, `line_type` (rent, service_charge, deposit, late_fee, other), `description`, `amount_kobo`, `fee_bearing` | The fee is computed per line |
| `payments` | A payment attempt | `reference` (unique), `tenant_id`, `landlord_id`, `status` (initiated, pending, successful, failed, needs_review, refunded, expired), `amount_kobo`, `channel` (card, bank_transfer, ussd, ...), `provider`, `provider_reference`, `access_code`, `authorization_url`, `initiated_at`, `paid_at`, `failure_reason`, `platform_fee_bps`, `fee_basis_kobo`, `platform_fee_kobo`, `landlord_net_kobo`, `fee_settings_version`, `paystack_fee_kobo`, `paystack_fee_bearer`, `subaccount_code`, `split_skipped`, `needs_review_reason`, `metadata` (jsonb) | The fee fields are frozen when the payment is initiated |
| `payment_invoices` | Which invoices a payment covers | `payment_id`, `invoice_id`, `amount_kobo` | |
| `receipts` | Receipts | `payment_id` (unique), `landlord_id`, `number` (`RCP-<year>-<4+ digits>`, sequential per landlord), `verification_code` (unique, random, format `LDL-` plus 6 characters), `issued_at`, `gross_kobo`, `fee_kobo`, `net_kobo`, `pdf_file_id`, `pdf_sha256`, `reversal_of` | Immutable. A correction creates a reversal row |
| `receipt_counters` | Gapless numbering | `landlord_id`, `year`, `last_number` | Locked `FOR UPDATE` inside the payment transaction |
| `webhook_events` | Provider webhooks | `provider`, `event_id` (unique), `event_type`, `payload` (jsonb), `signature_valid`, `status` (received, processed, ignored, failed), `processed_at`, `error` | Idempotency |
| `platform_fee_ledger` | Lodale income | `payment_id`, `landlord_id`, `fee_kobo`, `status` (earned, reversed), `reason`, `created_at` | Append-only. A reversal is a new row |
| `refunds` | Refunds | `payment_id`, `amount_kobo`, `reason`, `status` (requested, approved, processed, rejected), `requested_by`, `approved_by` (must differ from `requested_by`), `provider_refund_id` | |
| `disputes` | Disputes | `invoice_id`, `payment_id`, `raised_by`, `reason`, `status` (open, resolved), `resolved_by` | |
| `payouts` | Settlements to landlords | `landlord_id`, `amount_kobo`, `status`, `provider_reference`, `settled_at` | Filled from Paystack data |
| `reconciliation_runs` | Daily check | `started_at`, `finished_at`, `mismatches` (jsonb) | |
| `idempotency_keys` | Idempotent POSTs | `key`, `user_id`, `route`, `response` (jsonb), `expires_at` | |

### 4.7 Maintenance
| Table | Key columns |
|---|---|
| `maintenance_requests` | `tenancy_id`, `unit_id`, `property_id`, `tenant_id`, `landlord_id`, `category` (plumbing, electrical, generator, borehole, roofing, security, other), `title`, `description`, `priority` (low, normal, urgent), `status` (new, acknowledged, assigned, in_progress, resolved, closed), `assignee_user_id`, `vendor_name`, `cost_kobo`, `cost_approval` (none, pending, approved, declined), `acknowledged_at`, `resolved_at`, `closed_at`, `reopened_at` |
| `maintenance_comments` | `request_id`, `author_id`, `body`, `visibility` (tenant, internal) |
| `maintenance_media` | `request_id`, `file_id` |
| `recurring_services` | `property_id`, `service_type` (generator, borehole, prepaid_meter), `interval_days`, `next_due_at`, `paused` |

### 4.8 Chat and support
| Table | Key columns |
|---|---|
| `chat_threads` | `type` (direct, application, tenancy, support), `context_type`, `context_id`, `created_by` |
| `chat_participants` | `thread_id`, `user_id`, `muted`, `last_read_at`, `added_by` (a tenant-added landlord is recorded here) |
| `chat_messages` | `thread_id`, `sender_id`, `body`, `deleted_at` |
| `chat_attachments` | `message_id`, `file_id` |
| `chat_reports` | `message_id`, `reporter_id`, `reason`, `status` |
| `support_tickets` | `user_id`, `subject`, `category`, `status` (open, pending, resolved), `priority`, `assignee_id`, `urgent` |
| `support_messages` | `ticket_id`, `sender_id`, `body`, `internal` (bool; internal notes never returned to users) |
| `saved_replies` | `admin_id`, `title`, `body` |

### 4.9 Managers
| Table | Key columns |
|---|---|
| `manager_links` | `landlord_id`, `manager_id`, `status` (invited, active, suspended, removed), `exclusive`, `permissions` (jsonb of the keys in 7.7), `cost_limit_kobo`, `invited_at`, `accepted_at` |
| `manager_properties` | `link_id`, `property_id` |
| `approval_requests` | `link_id`, `perm_key`, `target_type`, `target_id`, `note`, `status` (pending, approved_once, granted, declined), `decided_by`, `decided_at`, `consumed_at` |
| `manager_activity` | `link_id`, `action`, `target_type`, `target_id`, `created_at`. **Actions only, never message text** |

### 4.10 Reviews and scores
| Table | Key columns |
|---|---|
| `reviews` | `tenancy_id`, `reviewer_id`, `subject_id`, `reviewer_role`, `ratings` (jsonb by category), `text`, `would_rent_again`, `status` (pending_both, published, hidden), `published_at`, `reply`, `reply_at`. Unique `(tenancy_id, reviewer_id)` |
| `review_flags` | `review_id`, `reporter_id`, `reason`, `status`, `decision`, `moderated_by` |
| `scores` | `user_id`, `role`, `stars`, `summary`, `components` (jsonb), `updated_at` |

### 4.11 Notifications and jobs
| Table | Key columns |
|---|---|
| `notifications` | `recipient_id`, `category`, `kind` (action, update), `event_key`, `title`, `body`, `entity_type`, `entity_id`, `link`, `priority` (normal, high, urgent), `dedupe_key`, `seen_at`, `read_at`, `resolved_at`, `snoozed_until`, `deleted_at` |
| `notification_deliveries` | `notification_id`, `channel` (in_app, email, sms, whatsapp), `recipient_contact`, `subject`, `body`, `status` (queued, sent, failed, skipped_by_preference, held_quiet_hours), `sent_at`, `provider_id` |
| `notification_templates` | `event_key`, `channel`, `title_template`, `body_template`, `version` |
| `scheduled_jobs` | `type`, `entity_type`, `entity_id`, `due_at`, `status` (pending, done, cancelled), `attempts` |
| `job_runs` | `job_name`, `started_at`, `finished_at`, `status`, `processed`, `error` |

### 4.12 Admin, files, system
| Table | Key columns | Rules |
|---|---|---|
| `audit_logs` | `actor_id`, `actor_type` (admin, user, system), `action`, `target_type`, `target_id`, `reason`, `before` (jsonb), `after` (jsonb), `ip`, `user_agent_hash`, `outcome`, `created_at` | **Append-only.** A trigger rejects UPDATE and DELETE, and the application role has no such privilege |
| `platform_settings` | `key` (listing_rules, verification, fees, payment_partner, templates_legal, admin_roles), `value` (jsonb), `version`, `status` (active, pending_approval), `changed_by`, `approved_by` | |
| `platform_settings_versions` | `key`, `version`, `value`, `changed_by`, `approved_by`, `created_at` | Supports rollback |
| `files` | `owner_id`, `purpose`, `storage_key`, `original_name`, `mime`, `size_bytes`, `sha256`, `visibility` (public, private), `deleted_at` | See section 5 |
| `schema_migrations` | `filename`, `checksum`, `applied_at` | |

### 4.13 Views and derived values (computed on the server, never stored twice)
Tenant balance (sum of unpaid invoices), next rent due (next scheduled invoice after any overdue one), overdue state (due date passed in Lagos time), lease progress and days left, landlord KPIs (properties, tenants, rent received gross and net, collected total, occupancy, collection rate, vacancy loss), admin KPIs, unread notification counts per category, platform income (sum of the fee ledger).

---

## 5. Storage and files

**One rule:** the database never stores file bytes. It stores a row in `files` (path, type, size, hash, visibility) and other tables point to that row.

### 5.1 Storage driver
- `STORAGE_DRIVER=local` in development: files go to `STORAGE_LOCAL_PATH` (default `backend/uploads`, git-ignored). `s3` in production: a private S3-compatible bucket.
- Key format: `{purpose}/{yyyy}/{mm}/{file uuid}.{ext}`. **The user's file name is never used in the path** (kept only in `original_name`).
- All access goes through the storage interface so the driver can change without touching other code.

### 5.2 What is stored, where, and who can open it
| Purpose | Storage key prefix | Visibility | Opened by | Limits and processing |
|---|---|---|---|---|
| Property and listing photos | `property-images/` | **Public** (served with cache headers) | Anyone | jpeg, png, webp; 8 MB each; max 20 per property. Magic-byte check, EXIF removed, variants (thumb 400 px, medium 1200 px, original capped at 3000 px), SHA-256 stored for reused-photo detection |
| User profile photos | `avatars/` | Public | Anyone | 2 MB, same checks, square crop |
| **Receipt PDFs** | `receipts/{landlordId}/{receipt number}.pdf` | **Private** | Tenant who paid, the landlord, managers in scope, admin | Generated when the receipt is created; see 5.3 |
| **Lease PDFs** (draft versions and the executed copy) | `leases/{leaseId}/v{n}.pdf`, `leases/{leaseId}/executed.pdf` | Private | The tenant, the landlord, managers in scope with the permission, admin (read only, audited) | See 5.4 |
| Invoice PDFs | `invoices/{landlordId}/{number}.pdf` | Private | Tenant, landlord, managers in scope | Generated on first request, then cached |
| Tenant documents (ID, employment proof, guarantor forms) | `tenant-documents/` | Private | The tenant; a landlord only for an application they received; managers in scope | pdf, jpeg, png; 10 MB |
| **Alternative ID documents** | `id-documents/` | Private, **admin only** | Admins reviewing the case, through a short-lived signed URL; each view is audited | Encrypted at rest when the driver supports it. Deleted 90 days after the decision (setting). Only the decision stays in the database |
| Maintenance media | `maintenance/` | Private | Tenant, landlord, managers in scope | jpeg, png, mp4; 15 MB |
| Chat attachments | `chat/` | Private | Thread participants only | pdf, jpeg, png; 10 MB |
| Landlord branding (logo, signature) | `branding/` | Private | Landlord; embedded in that landlord's documents | png, jpeg, 1 MB |
| Inspection and checklist photos | `inspections/` | Private | Tenant, landlord, managers in scope | jpeg, png; 8 MB |
| Other landlord documents | `documents/` | Private | Landlord; the tenant if `shared_with_tenant` | pdf, jpeg, png, docx; 15 MB |

### 5.3 Receipts (where they are created, stored and downloaded)
1. A receipt row is created **inside the same database transaction** as the successful payment (see 7.3). It has the number, verification code, gross, fee and net.
2. A job renders the receipt PDF within seconds (`jobs/renderReceiptPdf`), stores it in `receipts/{landlordId}/{number}.pdf`, and writes `pdf_file_id` and `pdf_sha256` to the receipt. If the job is slow, the download endpoint renders it on demand once and caches it.
3. **Two versions of the content:** the **tenant** receipt shows the amount paid and no fee line. The **landlord** view (and PDF for the landlord) shows gross, Lodale fee and net. They are two renderings of the same receipt. Each PDF has the right content for the person who downloads it (the file is stored as the tenant copy; the landlord copy is rendered on demand and not stored).
4. `GET /receipts/:id/pdf` checks access, then returns a **signed URL** (5 minutes). Receipts are never edited. A correction is a reversal row plus a new receipt.
5. Receipt content: Lodale header and the landlord's branding, "PAYMENT RECEIPT", number, date and time, received from (tenant), received by (landlord, or the manager on behalf), property and unit, invoice lines and period, amount in figures and in words (naira and kobo, for example "Three hundred and fifty thousand naira only"), method (the real channel), Paystack reference, balance remaining, status PAID, QR code and verification code pointing to `{FRONTEND_URL}/verify/{code}`, footer "This receipt was generated electronically by Lodale".

### 5.4 Leases
- Each version is rendered to PDF with a footer on every page: agreement number, page X of Y, short document hash, verification link. Until fully signed, every page carries a **DRAFT** watermark.
- When the second signature is recorded, the server renders `executed.pdf` (no watermark, with the signature trail table), stores its SHA-256 in `leases.executed_sha256`, locks the lease, and never changes it again. Later changes are addenda with their own PDFs.
- The public `/verify/{code}` shows only the agreement number, status, execution date and property name.

### 5.5 Rules for every file
- Upload: `POST /files` (multipart) with `purpose`. The server checks size, the extension against the allowlist, and the **magic bytes** against the claimed type. Files that fail are rejected. A virus-scan hook (an interface; ClamAV optional) runs before a file becomes usable.
- Private downloads use **signed URLs** (HMAC with `FILE_TOKEN_SECRET`, bound to the requesting user, 5 minutes). Public files have stable URLs.
- Deleting a record soft-deletes the file row; the bytes are removed by the purge job 30 days later (unless the file is a financial record, a signed lease or a receipt: those are never purged).
- A job removes orphan files (uploaded but never attached) after 24 hours.
- `npm run storage:purge` (development only) backs the folder up outside the repo and empties it.
- Backups include the database dump **and** the files folder or bucket.

---

## 6. Endpoints

**Reading this section.** Paths are under `/api`. "Who" lists the roles that may call it (L = landlord, M = manager within scope and permission, T = tenant, A = admin, P = public). Every route also applies the middlewares in 3.4 and the rules in section 7. Every list route is paginated and filtered by scope. Every write that the Operating Specification says notifies someone calls `notify()` inside the same transaction. Write the final shapes into `docs/backend-contract/openapi.yaml`.

### 6.1 System
| Method and path | Who | Purpose |
|---|---|---|
| `GET /health` | P | `{ ok, db, migrations, paystack: { configured, mode }, identity, payments, nodeEnv, version }`. No secrets |
| `GET /events` | Auth | Server-Sent Events: new notifications, count changes, chat messages. Query `since` for polling fallback |
| `POST /files` | Auth | Upload a file with `purpose`; returns the file row |
| `GET /files/:id/signed-url` | Auth (access checked) | Short-lived URL for a private file |
| `GET /dev/outbox` | A (non-production only) | The development outbox for email, SMS, WhatsApp |

### 6.2 Auth, identity and invitations
| Method and path | Who | Purpose and rules |
|---|---|---|
| `POST /auth/identity/nin-lookup` | P | `{ nin }` returns `{ fullName, identityToken }`. Three lookups a day per device, IP and NIN hash. Logs cost. Only the name is returned |
| `POST /auth/register` | P | `{ identityToken, role (tenant or landlord), email, phone, password, consent, over18, inviteToken? }`. Name comes from the token and is locked. Creates the user, verification `verified`. With a valid `inviteToken` the invitation is accepted in the same call. Returns the session |
| `POST /auth/otp/send`, `POST /auth/otp/verify` | Auth/P | Phone code, 5 attempts |
| `POST /auth/email/verify`, `POST /auth/email/resend` | P/Auth | Email verification |
| `POST /auth/login` | P | Tenant, landlord, manager only. Rate limited. Returns access token and sets the refresh token |
| `POST /auth/admin/login`, `POST /auth/2fa/verify` | P | Admin only; two-factor step |
| `POST /auth/refresh`, `POST /auth/logout` | Auth | Rotate / revoke the family |
| `GET /auth/me` | Auth | The user, role, `feeAckRequired`, verification status, manager links, unread counts |
| `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change` | P / P / Auth | Identical answer whether or not the email exists |
| `POST /auth/2fa/setup`, `/enable`, `/disable` | Auth | TOTP. Cannot be disabled for admins |
| `GET /auth/sessions`, `DELETE /auth/sessions/:id` | Auth | List and revoke sessions |
| `POST /verifications/alternative-id` | T, L, M | Multipart upload of a passport or residence permit; sets the user to `pending_document`; creates the admin case |
| `GET /verifications/me` | Auth | Status of the user's own case |
| `GET /invites/:token` | P | `{ valid, type, inviterName, landlordName, properties, email, phone }` (email and phone masked in the response where sensible) |
| `POST /invites/:token/decline` | P | Declines; notifies the inviter |
| `POST /invites/:token/accept` | Auth (manager) | For an existing manager account |
| `POST /invites/admin/:token/complete` | P | `{ password }`; creates the admin user and returns the two-factor setup |
| `GET /fees/disclosure`, `POST /fees/disclosure/accept`, `GET /fees/acceptances` | L | Current text and version; accept for this session and version; list acceptances |

### 6.3 Profile and settings
| Method and path | Who | Purpose |
|---|---|---|
| `GET /profile`, `PATCH /profile` | Auth | Own profile (name is read-only) |
| `POST /profile/photo` | Auth | Photo upload |
| `GET /profiles/:userId/public` | Auth | Public profile: landlord score and reviews are public to tenants; a tenant's score only to landlords who received that tenant's application |
| `PUT /tenant/passport-details` | T | Occupation, employer, income, guarantor |
| `GET /me/export`, `DELETE /me` | Auth | Data download; account deletion (blocked with an active tenancy or lease) |
| `GET/PUT /notifications/preferences` | Auth | Matrix, quiet hours, digest, sound |
| `GET/PUT /landlord/rent-rules` | L | Due day, grace, late fee |
| `GET/PUT /landlord/invoice-branding` | L | Logo, signature, footer |
| `GET /banks` | L | Cached Paystack bank list |
| `POST /payout-accounts/resolve` | L | Resolve an account number to an account name |
| `GET/POST /payout-accounts` | L | View / create the account and the Paystack subaccount; creating or changing needs a recent password confirmation |

### 6.4 Properties, units, listings and search
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET/POST /properties` | L, M | List in scope; create (also the draft) |
| `GET/PATCH /properties/:id` | L, M | Detail; edit (manager needs `edit_property`) |
| `PUT /properties/:id/draft` | L | Autosave a draft |
| `DELETE /properties/:id` | L | Archive (soft delete to the recycle bin). Blocked while a unit has an active tenancy |
| `POST /properties/:id/photos`, `PATCH /properties/:id/photos/order`, `DELETE /properties/:id/photos/:fileId` | L, M | Photos |
| `POST /properties/:id/units`, `PATCH /units/:id`, `POST /units/:id/duplicate`, `DELETE /units/:id` | L, M | Units. `paymentPlan` required |
| `POST /listings` | L, M (`publish_listing`) | Submit a unit. Runs screening: approved goes `live`, flagged goes `in_review` |
| `PATCH /listings/:id/status` | L, M | Pause or resume |
| `GET /explore/listings` | P | Public live listings with price and address |
| `GET /listings` | T | Search: `q`, `state`, `propertyType`, `sort`, `amenities`, `lga`. (Price and bedrooms are accepted by the API but not offered in the UI) |
| `GET /listings/:id`, `GET /listings/:id/similar` | Auth/P | Detail (gallery, units, address, map, landlord card) |
| `POST /listings/:id/report` | T | Report a listing |
| `GET/POST/DELETE /favourites`, `PATCH /favourites/:id` | T | Saved homes with note and price alert |
| `GET/POST/PATCH/DELETE /saved-searches` | T | Maximum 10; channels; frequency; pause |
| `GET /dashboard/landlord` | L, M | Home data: KPIs (gross and net), chart series, needs-attention counts, property cards, recent activity |
| `GET /dashboard/tenant` | T | Balance, next rent due, lease progress, tenancy, recent payments, next-step card |

### 6.5 Viewings and applications
| Method and path | Who | Purpose and rules |
|---|---|---|
| `POST /listings/:id/viewings` | T | Propose up to 3 slots |
| `GET /viewings`, `PATCH /viewings/:id` | T, L, M | Confirm, reschedule, cancel, mark done |
| `POST /applications` | T | Create a draft. Pre-checks: verified, no other active application on the unit |
| `PATCH /applications/:id` | T | Autosave a draft |
| `POST /applications/:id/submit` | T | Status `submitted`; opens the chat thread |
| `GET /applications` | T, L, M | Scoped list with status counts and filters |
| `GET /applications/:id`, `GET /applications/:id/timeline` | T, L, M | Detail. First open by a landlord or manager sets `under_review` once |
| `POST /applications/:id/withdraw` | T | |
| `POST /applications/:id/info-request`, `POST /applications/:id/info-response` | L/M, T | Request and answer |
| `POST /applications/:id/shortlist`, `POST /applications/:id/notes` | L, M | Notes are internal |
| `POST /applications/:id/recommend` | M (without approve) | Recommendation to the landlord |
| `POST /applications/:id/approve` | L, M (`decide_applications`) | Creates the 72-hour offer and the draft lease |
| `POST /applications/:id/reject` | L, M (`decide_applications`) | Optional reason |
| `POST /applications/:id/offer/extend`, `/offer/withdraw` | L | Extend once (+24 hours) / withdraw |
| `POST /applications/:id/offer/accept`, `/offer/decline` | T | |
| `GET /applications/compare?ids=a,b,c` | L, M | Maximum 3 |
| `POST /applications/:id/guarantor/request` | L, M | Sends the guarantor link |
| `GET /guarantor/:token`, `POST /guarantor/:token/confirm` | P | Confirm identity, consent and signature by typed name |

### 6.6 Tenancies, leases and documents
| Method and path | Who | Purpose and rules |
|---|---|---|
| `POST /tenants/invite` | L, M | Invite a tenant to a unit: single-use link, never a password |
| `GET /tenancies`, `GET /tenancies/:id` | T, L, M | |
| `POST /tenancies/:id/move-out-request` | T | |
| `POST /tenancies/:id/end` | L, M (`end_tenancy`) | Blocked while invoices are unpaid unless waived with a reason |
| `GET/PUT /tenancies/:id/checklist`, `POST /tenancies/:id/checklist/confirm` | T, L, M | Move-in checklist; each side confirms |
| `GET/POST /tenancies/:id/inspections` | T, L, M | Reports |
| `POST /tenancies/:id/deposit-settlement` | L, M | Deductions and return |
| `GET /leases`, `GET /leases/:id`, `GET /leases/:id/versions`, `GET /leases/:id/diff?from=&to=` | T, L, M | |
| `POST /leases` | L, M (`create_leases`) | Build from the template for an approved application |
| `POST /leases/:id/send` | L, M | Status `sent` |
| `POST /leases/:id/change-requests` | T | `{ clauseId, comment }`; status `changes_requested` |
| `POST /leases/:id/revise` | L, M | Allowed fields only; creates version N+1; status `revised` |
| `POST /leases/:id/sign` | T, L, M (`sign_leases`) | Typed name, declaration, one-time code. Tenant signs first; landlord countersigns; a manager signs only with permission |
| `POST /leases/:id/addenda`, `POST /leases/:id/addenda/:aid/sign` | L, T | After lock |
| `POST /leases/:id/renew`, `POST /leases/:id/terminate` | L, M | Terminate needs a reason |
| `GET /leases/:id/pdf` | T, L, M, A | Signed URL (draft or executed) |
| `GET /documents`, `POST /documents`, `PATCH /documents/:id`, `DELETE /documents/:id`, `GET /documents/:id/download` | T, L, M | Tenant uploads and landlord documents |

### 6.7 Billing, payments, receipts, finance
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /invoices`, `GET /invoices/:id` | T, L, M | Scoped; filters `status`, `type`, date range |
| `POST /invoices` | L, M (`generate_invoices`) | Manual invoice; lines with types |
| `POST /invoices/:id/void` | L | Reason required; record kept |
| `POST /invoices/:id/dispute` | T | Reason |
| `POST /invoices/:id/remind` | L, M | Send reminder |
| `POST /payments/initialize` | T | `{ invoiceIds, channel }`. Amounts and fee from the database only. Returns `{ reference, authorizationUrl, accessCode }` |
| `GET /payments/:reference/status` | T | If pending, verifies with Paystack and applies the payment through the same idempotent function as the webhook |
| `GET /payments` | T | Own history |
| `POST /webhooks/paystack` | P (signature) | Raw body, HMAC SHA512 check, idempotent |
| `GET /receipts`, `GET /receipts/:id` | T, L, M | The tenant view hides the fee; the landlord view shows gross, fee, net |
| `GET /receipts/:id/pdf` | T, L, M | Signed URL |
| `GET /verify/receipt/:code`, `GET /verify/agreement/:code` | P | Rate limited; no personal data |
| `GET /finance/performance` | L, M (`view_financials`) | KPIs (gross, fees, net, expected, collection rate, overdue, occupancy, vacancy loss, expenses), series, ageing buckets, per-property table |
| `GET /finance/export` | L | CSV, audited |
| `POST /rent/record-payment` and any offline payment endpoint | none | Always `410 OFFLINE_PAYMENTS_DISABLED` |
| `GET /rent/virtual-account` | T | Only when `PAYSTACK_DVA_ENABLED` is true; otherwise the documented unavailable response |

### 6.8 Maintenance
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /maintenance`, `GET /maintenance/:id` | T, L, M | Scoped |
| `POST /maintenance` | T (and L, M on behalf) | Category, description, urgency, media |
| `POST /maintenance/:id/acknowledge`, `/assign`, `/cost`, `/status` | L, M (`handle_maintenance`) | Cost above the manager's limit creates an approval request |
| `POST /maintenance/:id/comments` | T, L, M | `visibility` tenant or internal |
| `POST /maintenance/:id/resolve` | L, M | Status `resolved` |
| `POST /maintenance/:id/confirm`, `/reopen` | T | Confirm (closed) / reopen within 7 days |
| `GET/POST/PATCH /maintenance/recurring` | L, M | Recurring services, pause |

### 6.9 Chat and support
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /chat/threads` | Auth | Grouped by type; unread counts |
| `POST /chat/threads` | Auth | Start a thread with a context. Allowed only between linked people. A tenant needs a viewing, application or tenancy with that landlord |
| `GET /chat/threads/:id/messages`, `POST /chat/threads/:id/messages` | Participants | A landlord can never read a manager and tenant thread |
| `POST /chat/threads/:id/attachments`, `PATCH /chat/threads/:id/mute`, `POST /chat/threads/:id/read`, `POST /chat/threads/:id/report` | Participants | |
| `POST /chat/threads/:id/add-landlord` | T | The tenant adds the landlord to a manager thread |
| `GET/POST /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages` | Auth | User side |

### 6.10 Managers
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /managers`, `GET /managers/:id` | L | |
| `POST /managers` | L | Contact, properties, permissions, cost limit, `exclusive`; creates the invitation |
| `PATCH /managers/:id/permissions`, `PATCH /managers/:id/properties` | L | Takes effect at once |
| `PATCH /managers/:id/status` | L | Suspend or reactivate |
| `DELETE /managers/:id` | L | Needs `reassignTo` when open maintenance requests exist |
| `GET /managers/:id/activity`, `GET /managers/:id/performance` | L | Actions only; this landlord's data only |
| `GET /manager/landlords` | M | The manager's active links |
| `GET /approval-requests` | L | Pending requests |
| `POST /approval-requests` | M | `{ permKey, targetType, targetId, note }` |
| `POST /approval-requests/:id/respond` | L | `approved_once`, `granted` or `declined` |

### 6.11 Reviews and scores
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /reviews` | Auth | Reviews for a profile per the visibility rules |
| `POST /reviews` | T, L | Only for an ended tenancy, one per side, required to finish the deposit step. Double blind |
| `POST /reviews/:id/reply` | Subject | Once |
| `POST /reviews/:id/flag` | Subject | Goes to the admin queue |
| `GET /scores/:userId` | Auth | Stars and summary per the visibility rules |

### 6.12 Notifications
| Method and path | Who | Purpose |
|---|---|---|
| `GET /notifications` | Auth | Filters `category`, `unread`, `since`; cursor |
| `GET /notifications/unread-counts` | Auth | Per category (one source for bell, sidebar and tab title) |
| `POST /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id` | Auth | |
| `POST /notifications/seen` | Auth | Marks a page's items as seen (stops the pulse) |
| `POST /notifications/snooze`, `GET /notifications/snooze` | L, M | Needs Attention snooze |
| `POST /notifications/test` | Auth | Sends a test through every enabled channel |

### 6.13 Admin (all need role admin and two-factor; every write is audited)
| Method and path | Who | Purpose and rules |
|---|---|---|
| `GET /admin/overview` | A | Four counts, needs-attention counts, sign-up series, service health |
| `GET /admin/users`, `GET /admin/users/:id` | A | Filters `q`, `role`, `status`, `needsIdReview` |
| `POST /admin/users/:id/suspend`, `/reactivate`, `/password-reset`, `/resend-verification` | A | Suspend needs reason and duration |
| `DELETE /admin/users/:id` | A | Soft delete; blocked with an active tenancy; never self or the last admin |
| `GET /admin/verifications`, `GET /admin/verifications/:id/document` | A | Cases; signed URL for the document (audited view) |
| `POST /admin/verifications/:id/approve`, `/reject` | A | Reject needs a reason shown to the user |
| `GET /admin/listings`, `GET /admin/listings/:id` | A | Tabs All and Flagged |
| `POST /admin/listings/:id/approve`, `/request-changes`, `/reject`, `/pause`, `/take-down`, `/feature` | A | Reasons shown to the landlord |
| `GET /admin/listings/spot-check` | A | Random sample of auto-approved listings |
| `GET /admin/reviews`, `POST /admin/reviews/:id/moderate` | A | `keep`, `hide`, `request_evidence`, `warn`, `escalate`. Never edits text |
| `GET /admin/support`, `GET /admin/support/:id`, `POST /admin/support/:id/reply`, `/assign`, `/priority`, `/resolve`, `/note` | A | Internal notes hidden from users |
| `GET/POST /admin/saved-replies` | A | |
| `GET /admin/payments/stats`, `GET /admin/payments`, `GET /admin/payments/:id`, `GET /admin/payouts`, `GET /admin/disputes` | A | Includes fee and net; flag `feeBelowProcessingCost`; never card details |
| `POST /admin/refunds`, `POST /admin/refunds/:id/approve`, `/reject` | A | Approver must differ from requester; reverses the fee proportionally |
| `POST /admin/payments/reconcile`, `GET /admin/payments/export` | A | Audited |
| `GET /admin/audit-log`, `GET /admin/audit-log/:id`, `GET /admin/audit-log/export` | A senior | Reading and exporting are themselves logged |
| `GET /admin/settings/:key`, `PUT /admin/settings/:key` | A | Keys: listing_rules, verification, fees, payment_partner, templates_legal |
| `POST /admin/settings/:key/approve`, `/reject`, `GET /admin/settings/:key/versions`, `POST /admin/settings/:key/rollback` | A | A second admin approves risky changes (fees, payment partner, listing rules, legal text) |
| `GET /admin/admins`, `POST /admin/admins/invite`, `PATCH /admin/admins/:id`, `DELETE /admin/admins/:id` | A senior | The last senior admin cannot be removed or demoted |
| `GET /admin/recycle-bin`, `POST /admin/recycle-bin/:type/:id/restore`, `DELETE /admin/recycle-bin/:type/:id` | A | Permanent delete needs a reason and a typed confirmation. Financial records are never purged |
| `GET /admin/health` | A | Database, identity provider, Paystack, job runs |

---

## 7. Business rules and state machines

### 7.1 Applications
| From | To | By | Conditions and effects |
|---|---|---|---|
| (new) | `draft` | T | |
| `draft` | `submitted` | T | Tenant verified; no other active application on the unit. Opens the chat thread. Notifies landlord and permitted managers (Action) |
| `submitted` | `under_review` | system | First time a landlord or manager opens it. Tenant told once |
| `under_review` | `info_requested` | L, M | Checklist of what is needed. Tenant (Action) |
| `info_requested` | `under_review` | T | Tenant answers or uploads. Reviewer (Action) |
| `submitted`, `under_review` | `shortlisted` | L, M | Tenant is not told |
| `under_review`, `shortlisted` | `offer_sent` | L, or M with `decide_applications` | Production: landlord must have a verified payout account. Sets `offer_expires_at = now + 72 hours`. Creates the draft lease. Schedules reminders **when 48 hours and when 12 hours remain**. Other applicants stay as they are |
| (open states) | `rejected` | L, or M with `decide_applications` | Reason optional; shown to the tenant only if given |
| `offer_sent` | `offer_accepted` | T | Before expiry. Sends the lease automatically if the landlord has not (status `sent`). Landlord notified |
| `offer_sent` | `offer_declined` | T | Reason |
| `offer_sent` | `offer_expired` | system | Expiry passed (including one extension) |
| `offer_sent` | `offer_withdrawn` | L | |
| `offer_accepted` | `lease_in_progress` | system | When the lease is sent |
| `lease_in_progress` | `awaiting_move_in_payment` | system | When the lease becomes `fully_signed`; the move-in invoice is created |
| `awaiting_move_in_payment` | `ready_for_move_in` | system | When the move-in payment is successful |
| `ready_for_move_in` | `active` | system | On the start date if the move-in payment is confirmed (see 7.9) |
| `draft` ... `shortlisted` | `withdrawn` | T | |
| any non-active | `closed_unit_let` | system | When another application on the same unit becomes `active` |
Manager without approve rights: `POST /applications/:id/recommend` creates a `recommendation`; the landlord decides. A decision by the landlord resolves the recommendation and the landlord's Action notification. Extending an offer is allowed once (+24 hours). Every transition writes an `application_events` row and a notification as listed in section 9.

### 7.2 Leases
| From | To | By | Effects |
|---|---|---|---|
| `draft` | `sent` | L, M (`create_leases`), or system on offer acceptance | Tenant (Action) |
| `sent`, `revised` | `changes_requested` | T | A change request on a clause. Landlord and manager (Action) |
| `changes_requested` | `revised` | L, M | Only allowed fields: special conditions, start date, caution deposit, notice periods, grace period and late fee, house rules. Creates version N+1 and a "what changed" summary. Tenant (Action) |
| `sent`, `revised` | `signed_by_tenant` | T | Typed full name, declaration, one-time code. Landlord (Action: countersign) |
| `signed_by_tenant` | `fully_signed` | L, or M with `sign_leases` | **Locks the lease.** Renders the executed PDF, stores its hash, creates the move-in invoice, moves the application to `awaiting_move_in_payment`. Without the permission a manager gets a locked action and an approval request |
| `fully_signed` | `active` | system | Start date reached and move-in payment confirmed |
| `active` | `expired` | system | `end_date` reached and not renewed. Alerts at 90 and 30 days before |
| any | `terminated` | L, M (`end_tenancy`) | Reason required |
After `fully_signed` nothing changes except through an **addendum** that both sides sign. Agreement numbers use a yearly sequence. The text of the lease is built from the template described in the Operating Specification (clauses 1 to 15, four schedules, execution page) with real data, and stored in `lease_versions.content`. Clause 4 always states that all rent and fees are paid only through Lodale. Fee, Terms and lease wording is marked "pending legal review" until an admin updates the template version.

### 7.3 Payments, the 3% fee and receipts

**Fee rules (settings key `fees`, default `platform_fee_bps = 300`, `fee_line_types = ["rent"]`, `paystack_fee_bearer = "account"`)**
- Fee = round half up of `rent line amount × bps / 10000`, computed per fee-bearing line, then summed. Integer arithmetic only.
- The tenant pays the invoice total. The fee comes from the landlord's side. Landlord net = invoice total − fee (Paystack's processing fee is borne by Lodale's share when the bearer is `account`).
- Examples: ₦350,000 rent: fee ₦10,500, net ₦339,500. ₦1,000,000 rent: fee ₦30,000, net ₦970,000. Service charge and caution deposit carry no fee by default.
- The fee, rate, settings version and bearer are **frozen on the `payments` row when the payment is initialized**. Later setting changes never alter a payment in flight.
- A payment whose fee is below Paystack's expected processing cost is flagged in the admin Payments page ("fee below processing cost") but still processed.

**Payment flow**
1. `POST /payments/initialize`: validate that every invoice belongs to the caller and is payable (`sent` or `overdue`); take amounts from the database; compute and freeze the fee; create the `payments` row (`initiated`) with a unique reference; call Paystack Initialize Transaction (amount in kobo, callback URL, metadata with payment and invoice ids, allowed channels, the landlord's subaccount and the transaction charge). Production refuses if the landlord has no verified payout account. Outside production without a subaccount: initialize without a split and set `split_skipped = true` (the fee is still recorded as owed in the ledger).
2. The tenant pays on the Paystack page and returns to `/payments/callback?reference=...`.
3. **One function `applyPayment(reference)`** records the result. It is called by the webhook, by `GET /payments/:reference/status` (which first calls Paystack Verify Transaction when still pending), and by the reconciliation job. It is idempotent. In **one transaction** it: locks the payment row; re-verifies amount, currency and reference against the database; sets the payment `successful`; marks the invoices `paid`; takes the next receipt number (locked counter row); creates the `receipts` row with a random verification code; writes the `platform_fee_ledger` row (`earned`); stores the fee, net and Paystack fee on the payment; creates notifications for tenant and landlord; and schedules the receipt PDF job. If the amount, currency or the split reported by Paystack does not match, the payment is set `needs_review` and nothing else changes.
4. Whole invoices only. There is no partial online payment, no autopay, no cash or offline payment (those endpoints return 410).
5. Failure: the payment becomes `failed` with a plain reason; the tenant can try again. A job sets `initiated` payments older than 24 hours to `expired` and re-checks `pending` ones every 5 minutes.
6. Move-in payment success also advances the application to `ready_for_move_in`.

**Receipts:** sequential per landlord and year (`RCP-2026-0001`), gapless (counter locked inside the payment transaction; a test runs twenty parallel payments), random verification code, immutable, tenant copy without the fee. Public verification shows only number, amount, date and property name.

**Refunds:** an admin requests, a **different** admin approves, then the Paystack refund is called. The fee ledger gets a `reversed` row for the refunded share. The receipt is not edited: a reversal row is created.

### 7.4 Invoices
- **Generation (job):** for every pending or active tenancy, create the next invoice **14 days before** the due date (setting). Periods follow the payment plan: annual (1 per year), bi-annual (every 6 months), quarterly (every 3 months), monthly. Amount per period = annual rent ÷ number of periods; the remainder kobo goes to the last period so the periods always add up to the annual rent. Service charge is split the same way. Caution deposit appears only on the move-in invoice.
- Idempotent through the unique `(tenancy_id, period_key, type)`.
- **Due date:** the first day of the period, end of day in Lagos time. `sent` becomes `overdue` after it passes.
- **Late fee:** after the landlord's grace days, one `late_fee` line is added once per overdue invoice (flat or percent of the rent line, from `landlord_rent_rules`). Late fees are not fee-bearing by default.
- **Reminders:** 7 days before, 1 day before, on the due date, and at +3 and +7 days overdue.
- **Move-in invoice:** created when the lease becomes fully signed: first period rent by plan, service charge for the period, caution deposit.
- **Manual invoices** (for example extra charges) are allowed for the landlord and for managers with `generate_invoices`, and are also paid only through Lodale.
- **Void:** landlord only, reason required, the record stays visible. A paid invoice cannot be voided (use a refund).

### 7.5 Listing screening (runs when a listing is submitted)
Rules read from `platform_settings.listing_rules`:
- minimum number of photos;
- rent more than X% below the area average (median annual rent of live listings with the same city and property type; skipped when fewer than 5 comparables);
- landlord must be ID-verified (an unverified landlord is **never** auto-approved);
- banned words in title or description;
- the same normalized address and unit already listed by another landlord;
- a photo whose SHA-256 matches a photo on another landlord's listing;
- incomplete units (missing rent, plan or deposit).
Result stored in `listing_screenings`. **Approved** goes `live` immediately; **flagged** goes `in_review` and appears in the admin Flagged queue with the reasons. A "pause auto-approval" setting sends everything to the queue. Admin actions: approve (live), request changes, reject, pause, take down (reason shown to the landlord), feature.

### 7.6 Maintenance
`new` → `acknowledged` (stops the response clock) → `assigned` → `in_progress` → `resolved` → `closed`. The tenant confirms (closed) or reopens within 7 days; with no answer after 7 days a job closes it. A manager's cost above `cost_limit_kobo` sets `cost_approval = pending` and creates an approval request. Internal comments are never returned to the tenant. Response time (created to acknowledged) and resolution time feed the landlord's score.

### 7.7 Manager permissions and scope
| Permission key | Default | Meaning |
|---|---|---|
| `view_assigned` | ON, locked | See assigned properties and their data |
| `edit_property` | ON | Edit property and unit details, photos |
| `publish_listing` | OFF | Create and publish listings |
| `review_applications` | ON | Review, shortlist, request info, schedule viewings |
| `decide_applications` | OFF | Approve or reject (otherwise Recommend) |
| `handle_maintenance` | ON | Acknowledge, assign, update, close (cost limit applies) |
| `generate_invoices` | ON | Manual invoices and reminders |
| `view_financials` | OFF | Income totals and Performance Overview |
| `create_leases` | ON | Create, send and revise leases |
| `sign_leases` | OFF | Countersign for the landlord |
| `end_tenancy` | OFF | End or terminate |
Never available to managers: payout accounts, voiding invoices or receipts, fee settings, managing managers. `cost_limit_kobo` default 5,000,000 (₦50,000), editable. Scope: `manager_properties` plus an active `manager_links` row for the landlord named in `X-Acting-For` (or the only link). A missing permission returns `403 PERMISSION_REQUIRED`. **Approval requests:** `approved_once` is consumed by the first use (`consumed_at`); `granted` adds the permission to the link; `declined` ends it. Exclusive managers cannot accept other landlords' invitations while linked. Every manager action writes `manager_activity` (never message text). Managers never receive the fee disclaimer.

### 7.8 Reviews and scores
- A review can exist only for an **ended** tenancy, one per side. Finishing the deposit step requires both reviews. They stay `pending_both` until both are submitted or 14 days pass (double blind), then become `published`.
- A subject may reply once and may flag a review. Admin can keep or hide; hiding recomputes scores. Admin never edits text.
- **Scores (computed on the server, weights stored in settings; these are the defaults):** tenant reliability = on-time payment rate 40%, condition at move-out 30%, reviews from past landlords 20%, would-rent-again 10%. Landlord score = maintenance responsiveness 35%, deposit fairness 30%, listing accuracy 20%, overall reviews 15%. Stars 1 to 5, one decimal, plus a short generated summary. Before the first completed tenancy the display is "New · ID Verified", never zero.
- Visibility: a landlord's score and reviews are public to tenants; a tenant's score and reviews are visible to a landlord only after that tenant applied to that landlord.

### 7.9 Tenancy lifecycle
`pending` (offer accepted) → `awaiting_payment` (lease fully signed, move-in invoice open) → `ready` (move-in payment confirmed) → `active` → `ended`.
**Start job** (daily 00:10 Lagos, and also right after a payment when the start date has passed): if the tenancy is `ready` and today ≥ `start_date`, in one transaction: tenancy `active`; lease `active`; unit `occupied`; the listing `rented`; create the rent invoice schedule; close other applications on the unit with "unit no longer available"; notify tenant ("Welcome home"), landlord and managers. If the move-in payment is missing on the start date, the landlord is alerted and the tenancy does not start.
**End:** landlord or manager ends it (blocked while invoices are unpaid unless waived with a reason); move-out inspection; deposit settlement; both reviews required; unit `vacant`; scores updated.

### 7.10 Soft delete, recycle bin and retention
- Soft delete (`deleted_at`) applies to users, properties, listings, documents and applications. The admin Recycle Bin lists them with days left of 30; restore returns everything linked; a purge job removes them after 30 days.
- **Never purged:** invoices, payments, receipts, the fee ledger, signed leases and their PDFs, audit logs, webhook events.
- Retention defaults (settings): alternative ID documents deleted 90 days after the decision; notifications kept 12 months; webhook payloads 12 months; audit logs kept permanently.
- Account deletion (`DELETE /me`): blocked with an active tenancy or lease; otherwise personal fields are anonymized and personal files removed, while financial records and signed leases stay for legal and tax reasons. Confirm the wording with a Nigerian lawyer.

---

## 8. Scheduled jobs (the worker)

Run in `npm run worker`. Every job takes a PostgreSQL advisory lock so it never runs twice at the same time, writes `job_runs`, and is **idempotent** (safe to re-run). A development-only `POST /dev/jobs/tick` runs due jobs now. Times are Lagos time.

| Job | Schedule | What it does |
|---|---|---|
| `scheduled_jobs` runner | every minute | Runs due rows (offer reminders at 48 h and 12 h remaining, viewing reminders at 24 h and 2 h, guarantor reminder at 48 h) |
| Offer expiry | every 5 min | Expires offers past `offer_expires_at`; notifies both |
| Guarantor expiry | hourly | Expires links after 5 days |
| Invoice generation | daily 00:05 | Creates invoices 14 days before due (7.4) |
| Overdue marking and late fees | daily 00:15 | `sent` to `overdue`; adds late-fee lines after the grace days |
| Invoice reminders | daily 08:00 | 7 days, 1 day, due date, +3 and +7 days overdue |
| Pending payments re-check | every 5 min | Calls Verify Transaction for `pending` payments and applies them |
| Payment expiry | hourly | `initiated` older than 24 hours becomes `expired` |
| Receipt PDF rendering | every minute | Renders PDFs for receipts without one |
| Reconciliation | daily 03:00 | Compares Paystack transactions with `payments`; records `reconciliation_runs`; flags mismatches (admin Action) |
| Tenancy start | daily 00:10 | See 7.9 |
| Lease expiry alerts and expiry | daily 07:00 | 90 and 30 day alerts; marks expired leases |
| Saved-search matcher | every 5 min (instant) and daily 08:00 (digest) | Matches new live listings against active saved searches; dedupes through `saved_search_matches` |
| Saved-search auto-pause | daily | Pauses searches with no activity for 60 days, with a reminder |
| Maintenance auto-close | daily | Closes `resolved` requests after 7 days without an answer |
| Recurring services | daily 07:00 | Creates reminders for due recurring services |
| Chat digest | every 15 min | Batches chat notifications into one email or SMS per thread |
| Quiet-hours release | daily 07:00 | Sends SMS and WhatsApp held during 21:00 to 07:00 |
| Notification delivery | continuous (every 10 s) | Sends queued deliveries through the providers; retries with backoff |
| Recycle bin purge | daily 02:00 | Purges items older than 30 days (never financial records) |
| Orphan files | daily 02:30 | Removes uploads never attached after 24 hours |
| ID document retention | daily 02:45 | Deletes alternative ID files 90 days after the decision |
| Token cleanup | daily | Removes expired refresh, reset and invite tokens and old idempotency keys |

---

## 9. Notifications (the one service)

**Rule:** every event is defined in one catalog file (`notifications/catalog`): key, recipients, kind, category, priority, channels, dedupe window, deep link, title and body templates. `notify()` is called inside the transaction of the action that caused it.

**Recipients.** T = the tenant, L = the landlord, M = managers whose scope **and** permission cover the item, A = admins. **The actor is never notified.** Deleted or suspended users receive nothing. External people (guarantors, invitees) receive only email, SMS or WhatsApp. A landlord never receives notifications about manager-and-tenant chat text. Titles are at most 60 characters, bodies at most 140, always with who, what and the property or unit. A missing variable fails the test; in production it falls back to a neutral phrase and never prints `undefined` or `{{...}}`.

**Kind and clearing.** `action` items are resolved automatically when the underlying state changes. `update` items are cleared when opened. The sidebar and bell use `GET /notifications/unread-counts` (see the indicator rules in the Operating Specification).

| Group | Event keys | Recipients | Kind |
|---|---|---|---|
| Viewings | `viewing_requested`, `viewing_changed` | L, M (applications) / the other party | Action |
| | `viewing_confirmed`, `viewing_reminder` (24 h, 2 h) | T, L, M | Update |
| Application | `application_submitted` | L, M (T gets a receipt) | Action |
| | `application_under_review` (once) | T | Update |
| | `info_requested` | T | Action |
| | `info_provided` | L, M | Action |
| | `recommendation_made` | L | Action |
| | `recommendation_decided` | M | Update |
| | `offer_sent`, `offer_reminder` (48 h, 12 h remaining) | T | Action |
| | `offer_extended`, `offer_withdrawn`, `application_rejected` | T | Update |
| | `offer_accepted`, `offer_declined`, `application_withdrawn` | L, M | Update |
| | `offer_expired` | T, L | Update |
| | `unit_no_longer_available` | other applicants | Update |
| Guarantor | `guarantor_invited`, `guarantor_reminder` | guarantor (outbox only) | |
| | `guarantor_confirmed`, `guarantor_expired` | T, L | Update |
| Lease | `lease_sent`, `lease_revised` | T | Action |
| | `lease_changes_requested`, `lease_signed_by_tenant` | L, M | Action |
| | `lease_fully_signed` | T, L, M | Update |
| | `addendum_proposed` | the other party | Action |
| | `addendum_executed`, `lease_expiring_90d`, `lease_expiring_30d`, `lease_terminated` | T, L, M | Update |
| | `lease_renewal_requested` | L, M | Action |
| Tenancy | `move_in_checklist_ready` | T, L, M | Action |
| | `move_in_checklist_confirmed`, `tenancy_starting_soon`, `tenancy_started` | T, L, M | Update |
| | `move_out_requested` | L, M | Action |
| | `deposit_return_ready` | T | Update |
| Money | `invoice_issued`, `invoice_due_7d`, `invoice_due_1d`, `invoice_due_today`, `invoice_overdue` | T | Action |
| | `invoice_overdue` (also) | L, M (Tenants) | Action |
| | `late_fee_added`, `invoice_voided`, `receipt_issued`, `payment_failed` | T | Update |
| | `payment_succeeded` (landlord text shows gross, fee, net) | T, L | Update |
| | `payment_needs_review`, `refund_requested` (second admin) | A | Action |
| | `invoice_disputed` | L, M | Action |
| | `dispute_resolved`, `refund_processed` | T, L | Update |
| | `payout_account_changed` (urgent, security) | L | Update |
| Maintenance | `request_created` (urgent bypasses quiet hours), `request_reopened`, `cost_approval_needed` (L only), `recurring_service_due` | L, M | Action |
| | `request_acknowledged`, `request_assigned`, `request_status_changed`, `request_comment` (tenant-visible only) | T | Update |
| | `request_resolved` | T | Action (confirm) |
| | `request_confirmed`, `request_auto_closed`, `cost_approval_decided` | L, M | Update |
| Chat | `message_received` (digest-batched), `landlord_added_to_thread` | participants | Update |
| | `thread_reported` | A | Action |
| Managers | `manager_invited` (outbox) | invitee | |
| | `manager_accepted`, `manager_declined` | L | Update |
| | `approval_requested` | L | Action |
| | `approval_decided`, `permission_changed`, `manager_suspended`, `manager_removed` | M | Update |
| Reviews | `review_window_open` | T, L | Action |
| | `review_published`, `review_reply`, `review_hidden`, `score_updated` | the parties | Update |
| | `review_flagged` | A | Action |
| Search | `saved_search_match`, `saved_home_price_changed`, `saved_home_unavailable`, `saved_search_paused` | T | Update |
| Listings | `listing_submitted`, `listing_auto_approved`, `listing_flagged` (landlord sees "in review"), `listing_approved`, `listing_changes_requested`, `listing_rejected`, `listing_paused`, `listing_taken_down` | L | Update |
| | `listing_flagged` (admin copy) | A | Action |
| Account | `welcome`, `id_document_approved`, `id_document_rejected` (reason), `account_suspended`, `account_reactivated` | the user | Update |
| | `password_changed`, `new_login` (security, cannot be turned off) | the user | Update |
| | `id_document_submitted` | A | Action |
| Admin | `support_ticket_new`, `support_ticket_urgent`, `support_reply_from_user` | A | Action |
| | `support_reply_from_admin` | the user | Update |
| | `setting_change_needs_approval` | A senior | Action |
| | `platform_service_down` | A | Action |

**Delivery.** In-app always. Email, SMS and WhatsApp follow each user's matrix. Payment and security categories cannot be switched off for in-app. Quiet hours 21:00 to 07:00 hold non-urgent SMS and WhatsApp; `urgent` bypasses. Chat is batched (one message per thread per 15 minutes). Limit 20 outbound messages per user per hour. Dedupe by `dedupe_key` inside the event's window. Sandbox adapters write to `backend/.data/outbox` and show in `/dev/outbox` outside production. A **test notification** exercises every enabled channel.

---

## 10. Paystack

Before writing any Paystack code, **read the current Paystack documentation** and confirm each name below. Use the official API only from the server. The secret key never reaches the frontend; the frontend gets only the public key.

| Need | Paystack feature (confirm the exact endpoint and parameters) | Our use |
|---|---|---|
| Start a payment | Initialize Transaction | Amount in kobo, email, reference, callback URL, metadata, channels, subaccount and transaction charge |
| Confirm a payment | Verify Transaction | Used by the status endpoint, the re-check job and the reconciliation job |
| Webhooks | Events with the `x-paystack-signature` header (HMAC SHA512 of the **raw body** with the secret key) | `charge.success` (apply the payment), refund events, transfer or settlement events, dispute events, dedicated-account events when enabled |
| Landlord payouts | Subaccounts and transaction splits | One subaccount per landlord, created when they add a payout account |
| Bank details | List Banks and Resolve Account Number | `GET /banks`, `POST /payout-accounts/resolve` |
| Refunds | Refund | Maker-checker, then the API call |
| Per-tenancy bank transfer account | Dedicated Virtual Accounts (needs Paystack approval) | Behind `PAYSTACK_DVA_ENABLED`; payments on that channel are matched to the tenancy and applied to the oldest unpaid invoices |

**Webhook handling:** read the raw body; verify the signature with a constant-time comparison (reject with 401 otherwise); insert into `webhook_events` using the unique event id (a duplicate returns 200 and does nothing); for `charge.success` call `applyPayment`; unknown events are stored and ignored; always return 200 quickly after storing. **Test mode:** use Paystack test keys and the documented test cards and bank transfer. `npm run paystack:test-webhook` sends a locally signed event so the webhook path can be tested without Paystack reaching your computer; the status-check path and the pending-payments job record a payment even when the webhook never arrives. Write `docs/backend/paystack-test-checklist.md` (cards, tunnel such as ngrok, where to set the webhook URL in the Paystack dashboard).

**Items that need Paystack or your business account:** live keys and settlement, permission to collect rent and split it between landlords and Lodale (subaccounts), approval of dedicated virtual accounts, and a check of Paystack's processing fee against the 3%.

---

## 11. Security

| Area | Rule |
|---|---|
| Access | Every route has role, ownership and scope checks. IDOR tests on every `:id` route for every role. Unknown or invisible resources answer 404 |
| Passwords | bcrypt or argon2 with a sane cost; the password rules from the sign-up screen; breached-password check optional |
| Tokens | Hashed refresh tokens with rotation and reuse detection; all invite, reset and verification tokens stored hashed, single use, with expiry |
| Two-factor | TOTP; required for admins; secrets encrypted with `ENCRYPTION_KEY` |
| Sensitive data | **No full NIN stored** (only the last four digits and an HMAC hash with `NIN_HASH_SECRET`). No full bank account number stored. No card data ever. 2FA secrets encrypted. Responses never contain `password_hash`, token hashes, the NIN hash or secrets. A test scans response bodies for forbidden fields |
| Rate limits | Login (IP and account), NIN lookup (3 per day per device, IP and NIN hash), OTP, password reset, receipt and agreement verification, webhooks (generous), uploads |
| Input | Validation on every route; parameterized SQL only; size limits on bodies; file checks (type, size, magic bytes, virus-scan hook) |
| Headers and CORS | helmet, a CORS allowlist from `CORS_ORIGINS`, HTTPS in production |
| Webhooks | Signature check, idempotency, raw body handling, replay safe |
| Audit | Every admin write, every sensitive manager and landlord action (payout change, fee acceptance, permission change, void, refund request) writes `audit_logs` in the same transaction |
| Logging | Structured logs with the request id. No tokens, passwords, NINs, card data or full emails in logs |
| Secrets | Only in `.env` and the host's secret store. Never committed, never printed |
| Privacy | Manager and tenant chats unreadable by the landlord (enforced in the query layer and tested). Public profiles follow 7.8. Data export and deletion endpoints. NDPA 2023 consent and purpose records are stored |
| Dependencies | `npm audit` clean of high severity; pinned lockfile |

---

## 12. Testing and quality

- **Test databases:** automated tests run only on `lodale_it` (or a temporary `lodale_test_run`), rebuilt from zero with all migrations, never on `lodale_dev`. The fixture builder creates users and data **through the real API** (sign-up with the sandbox NINs, admin through the same logic as `admin:create`). Fixtures refuse to run on any other database.
- **Unit tests:** money and fee engine (1 kobo, odd kobo, ₦350,000 gives ₦10,500, ₦1,000,000 gives ₦30,000, only rent lines carrying the fee, changed rates, rounding), invoice schedules per payment plan (remainder to the last period), amount in words, code generation, recipient resolver, template renderer (no leftover variables across the whole catalog), state-machine transitions (every allowed and every forbidden one), screening rules.
- **API tests per area:** success, validation errors, wrong role, wrong owner (IDOR), wrong state, idempotency.
- **Payment tests:** initialize with the correct kobo fee, subaccount and charge in the Paystack request (Paystack client mocked with fixtures built from the documentation); webhook idempotency (duplicate creates one receipt and one ledger row); wrong signature 401; wrong amount `needs_review`; status-check path applies a payment when the webhook never arrives; receipt numbering under twenty parallel payments; refund maker-checker (same admin cannot approve) and fee reversal; legacy and offline endpoints return 410; production refuses a landlord without a payout account.
- **Security tests:** response-body secret scan; admin routes forbidden to others; login separation (admins cannot use `/auth/login`, others cannot use `/auth/admin/login`, `/auth/register` cannot create admins); the fee gate (blocked, accepted, new session asks again, version change asks again, managers and admins exempt); manager scope and permissions; `ACTING_FOR_REQUIRED`; landlord cannot read manager-tenant chat.
- **Job tests:** every job idempotent, run twice with the same result; time moves through a **test-only time hook that does not exist in production**.
- **Migration tests:** apply from zero; checksum test; `db:verify` (foreign keys, orphans, duplicate emails, invalid roles, money mismatches, ledger equals payments' fees, receipts match payments).
- **Contract tests:** `npm run qa:contract` checks live responses against `openapi.yaml`.
- **Integration:** the frontend's Playwright suites run against the backend on `lodale_it`.
- Test counts are reported per stage.

---

## 13. Operations

- **Backups:** `pg_dump` of the database plus the storage folder or bucket. A restore test (restore into a fresh database and run `db:verify`) is part of the go-live checklist.
- **Commands:** `db:migrate`, `db:status`, `db:verify`, `db:reset:dev` (refuses unless the database is `lodale_dev` or `lodale_it`, requires `--confirm=<name>`, backs up first, keeps the schema), `storage:purge`, `admin:create` (no NIN: name, email, password typed with hidden input), `worker`, `paystack:test-webhook`, `dev:it` (a second API on port 5051 against `lodale_it`).
- **Go-live checklist** (`docs/backend/go-live.md`): environment variables set; HTTPS and CORS; webhook URL registered in Paystack; live keys and the Paystack approvals; real providers for NIN, email, SMS and WhatsApp; storage on S3; backups and monitoring; no test accounts; legal text approved; migrations applied to the production database; the worker running.

---

## 14. Build order and definition of done

| Stage | Contents |
|---|---|
| 0 | Safety: backups, branch, read the existing schema and routes, `docs/backend/gap-db.md` and `gap-api.md` against this document |
| 1 | Database foundations: migration runner and checks, users and sessions, invitations, identity, fee acknowledgement, files and storage, audit log, settings, notification tables and service skeleton, job runner |
| 2 | Properties, units, photos, screening, listings, search, favourites, saved searches, dashboards data |
| 3 | Viewings, applications and the state machine, guarantor, tenancies, leases and versions, signatures, documents, PDFs |
| 4 | Invoices, jobs, payments, Paystack, receipts, fee ledger, refunds, finance endpoints, scores |
| 5 | Maintenance, chat, support, managers and approvals, reviews, all notification events |
| 6 | Admin: users, verifications, listings, reviews, support, payments, audit log, settings, recycle bin, admin invitations |
| 7 | Hardening: security sweep, performance (EXPLAIN the ten heaviest queries, indexes), contract tests, integration with the frontend, backup and restore test, go-live document |

**A stage is done when:** its endpoints match the contract and pass the live contract test; all unit, API, job and security tests for it pass on `lodale_it`; migrations pass twice in a row and `db:verify` is clean; `docs/backend/progress.md` and `docs/backend-contract` are updated; the work is committed and tagged.

---
