# Stage 2 Report — Properties, Listings, Applications, Leases & Worker

## What Changed
- **Scope & Permissions (`authMiddleware.js`)**: Enforced `resolveScope` and `requirePermission` across property, unit, application, lease, and document routes, with IDOR protection on `:id` routes.
- **Properties & Units (`routes/properties.js`, `004_*`)**: Enforced `payment_plan` (`annual`, `bi_annual`, `quarterly`, `monthly`) required on unit creation, unit duplication (`POST /api/properties/:id/units/:unitId/duplicate`), soft-delete (`DELETE /api/properties/:id`), archive blocked while an active lease exists (`409`), and saved property metadata (`PATCH /api/properties/:id/save-meta`).
- **Listing Screening (`services/screeningService.js`)**: Reads `platform_settings` (`listing_rules`), enforces minimum photos, landlord verification, banned words, duplicate address, reused photos, rent below area average (>=5 peers), and incomplete units; records `listing_screenings` and updates `properties`.
- **Saved Searches & Documents (`routes/searches.js`, `routes/documents.js`)**: CRUD for `/api/searches` (limit 10 per tenant, channels, frequency, pause/resume) and `/api/documents` (signed URLs via `storageService`, share with tenant, soft delete).
- **Background Worker (`src/worker.js`, `/api/dev/worker/tick`)**: PostgreSQL advisory-lock job runner (`job_runs` history) executing `saved_search_alerts`, `auto_pause_searches` (60d), `offer_expiry` (72h), and `lease_expiry_alerts` (90d/30d).
- **Applications, Leases & Double-Blind Reviews (`routes/applications.js`, `routes/leases.js`, `routes/ratingRoutes.js`)**: Drafts, guarantor confirmation tokens, free applicant trust summary (scoped to receiving landlord), compare (max 3), 72h offer expiry + auto-draft lease on approval, e-signature trail + signed-lease lock + addendums + end-tenancy deposit refund calculation, and 14-day double-blind reviews with reply/flag.

## Verification
- `lodale` (dev DB): Migrations `000`–`010` applied, `db:verify` passed (`191` FKs, 0 orphans).
- `backend/tests/stage1Auth.test.js`: `7/7` passing.
- `backend/tests/stage2ListingsLeases.test.js`: `1/1` end-to-end Stage 2 suite passing against `lodale_test`.

