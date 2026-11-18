# Folder Audit: `legacy/`

## 1. Purpose & Relationship to Other Folders

- **`legacy/`**: Archived snapshot of the pre-rebuild JavaScript/JSX Lodale application (`legacy/README.md`: *"Read-only reference of the pre-rebuild JavaScript app. Not built, not run, not imported. Deleted after the walkthrough."*). Contains `legacy/backend/` (Express + raw `pg` SQL + JS) and `legacy/web/` (React 19 + Vite + Tailwind v4 + JSX).
- **Relationship to active workspaces (`web/`, `backend/`, `shared/`):**
  - Root `package.json` defines workspaces `["shared", "backend", "web"]` only. `legacy/` is not a workspace and nothing in `web/`, `backend/`, or `shared/` imports or runs any file from `legacy/`.
  - `backend/` is the TypeScript + Prisma + Vitest rebuild of `legacy/backend/`.
  - `web/` is the TypeScript + React 19 + Vite + Tailwind v4 rebuild of `legacy/web/`.
- **Relationship to `lodale-web/`:** `lodale-web/` is a leftover directory from the `origin/Landlord/Tenant-Dashboard` merge containing 3D `.glb` and `.png` assets (outside workspaces).

---

## 2. File-by-File Inventory (`203` files, excluding `node_modules` and `dist`)

> **Global note:** None of the files in `legacy/` are imported by `web/`, `backend/`, `shared/`, or root `package.json`.

### A. Root (`1 file`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `legacy/README.md` | States `legacy/` is a read-only reference of the pre-rebuild JS app to be deleted after walkthrough. | — | None | Legacy |

### B. `legacy/backend/` (`58 files`)

| Path | What it does | Key functions / exports / endpoints / tables | Used by | Status |
|---|---|---|---|---|
| `legacy/backend/.env.example` | Example environment variable template for legacy Express backend. | Env vars (names only): `DATABASE_URL`, `PORT`, `NODE_ENV`, `JWT_SECRET`, `CORS_ORIGIN`, `UPLOADS_DIR`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SEED_PASSWORD`, `CLOUDINARY_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `FRONTEND_URL`, `PAYSTACK_*` | None | Legacy |
| `legacy/backend/.npmrc` | npm config (`fund=false`). | — | None | Legacy |
| `legacy/backend/package.json` | Package manifest (`lodale-backend`, Express, `pg`, `bcryptjs`, `jsonwebtoken`, `cloudinary`, `resend`, `zod`, Jest). | Scripts: `start`, `dev`, `db:seed`, `smoke`, `test`, `test:scripts` | None | Legacy |
| `legacy/backend/package-lock.json` | npm lockfile for `legacy/backend` (231,132 B). | — | None | Legacy |
| `legacy/backend/scripts/seed.js` | CLI script to seed sample users, properties, applications, and leases. | Tables: `users`, `properties`, `landlord_profiles`, `tenant_profiles` | None | Legacy |
| `legacy/backend/scripts/smoke.js` | CLI smoke-test script exercising legacy API endpoints. | HTTP checks against `/api/health`, `/api/auth`, `/api/properties`, etc. | None | Legacy |
| `legacy/backend/src/server.js` | Express entry point configuring CORS, Helmet, rate limit, Paystack webhook, DB init, auto-approval worker, and 14 `/api/*` routers. | Default export `app`; mounts `/api/auth`, `/api/properties`, `/api/admin`, `/api/users`, `/api/profile`, `/api/support`, `/api/applications`, `/api/chat`, `/api/leases`, `/api/rent`, `/api/maintenance`, `/api/notifications`, `/api/inspections`, `/api/ratings`, `GET /api/health` | None | Legacy |
| `legacy/backend/src/db/db.js` | `pg.Pool` setup and `initDb()` applying `schema.sql`, idempotent `ALTER TABLE` migrations, and admin seed. | `pool`, `initDb`; tables: core + `property_blocks`, `property_units`, `support_messages` | None | Legacy |
| `legacy/backend/src/db/schema.sql` | Base PostgreSQL DDL (320 lines). | `users`, `properties`, `property_amenities`, `landlord_profiles`, `tenant_profiles`, `listing_approval_queue`, `property_applications`, `leases`, `chat_messages`, `rent_invoices`, `rent_payments`, `maintenance_requests`, `notifications`, `property_inspections`, `ratings`, `saved_properties`, `used_tokens` | None | Legacy |
| `legacy/backend/src/db/migrations/001_rent_payments_paystack_ref_uniq.sql` | Partial unique index `rent_payments_paystack_ref_uniq` on `rent_payments(reference_number)`. | Table: `rent_payments` | None | Legacy |
| `legacy/backend/src/middlewares/authMiddleware.js` | JWT auth, user status cache, and role-based access middleware. | `invalidateUserStatusCache`, `requireAuth`, `optionalAuth`, `requireRole`; table: `users` | None | Legacy |
| `legacy/backend/src/middlewares/errorMiddleware.js` | Central Express error handler. | `errorHandler` | None | Legacy |
| `legacy/backend/src/middlewares/validateMiddleware.js` | Zod validation middleware for `body`, `params`, `query`. | `validate` | None | Legacy |
| `legacy/backend/src/models/adminModel.js` | DB queries for admin pending queue, users, and recycle bin. | `AdminModel`; tables: `listing_approval_queue`, `properties`, `property_amenities`, `property_blocks`, `property_units`, `users` | None | Legacy |
| `legacy/backend/src/models/profileModel.js` | DB queries for landlord and tenant profiles. | `ProfileModel`; tables: `landlord_profiles`, `tenant_profiles` | None | Legacy |
| `legacy/backend/src/models/propertyModel.js` | DB queries for property CRUD, blocks/units, amenities, saved properties, ratings summary. | `PropertyModel`; tables: `properties`, `property_amenities`, `property_blocks`, `property_units`, `listing_approval_queue`, `landlord_profiles`, `ratings`, `saved_properties`, `users` | None | Legacy |
| `legacy/backend/src/models/ratingModel.js` | DB queries for bidirectional landlord/tenant ratings. | `RatingModel`; tables: `ratings`, `properties`, `users` | None | Legacy |
| `legacy/backend/src/models/userModel.js` | DB queries for user lookup, creation, updates, status. | `UserModel`; table: `users` | None | Legacy |
| `legacy/backend/src/controllers/adminController.js` | Admin moderation: review properties, manage users, recycle bin. | `adminController`; tables: `properties`, `users`, `listing_approval_queue`, `notifications` | None | Legacy |
| `legacy/backend/src/controllers/applicationController.js` | Rental application lifecycle, inspections, move-in completion (1,476 lines). | `fetchApplicationDetail`, `applyForProperty`, `getMyApplications`, `getLandlordApplications`, `getApplicationById`, `updateApplicationStatus`, `deleteLandlordApplication`, `withdrawApplication`, `requestInspection`, `scheduleInspection`, `updateInspectionOutcome`, `completeMoveIn` | None | Legacy |
| `legacy/backend/src/controllers/authController.js` | Registration, login, forgot/reset password with single-use `jti` tokens, `/me`. | `getPurposeTokenSecret`, `authController`; tables: `users`, `used_tokens` | None | Legacy |
| `legacy/backend/src/controllers/chatController.js` | Direct messaging between tenants and landlords. | `getConversations`, `getMessages`, `sendMessage`, `deleteConversation`; tables: `chat_messages`, `users`, `notifications` | None | Legacy |
| `legacy/backend/src/controllers/inspectionController.js` | Standalone property inspection listing, creation, status updates. | `getMyInspections`, `createInspection`, `updateInspection`; tables: `property_inspections`, `property_applications`, `properties`, `notifications`, `users` | None | Legacy |
| `legacy/backend/src/controllers/leaseController.js` | Lease generation, digital signing (with IP capture), listing, updates. | `generateLease`, `signLease`, `getMyLeases`, `getLeaseById`, `updateLeaseStatus`; tables: `leases`, `property_applications`, `properties`, `rent_invoices`, `notifications`, `users` | None | Legacy |
| `legacy/backend/src/controllers/maintenanceController.js` | Maintenance request creation, listing, and status/cost updates. | `createRequest`, `getMyRequests`, `updateRequestStatus`; tables: `maintenance_requests`, `leases`, `properties`, `property_applications`, `notifications`, `users` | None | Legacy |
| `legacy/backend/src/controllers/notificationController.js` | In-app notifications CRUD. | `getNotifications`, `markAsRead`, `createNotification`, `deleteNotification`; table: `notifications` | None | Legacy |
| `legacy/backend/src/controllers/profileController.js` | Role profile CRUD, avatar upload, admin lookup. | `profileController`; tables: `users`, `landlord_profiles`, `tenant_profiles` | None | Legacy |
| `legacy/backend/src/controllers/propertyController.js` | Property CRUD, save/unsave, deletion & suspension request workflows. | `propertyController`; tables: `properties`, `property_amenities`, `property_blocks`, `property_units`, `listing_approval_queue`, `leases`, `saved_properties`, `notifications`, `users` | None | Legacy |
| `legacy/backend/src/controllers/ratingController.js` | Get/submit bidirectional ratings tied to leases/properties. | `ratingController`; tables: `ratings`, `leases`, `properties`, `users` | None | Legacy |
| `legacy/backend/src/controllers/rentController.js` | Rent invoicing, manual payments, Paystack init/verify/webhook, receipt signing (2,104 lines). | `normalizeInvoiceStatus`, `getExpectedInvoiceAmount`, `getMyInvoices`, `getInvoiceByApplication`, `getInvoicesByLease`, `createInvoice`, `recordPayment`, `initializePaystackPayment`, `verifyPaystackPayment`, `handlePaystackWebhook`, `getLandlordReceipts`, `signReceipt`, `sendReceipt`, `getBanksList` | None | Legacy |
| `legacy/backend/src/controllers/userController.js` | Account profile, landlord's tenants, deactivation, restoration fee, password/email change, tenant invite. | `userController`; tables: `users`, `tenant_profiles`, `leases`, `properties`, `property_applications`, `rent_invoices` | None | Legacy |
| `legacy/backend/src/routes/admin.js` | Admin moderation routes (`/api/admin`). | `GET /properties/pending`, `/properties`, `/properties/requests`, `POST /properties/:id/review`, `approve-deletion`, `reject-deletion`, `approve-suspension`, `reject-suspension`, `GET /users`, `PATCH /users/:id/status`, `DELETE /users/:id`, `GET /recycle-bin`, `POST /recycle-bin/restore` | None | Legacy |
| `legacy/backend/src/routes/applications.js` | Rental application & inspection/move-in routes (`/api/applications`). | `POST /`, `GET /me`, `GET /landlord`, `GET /:id`, `PATCH /:id/status`, `DELETE /landlord/:id`, `DELETE /:id`, `POST /:id/inspections/request`, `POST /:id/inspections/schedule`, `PATCH /:id/inspections/:inspId`, `POST /:id/move-in` | None | Legacy |
| `legacy/backend/src/routes/auth.js` | Auth routes (`/api/auth`). | `POST /register`, `/login`, `/forgot-password`, `/reset-password`, `GET /me` | None | Legacy |
| `legacy/backend/src/routes/chat.js` | Chat routes (`/api/chat`). | `GET /conversations`, `POST /`, `GET /:partnerId`, `DELETE /:partnerId` | None | Legacy |
| `legacy/backend/src/routes/inspections.js` | Inspection routes (`/api/inspections`). | `GET /`, `POST /`, `PATCH /:id` | None | Legacy |
| `legacy/backend/src/routes/leases.js` | Lease routes (`/api/leases`). | `POST /generate`, `PATCH /:id/sign`, `GET /me`, `GET /:id`, `PATCH /:id` | None | Legacy |
| `legacy/backend/src/routes/maintenance.js` | Maintenance routes (`/api/maintenance`). | `POST /`, `GET /`, `PATCH /:id` | None | Legacy |
| `legacy/backend/src/routes/notifications.js` | Notification routes (`/api/notifications`). | `GET /`, `PATCH /:id/read`, `DELETE /:id`, `POST /` | None | Legacy |
| `legacy/backend/src/routes/profile.js` | Profile routes (`/api/profile`). | `GET /`, `PUT /`, `POST /avatar`, `GET /landlord/:userId`, `GET /tenant/:userId` | None | Legacy |
| `legacy/backend/src/routes/properties.js` | Property routes (`/api/properties`). | `GET /`, `/landlord/:landlordId`, `/saved`, `/:id`, `POST /`, `PUT /:id`, `PATCH /:id/status`, `request-deletion`, `request-suspension`, `save`, `DELETE /:id/save`, `DELETE /:id` | None | Legacy |
| `legacy/backend/src/routes/ratingRoutes.js` | Rating routes (`/api/ratings`). | `GET /user/:userId`, `POST /` | None | Legacy |
| `legacy/backend/src/routes/rent.js` | Rent & Paystack routes (`/api/rent`). | `GET /banks`, `/invoices`, `/invoice/application/:applicationId`, `/invoices/lease/:leaseId`, `POST /invoice`, `/pay/:invoiceId`, `/paystack/initialize/:invoiceId`, `/paystack/verify`, `/paystack/webhook`, `GET /receipts`, `POST /receipts/:paymentId/sign`, `/send` | None | Legacy |
| `legacy/backend/src/routes/support.js` | Inline support chat routes (`/api/support`). | `GET /`, `POST /`, `GET /admin/threads`, `POST /admin/reply`; tables: `support_messages`, `notifications`, `users` | None | Legacy |
| `legacy/backend/src/routes/users.js` | User account routes (`/api/users`). | `GET /me`, `PUT /me`, `GET /tenants`, `POST /me/deactivate`, `pay-restoration-fee`, `PUT /me/change-password`, `POST /me/request-email-change`, `verify-email-change`, `invite-tenant` | None | Legacy |
| `legacy/backend/src/services/autoApprovalService.js` | Background polling worker auto-approving low-risk queued properties. | `autoApprovalService` | None | Legacy |
| `legacy/backend/src/services/emailService.js` | Resend transactional email sender with console fallback. | `isEmailEnabled`, `sendEmail`, `sendVerificationCodeEmail`, `sendPasswordResetEmail`, etc. | None | Legacy |
| `legacy/backend/src/services/paystackService.js` | Paystack REST client (banks, subaccounts, init/verify, webhook HMAC). | `paystackFetch`, `listBanks`, `resolveBankCode`, `createOrUpdateSubaccount`, etc. | None | Legacy |
| `legacy/backend/src/services/propertyVerificationService.js` | Automated property risk scoring & verification engine (898 lines). | `PropertyVerificationService` | None | Legacy |
| `legacy/backend/src/services/uploadService.js` | Image upload abstraction (Cloudinary in prod, local disk in dev). | `getUploadsDir`, `isCloudinaryEnabled`, `uploadImage`, `uploadService` | None | Legacy |
| `legacy/backend/src/utils/asyncHandler.js` | Express async route wrapper. | `asyncHandler` | None | Legacy |
| `legacy/backend/src/utils/statusConstants.js` | Canonical status constants and transition maps. | `APPLICATION_STATUS`, `ALLOWED_APPLICATION_TRANSITIONS`, `INVOICE_STATUS`, `LEASE_STATUS`, `INSPECTION_STATUS`, `APPLICATION_STATUS_LABELS` | None | Legacy |
| `legacy/backend/src/utils/validationSchemas.js` | Zod validation schemas (262 lines). | `registerSchema`, `loginSchema`, `updateUserSchema`, `sendMessageSchema`, `applyPropertySchema`, etc. | None | Legacy |
| `legacy/backend/tests/autoApproval.test.js` | Standalone test script for `PropertyVerificationService`. | Tests `PropertyVerificationService`, `PropertyModel` | None | Legacy |
| `legacy/backend/tests/autoApprovalDelay.test.js` | Standalone test script for delayed auto-approval timing. | Tests `PropertyVerificationService`, `autoApprovalService` | None | Legacy |
| `legacy/backend/tests/e2eApiAutoApproval.test.js` | Standalone Supertest E2E script for property auto-approval. | Tests `app` (`server.js`) | None | Legacy |
| `legacy/backend/tests/run02Security.test.js` | Jest security test suite. | Jest + Supertest | None | Legacy |
| `legacy/backend/tests/securityFixes.test.js` | Comprehensive Jest security regression suite (2,455 lines). | Jest + Supertest | None | Legacy |

### C. `legacy/web/` (`144 files`)

#### Config, Entry & Styles (`10 files`)
| Path | What it does | Key exports / symbols | Used by | Status |
|---|---|---|---|---|
| `legacy/web/.oxlintrc.json` | Oxlint configuration. | — | None | Legacy |
| `legacy/web/index.html` | Vite HTML entry with CSP headers and `#root` mount. | Loads `/src/main.jsx` | None | Legacy |
| `legacy/web/package.json` | Package manifest (`lodale-web`, React 19, Vite 8, Tailwind v4, GSAP, Leaflet). | Scripts: `dev`, `server`, `build`, `lint`, `preview` | None | Legacy |
| `legacy/web/package-lock.json` | npm lockfile (68,697 B). | — | None | Legacy |
| `legacy/web/README.md` | Legacy web README documenting `VITE_API_BASE_URL`. | — | None | Legacy |
| `legacy/web/vite.config.js` | Vite config with `/uploads` proxy to `:5050`. | `defineConfig(...)` | None | Legacy |
| `legacy/web/src/main.jsx` | React DOM root mount wrapping `<App />` in `<BrowserRouter>`. | — | None | Legacy |
| `legacy/web/src/App.jsx` | Root router (439 lines) for public, auth, admin, landlord, tenant routes. | Default `App` | None | Legacy |
| `legacy/web/src/index.css` | Global CSS & Tailwind v4 entry styles (10,812 B). | — | None | Legacy |
| `legacy/web/src/lib/apiClient.js` | Fetch wrapper reading `VITE_API_BASE_URL` and `lodale_token` Bearer header. | `apiClient` | None | Legacy |

#### Public & Asset Files (`13 files`)
| Path | What it does | Size | Used by | Status |
|---|---|---|---|---|
| `legacy/web/public/favicon.svg` | Browser favicon SVG. | 5,229 B | None | Legacy |
| `legacy/web/public/icons.svg` | SVG icon sprite sheet. | 5,055 B | None | Legacy |
| `legacy/web/public/logo_black.svg` | Dark-ink Lodale SVG logo. | 4,424 B | None | Legacy |
| `legacy/web/public/logo_white.svg` | White-ink Lodale SVG logo. | 4,500 B | None | Legacy |
| `legacy/web/public/logowhite.png` | White Lodale PNG logo. | 57,435 B | None | Legacy |
| `legacy/web/public/nigerian_couple_keys.png` | Marketing photo. | 843,971 B | None | Legacy |
| `legacy/web/public/skyline_apartment.png` | Apartment skyline photo. | 945,253 B | None | Legacy |
| `legacy/web/src/assets/hero_building.png` | Hero building image. | 999,818 B | None | Legacy |
| `legacy/web/src/assets/lodale_hero.png` | Lodale hero image. | 880,159 B | None | Legacy |
| `legacy/web/src/assets/lodale_hero_building.png` | Lodale hero building image. | 940,638 B | None | Legacy |
| `legacy/web/src/assets/modern_villa.png` | Modern villa image. | 1,003,786 B | None | Legacy |
| `legacy/web/src/assets/skyline_apartment.png` | Apartment skyline image. | 945,253 B | None | Duplicate (`legacy/web/public/skyline_apartment.png`) / Legacy |
| `legacy/web/src/assets/vite.svg` | Default Vite SVG logo. | 8,710 B | None | Legacy |

#### Context, Hooks & Schemas (`6 files`)
| Path | What it does | Key exports | Used by | Status |
|---|---|---|---|---|
| `legacy/web/src/context/ThemeContext.jsx` | Light/dark theme React context. | `ThemeProvider`, `useTheme` | None | Legacy |
| `legacy/web/src/context/ToastContext.jsx` | Global toast notification provider. | `ToastProvider`, `triggerToast` | None | Legacy |
| `legacy/web/src/hooks/useSignUpForm.js` | Multi-step sign-up form state & submission hook. | `useSignUpForm` | None | Legacy |
| `legacy/web/src/hooks/useTenantQualification.js` | Tenant income/guarantor eligibility check hook. | `useTenantQualification` | None | Legacy |
| `legacy/web/src/schemas/applicationSchemas.js` | Zod schema builder for rental applications. | `getApplicationSchema` | None | Legacy |
| `legacy/web/src/schemas/authSchemas.js` | Zod schema for sign-up validation. | `signUpSchema` | None | Legacy |

#### Components (`41 files`)
| Path | What it does | Key exports | Used by | Status |
|---|---|---|---|---|
| `legacy/web/src/components/AutomatedRemindersModal.jsx` | Automated rent reminders modal. | `AutomatedRemindersModal` | None | Legacy |
| `legacy/web/src/components/Avatar.jsx` | Avatar image with initials fallback. | `Avatar` | None | Legacy |
| `legacy/web/src/components/Button.jsx` | Styled button component. | `Button` | None | Legacy |
| `legacy/web/src/components/DropdownWithOther.jsx` | Select dropdown with custom "Other" input. | `DropdownWithOther` | None | Legacy |
| `legacy/web/src/components/EmailVerificationModal.jsx` | 6-digit email verification code modal. | `EmailVerificationModal` | None | Legacy |
| `legacy/web/src/components/Footer.jsx` | Site footer. | `Footer` | None | Legacy |
| `legacy/web/src/components/HeroStandCanvas.jsx` | 3D/canvas hero visual component (451 lines). | `HeroStandCanvas` | None | Legacy |
| `legacy/web/src/components/Input.jsx` | Labeled form input component. | `Input` | None | Legacy |
| `legacy/web/src/components/InspectionCalendarModal.jsx` | Property inspection calendar modal. | `InspectionCalendarModal` | None | Legacy |
| `legacy/web/src/components/InvoiceBuilderModal.jsx` | Itemized rent invoice composer modal (773 lines). | `InvoiceBuilderModal` | None | Legacy |
| `legacy/web/src/components/LeaseBuilderModal.jsx` | Lease agreement generator modal (380 lines). | `LeaseBuilderModal` | None | Legacy |
| `legacy/web/src/components/ListingCard.jsx` | Property listing card. | `ListingCard` | None | Legacy |
| `legacy/web/src/components/ListingCardSkeleton.jsx` | Loading skeleton for `ListingCard`. | `ListingCardSkeleton` | None | Legacy |
| `legacy/web/src/components/Logo.jsx` | Logo mark, wordmark, and verified badge SVGs. | `LogoMark`, `Logo`, `VerifiedBadge` | None | Legacy |
| `legacy/web/src/components/MoveInSetupModal.jsx` | Move-in checklist & tenancy activation modal. | `MoveInSetupModal` | None | Legacy |
| `legacy/web/src/components/NavBar.jsx` | Role-aware top navigation bar (447 lines). | `NavBar` | None | Legacy |
| `legacy/web/src/components/NigerianLocationSelect.jsx` | Nigerian state/city selector. | `NigerianLocationSelect` | None | Legacy |
| `legacy/web/src/components/PageLoader.jsx` | Full-page loading spinner. | `PageLoader` | None | Legacy |
| `legacy/web/src/components/PropertyDetailMap.jsx` | Leaflet map for property location. | `PropertyDetailMap` | None | Legacy |
| `legacy/web/src/components/PropertyForm.jsx` | Re-export shim for `./PropertyForm/index.jsx`. | `PropertyForm` | None | Legacy |
| `legacy/web/src/components/PropertyView.jsx` | Property & listing detail views (992 lines). | `PropertyDetailView`, `ListingDetailView` | None | Legacy |
| `legacy/web/src/components/QuickEditPropertyModal.jsx` | Quick-edit property modal (672 lines). | `QuickEditPropertyModal` | None | Legacy |
| `legacy/web/src/components/RateLandlordModal.jsx` | Tenant rating modal for landlord. | `RateLandlordModal` | None | Legacy |
| `legacy/web/src/components/RateTenantModal.jsx` | Landlord rating modal for tenant. | `RateTenantModal` | None | Legacy |
| `legacy/web/src/components/RoleAccessPrompt.jsx` | Role mismatch access prompts. | `LandlordAccessPrompt`, `TenantAccessPrompt` | None | Legacy |
| `legacy/web/src/components/SearchableDropdown.jsx` | Filterable dropdown select. | `SearchableDropdown` | None | Legacy |
| `legacy/web/src/components/SearchableOccupationSelect.jsx` | Searchable occupation picker. | `SearchableOccupationSelect` | None | Legacy |
| `legacy/web/src/components/TenantInvoiceModal.jsx` | Tenant invoice view & Paystack/proof payment modal (408 lines). | `TenantInvoiceModal` | None | Legacy |
| `legacy/web/src/components/TenantLeaseModal.jsx` | Tenant lease review & digital signature modal (238 lines). | `TenantLeaseModal` | None | Legacy |
| `legacy/web/src/components/PropertyForm/index.jsx` | Multi-step property wizard container (420 lines). | `PropertyForm` | None | Legacy |
| `legacy/web/src/components/PropertyForm/usePropertyFormState.js` | State/validation/submission hook for `PropertyForm` (1,510 lines). | `ADD_PROPERTY_TOUR_STEPS`, `usePropertyFormState` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/LandlordProfileModal.jsx` | Landlord profile completion modal inside wizard. | `LandlordProfileModal` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/PropertyFormCapsuleNav.jsx` | Wizard step pill navigation. | `PropertyFormCapsuleNav` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/PropertyFormHeader.jsx` | Wizard header bar. | `PropertyFormHeader` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/Step1IdentityLocation.jsx` | Step 1: title, type, location. | `Step1IdentityLocation` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/Step2UnitsSpecs.jsx` | Step 2: blocks, units, specs (816 lines). | `Step2UnitsSpecs` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/Step3AmenitiesRules.jsx` | Step 3: amenities & house rules. | `Step3AmenitiesRules` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/Step4LegalPhotos.jsx` | Step 4: legal docs & photos. | `Step4LegalPhotos` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/Step5OccupancySubmit.jsx` | Step 5: occupancy, tenant requirements, submit. | `Step5OccupancySubmit` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/SubmitConfirmModal.jsx` | Submission confirmation modal. | `SubmitConfirmModal` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/SuccessOverlay.jsx` | Submission success overlay. | `SuccessOverlay` | None | Legacy |
| `legacy/web/src/components/PropertyForm/components/TourPortal.jsx` | Guided tour portal overlay. | `TourPortal` | None | Legacy |

#### Pages (`46 files`)
| Path | What it does | Key exports | Used by | Status |
|---|---|---|---|---|
| `legacy/web/src/pages/AccessDenied.jsx` | 403 access denied page. | `AccessDenied` | None | Legacy |
| `legacy/web/src/pages/Application.jsx` | Standalone rental application page (814 lines). | `Application` | None | Legacy |
| `legacy/web/src/pages/DashboardAddProperty.css` | Stylesheet for add-property view (24,096 B). | — | None | Legacy |
| `legacy/web/src/pages/ForgotPassword.jsx` | Forgot-password page. | `ForgotPassword` | None | Legacy |
| `legacy/web/src/pages/GuestDashboard.jsx` | Public landing & explore page (1,286 lines). | `GuestDashboard` | None | Legacy |
| `legacy/web/src/pages/HowItWorks.jsx` | How It Works page (557 lines). | `HowItWorks` | None | Legacy |
| `legacy/web/src/pages/Login.jsx` | Login page (582 lines). | `Login` | None | Legacy |
| `legacy/web/src/pages/ResetPassword.jsx` | Password reset page. | `ResetPassword` | None | Legacy |
| `legacy/web/src/pages/SignUp.jsx` | Multi-step sign-up page (753 lines). | `SignUp` | None | Legacy |
| `legacy/web/src/pages/AdminDashboard/AdminDashboard.jsx` | Admin console (2,969 lines). | `AdminDashboard` | None | Legacy |
| `legacy/web/src/pages/AdminDashboard/AdminSupportChat.jsx` | Admin support chat panel. | `AdminSupportChat` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/LandlordDashboard.css` | Landlord dashboard stylesheet (63,792 B). | — | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/LandlordDashboard.jsx` | Landlord dashboard shell & overview (3,101 lines). | `LandlordDashboard` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/LandlordProperties.css` | Landlord properties stylesheet (14,365 B). | — | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/LandlordProperties.jsx` | Landlord properties tab (1,187 lines). | `LandlordProperties` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/Settings.css` | Landlord settings stylesheet (10,491 B). | — | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/Settings.jsx` | Landlord account/bank/security settings (1,277 lines). | `Settings` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/Tenants.css` | Landlord tenants stylesheet (17,612 B). | — | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/Tenants.jsx` | Landlord tenants tab (1,559 lines). | `makeTenancyKey`, `Tenants` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/Landllordchat.css` | Landlord chat stylesheet (typo `Landllordchat`, 17,510 B). | — | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/Landllordchat.jsx` | Landlord chat UI (typo `Landllordchat`, 590 lines). | `LandlordChat` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordApplications.jsx` | Landlord applications pipeline UI (1,949 lines). | `LandlordApplications` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordCalendar.jsx` | Landlord calendar view (595 lines). | `LandlordCalendar` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordLeases.jsx` | Landlord leases view (676 lines). | `LandlordLeases` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordMaintenance.jsx` | Landlord maintenance view (243 lines). | `LandlordMaintenance` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordReceipts.jsx` | Landlord receipts view (805 lines). | `LandlordReceipts` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/LandlordReportModal.jsx` | Landlord portfolio report modal. | `LandlordReportModal` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/NotificationDropdown.jsx` | Header notification dropdown. | `NotificationDropdown` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/PerformanceOverview.jsx` | Portfolio occupancy & revenue KPIs widget (895 lines). | `PerformanceOverview` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/PerformanceOverviewPlaceholder.jsx` | Placeholder for `PerformanceOverview`. | `PerformanceOverviewPlaceholder` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/PropertyCarouselCard.jsx` | Property carousel card. | `PropertyCarouselCard` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/RenewalOfferModal.jsx` | Lease renewal offer modal. | `RenewalOfferModal` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/RentalIncomeChart.jsx` | Rental income chart (431 lines). | `RentalIncomeChart` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/RequestInfo.jsx` | Request detail drawer/modal. | `RequestInfo` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/TenantDetails.jsx` | Tenant profile & lease/payment view (501 lines). | `TenantDetails` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/UploadProofModal.jsx` | Ownership proof upload modal. | `UploadProofModal` | None | Legacy |
| `legacy/web/src/pages/LandlordDashboard/components/UserInfo.jsx` | Applicant profile review modal (520 lines). | `UserInfo` | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantApplications.jsx` | Tenant applications/inspections/invoices/lease pipeline (1,320 lines). | `TenantApplications` | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantChat.css` | Tenant chat stylesheet (15,503 B). | — | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantChat.jsx` | Tenant chat UI (534 lines). | `TenantChat` | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantDashboard.css` | Tenant dashboard stylesheet (50,333 B). | — | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantDashboard.jsx` | Tenant dashboard shell & overview (3,932 lines). | `TenantDashboard` | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantSearch.css` | Tenant search stylesheet (10,474 B). | — | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantSearch.jsx` | Tenant property search & saved listings (1,660 lines). | `TenantSearch` | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantSettings.css` | Tenant settings stylesheet (9,040 B). | — | None | Legacy |
| `legacy/web/src/pages/TenantDashboard/TenantSettings.jsx` | Tenant profile, guarantor & security settings (1,649 lines). | `TenantSettings` | None | Legacy |

#### Services (`16 files`) & Utils (`11 files`)
| Path | What it does | Key exports | Used by | Status |
|---|---|---|---|---|
| `legacy/web/src/services/adminService.js` | API wrapper for `/api/admin/*`. | `adminService` | None | Legacy |
| `legacy/web/src/services/applicationService.js` | API wrapper for `/api/applications/*`. | `applicationService` | None | Legacy |
| `legacy/web/src/services/authService.js` | API wrapper for `/api/auth/*`. | `authService` | None | Legacy |
| `legacy/web/src/services/chatService.js` | API wrapper for `/api/chat/*`. | `chatService` | None | Legacy |
| `legacy/web/src/services/inspectionService.js` | API wrapper for `/api/inspections/*`. | `inspectionService` | None | Legacy |
| `legacy/web/src/services/invoiceService.js` | API wrapper for `/api/rent/invoice*`. | `invoiceService` | None | Legacy |
| `legacy/web/src/services/leaseService.js` | API wrapper for `/api/leases/*`. | `leaseService` | None | Legacy |
| `legacy/web/src/services/maintenanceService.js` | API wrapper for `/api/maintenance/*`. | `maintenanceService` | None | Legacy |
| `legacy/web/src/services/notificationService.js` | API wrapper for `/api/notifications/*`. | `notificationService` | None | Legacy |
| `legacy/web/src/services/profileService.js` | API wrapper for `/api/profile/*`. | `profileService` | None | Legacy |
| `legacy/web/src/services/propertyService.js` | API wrapper for `/api/properties/*`. | `propertyService` | None | Legacy |
| `legacy/web/src/services/ratingService.js` | API wrapper for `/api/ratings/*`. | `ratingService` | None | Legacy |
| `legacy/web/src/services/reminderService.js` | Client-side automated reminder scheduler. | `reminderService` | None | Legacy |
| `legacy/web/src/services/rentService.js` | API wrapper for `/api/rent/*`. | `rentService` | None | Legacy |
| `legacy/web/src/services/supportService.js` | API wrapper for `/api/support/*`. | `supportService` | None | Legacy |
| `legacy/web/src/services/userService.js` | API wrapper for `/api/users/*`. | `userService` | None | Legacy |
| `legacy/web/src/utils/actionBroadcaster.js` | Cross-tab `BroadcastChannel` event bus helper. | `broadcastAction`, `onBroadcastAction` | None | Legacy |
| `legacy/web/src/utils/avatarUtils.js` | Resolves relative `/uploads` or external avatar URLs. | `resolveAvatarUrl` | None | Legacy |
| `legacy/web/src/utils/formatters.js` | Currency, date, and rent-period formatting helpers. | `getRentPeriodSuffix`, `formatCurrency`, `formatDate` | None | Legacy |
| `legacy/web/src/utils/incomeRanges.js` | Income bracket constants & comparison helper. | `INCOME_RANGES`, `PRESET_HOUSE_RULES`, `doesIncomeMeetRequirement` | None | Legacy |
| `legacy/web/src/utils/interactionTracker.js` | Tracks local user listing interactions. | `interactionTracker` | None | Legacy |
| `legacy/web/src/utils/landlordMetrics.js` | Portfolio KPI & occupancy calculations. | `parsePaymentDateYearMonth`, `parseRentAmount`, `getPropertyStatus`, `getPropertyVacancyInfo` | None | Legacy |
| `legacy/web/src/utils/locationUtils.js` | Estimates lat/lng from Nigerian address/city/state. | `getEstimatedCoordinates` | None | Legacy |
| `legacy/web/src/utils/nigerianStatesCities.js` | Map of Nigerian states and cities. | `NIGERIAN_STATES_CITIES`, `ALL_NIGERIAN_STATES` | None | Legacy |
| `legacy/web/src/utils/propertyUtils.js` | Amenity lists and property submission helper. | `COMMON_AMENITIES`, `AMENITY_CATEGORIES`, `handlePropertySubmit` | None | Legacy |
| `legacy/web/src/utils/safeStorage.js` | Safe `localStorage` wrapper stripping large inline images. | `safeSetItem`, `safeGetItem`, `stripInlineImages` | None | Legacy |
| `legacy/web/src/utils/statusConstants.js` | Frontend status constants & labels. | `APPLICATION_STATUS`, `INVOICE_STATUS`, `LEASE_STATUS`, `INSPECTION_STATUS` | None | Legacy |

---

## 3. Large Assets (> 50 KB)
- `legacy/web/src/assets/modern_villa.png` (1,003,786 B), `hero_building.png` (999,818 B), `lodale_hero_building.png` (940,638 B), `lodale_hero.png` (880,159 B), `skyline_apartment.png` (945,253 B, duplicate of `legacy/web/public/skyline_apartment.png`), `legacy/web/public/nigerian_couple_keys.png` (843,971 B), `legacy/web/public/logowhite.png` (57,435 B).
- Plus lockfiles (`legacy/backend/package-lock.json` 231 KB, `legacy/web/package-lock.json` 69 KB) and monolithic JSX/JS files up to 203 KB.

