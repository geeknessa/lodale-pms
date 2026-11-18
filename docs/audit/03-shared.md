# Folder Audit: `shared/`

## 1. Purpose & Relationship to Other Folders

- **`shared/` (`@lodale/shared`)**: Single source of truth for TypeScript types, Zod validation schemas (API request/response contracts), kobo-based integer money math, Lagos (`Africa/Lagos`, UTC+1) date/time helpers, rent schedule/late-fee calculators, and Nigerian reference data (states, cities, 774 LGAs, property/unit/amenity enums).
- **Relationship to `backend/` & `web/`**: Configured as an npm workspace in root `package.json`; imported via `@lodale/shared` (`shared/src/index.ts`) by both `backend/` (validation, business math, responses) and `web/` (forms, API response validation, formatting).
- **Relationship to `legacy/` & `lodale-web/`**: No imports from or dependencies on `legacy/` or `lodale-web/`.

---

## 2. File-by-File Inventory (`50` files)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `shared/package.json` | `@lodale/shared` manifest (`zod` dep; `typecheck`, `lint`, `test` scripts). | `exports["."]` -> `./src/index.ts` | Root, `backend`, `web` | Used |
| `shared/tsconfig.json` | Extends `../tsconfig.base.json`. | — | `npm run typecheck` | Used |
| `shared/vitest.config.ts` | Vitest Node test environment config. | Default config | `npm run test` | Used |
| `shared/src/index.ts` | Barrel file re-exporting all contracts, helpers, and data modules. | Re-exports 23 contracts, 4 helpers, 3 data files | All `@lodale/shared` imports | Used |
| `shared/src/http.ts` | Standard API error codes, error envelope schema, and pagination wrapper. | `ERROR_CODES`, `ErrorCode`, `errorEnvelopeSchema`, `paginated` | `backend` (`errors.ts`, `errorHandler.ts`), `web` (`api.ts`, `errorMessage.ts`) | Used |
| `shared/src/http.test.ts` | Unit tests for `errorEnvelopeSchema` and `paginated`. | — | Vitest | Used |
| `shared/src/money.ts` | Integer kobo math, Naira formatting, platform/Paystack fees, first-invoice builder. | `toKobo`, `fromKobo`, `formatNaira`, `annualiseRentKobo`, `rentPlanText`, `platformFeeKobo`, `lettingFeeKobo`, `paystackFeeKobo`, `grossUpForPaystack`, `firstInvoiceLines` | `backend` (`seed.ts`, `riskFlags.ts`, `pdf.service.ts`), `web` (`Payments`, `Rent`, `Receipts`, `Fees`, etc.) | Used |
| `shared/src/money.test.ts` | Unit tests for kobo conversion, Paystack gross-up, and fees. | — | Vitest | Used |
| `shared/src/rentHelpers.ts` | Rent period date stepping, multi-version lease schedule, invoice lines, late fees. | `addPeriods`, `nextPeriodStart`, `nextScheduledPeriod`, `nextInvoiceDate`, `rentInvoiceLines`, `lateFeeKobo` | `backend` (worker, `tenancies.service.ts`), `web` (`Rent.tsx`) | Used |
| `shared/src/rentHelpers.test.ts` | Unit tests for rent helpers & late fees. | — | Vitest | Used |
| `shared/src/time.ts` | Lagos (`Africa/Lagos`) date/time formatting and viewing-slot validation. | `LAGOS_TIME_ZONE`, `lagosLocalToIso`, `lagosToday`, `addDays`, `formatLagos`, `VIEWING_TIME_SLOTS`, `viewingTimeProblem` | `backend` (`seed.ts`, `smoke.ts`, viewings, worker), `web` (`Admin*`, inbox) | Used |
| `shared/src/time.test.ts` | Unit tests for Lagos timezone conversions. | — | Vitest | Used |
| `shared/src/contracts/admin.ts` | Admin overview, users, audit log, settings bounds/defaults, public fees & contact schemas. | `adminOverviewSchema`, `ADMIN_LIMITS`, `SUSPENDED_SIGN_IN_MESSAGE`, `DEFAULT_BANNED_PHRASES`, `DEFAULT_RISK_RULES`, `adminSettingsSchema`, `publicFeesSchema`, `publicContactSchema` | `backend` (`admin.*`), `web` (`Admin*.tsx`, `Contact.tsx`, `Fees.tsx`) | Used |
| `shared/src/contracts/applications.ts` | Application statuses, actions, submission/decision schemas. | `ApplicationStatus`, `OPEN_APPLICATION_STATUSES`, `PROFILE_ACCESS_DAYS`, `submitApplicationSchema`, `applicationDetailSchema` | `backend` (`applications.*`), `web` (`Applications*`) | Used |
| `shared/src/contracts/auth.ts` | Roles, user statuses, login/password/reset/refresh/session schemas. | `Role`, `UserStatus`, `loginRequestSchema`, `passwordSchema`, `authSessionResponseSchema` | `backend` (`auth.routes.ts`, `jwt.ts`), `web` (`Login`, `ForgotPassword`, `ResetPassword`) | Used |
| `shared/src/contracts/auth.test.ts` | Unit tests for auth/password schemas. | — | Vitest | Used |
| `shared/src/contracts/conversations.ts` | Direct messaging threads & message schemas. | `sendMessageSchema`, `conversationListResponseSchema`, `conversationDetailSchema` | `backend` (`conversations.*`), `web` (`Messages.tsx`) | Used |
| `shared/src/contracts/endOfTenancy.ts` | Lease renewal offers, move-out notices, deposit deductions, mutual reviews. | `createRenewalSchema`, `moveOutPayloadSchema`, `submitReviewSchema`, `reviewFlagSchema` | `backend` (`endOfTenancy.*`), `web` (`MoveOutForm`, `TenancyDetail`, `AdminReviewFlags`) | Used |
| `shared/src/contracts/endOfTenancy.test.ts` | Unit tests for end-of-tenancy schemas. | — | Vitest | Used |
| `shared/src/contracts/fields.ts` | Shared Zod preprocessors and "acting on behalf" actor metadata. | `emptyToNull`, `optionalText`, `optionalPhone`, `optionalEmail`, `actorOnBehalfSchema`, `formatActorOnBehalf` | `shared/src/contracts/*`, `web` (`ViewingCard`, `RepairDetail`, `TenancyDetail`) | Used |
| `shared/src/contracts/fields.test.ts` | Unit tests for field preprocessors. | — | Vitest | Used |
| `shared/src/contracts/files.ts` | Signed file URL response schema (`url`, `expiresAt`). | `signedUrlResponseSchema`, `SignedUrlResponse` | **None** (`shared/src/index.ts` only) | **Unused** |
| `shared/src/contracts/health.ts` | API health check response schema. | `HealthResponse` | `backend` (`health.routes.ts`), `web` (`Status.tsx`) | Used |
| `shared/src/contracts/identity.ts` | NIN-first signup, OTP, alternative ID verification schemas & status labels. | `DUPLICATE_NIN_MESSAGE`, `ID_VERIFICATION_STATUS_LABELS`, `SignupAttemptResponse`, `ninLookupSchema`, `altIdSubmitSchema` | `backend` (`identity.*`), `web` (`SignUp`, `AdminUsers`, `AdminVerifications`) | Used |
| `shared/src/contracts/identity.test.ts` | Unit tests for identity signup schemas. | — | Vitest | Used |
| `shared/src/contracts/invoices.ts` | Invoice statuses, line types, payees, detail schemas. | `InvoiceStatus`, `InvoiceLineType`, `InvoiceLinePayee`, `invoiceDetailSchema` | `backend` (`payments.service.ts`), `web` (`Rent`, `TenancyDetail`) | Used |
| `shared/src/contracts/listings.ts` | Public/landlord listings, search filters, compare limits, saved searches, risk flags. | `ListingStatus`, `PUBLIC_LISTING_FORBIDDEN_KEYS`, `COMPARE_MAX_LISTINGS`, `RiskFlag`, `savedSearchItemSchema`, `listingSearchQuerySchema` | `backend` (`listings/*`, `smoke.ts`), `web` (`Explore`, `CompareListings`, `Listing*`, `Saved*`) | Used |
| `shared/src/contracts/listings.test.ts` | Unit tests for listing schemas. | — | Vitest | Used |
| `shared/src/contracts/managers.ts` | Property manager roles, permissions, invites, approval requests. | `DEFAULT_MANAGER_PERMISSIONS`, `ManagerPermissionKey`, `managerInviteDetailsSchema`, `approvalRequestsResponseSchema` | `backend` (`access/*`, `managers/*`), `web` (`Managers`, `ManagerInviteAccept`, `Notifications`) | Used |
| `shared/src/contracts/managers.test.ts` | Unit tests for manager schemas. | — | Vitest | Used |
| `shared/src/contracts/me.ts` | `/me` profile, manager contexts, and update schemas. | `meResponseSchema`, `MeResponse`, `updateMeSchema` | `backend` (`userMapper.ts`, `me.routes.ts`), `web` (`AppHome`, `Account`) | Used |
| `shared/src/contracts/me.test.ts` | Unit tests for `/me` schemas. | — | Vitest | Used |
| `shared/src/contracts/notifications.ts` | Notification types and paginated list schemas. | `NotificationType`, `notificationsResponseSchema`, `Notification` | `backend` (`notifications/*`), `web` (`Notifications.tsx`) | Used |
| `shared/src/contracts/payments.ts` | Payment initiation, transfer proof, receipt summary/detail/list schemas. | `ReceiptSummary`, `receiptResponseSchema`, `receiptListResponseSchema`, `initPaymentSchema` | `backend` (`payments/*`), `web` (`Payments`, `Receipts`, `PrintableReceipt`) | Used |
| `shared/src/contracts/payout.ts` | Landlord bank payout account schemas. | `payoutAccountSchema`, `updatePayoutAccountSchema`, `PayoutAccount` | `backend` (`me.routes.ts`, `payout.routes.ts`), `web` (`Payout.tsx`) | Used |
| `shared/src/contracts/payout.test.ts` | Unit tests for payout schemas. | — | Vitest | Used |
| `shared/src/contracts/properties.ts` | Property & unit CRUD, 5-step wizard draft/step schemas, completion checklist. | `createPropertySchema`, `propertyDetailSchema`, `propertyStep1Schema`, `createUnitSchema` | `backend` (`properties/*`), `web` (`PropertiesList`, `Property*`, `ImportTenancy`) | Used |
| `shared/src/contracts/properties.test.ts` | Unit tests for property wizard schemas. | — | Vitest | Used |
| `shared/src/contracts/rentalRecord.ts` | Tenant & landlord Rental Record schemas, owed reviews, public landlord record. | `TenantRecord`, `tenantRecordSchema`, `landlordOwnRecordSchema`, `publicLandlordRecordSchema`, `OwedReview` | `backend` (`applications`, `rentalRecord`), `web` (`*Record.tsx`) | Used |
| `shared/src/contracts/repairs.ts` | Maintenance/repair statuses, creation, timeline, cost approval schemas. | `RepairStatus`, `createRepairSchema`, `repairDetailSchema` | `backend` (`repairs/*`, `seed.ts`), `web` (`Repairs`, `RepairDetail`, `RepairDialogs`) | Used |
| `shared/src/contracts/reports.ts` | Abuse report reasons and submission/admin resolution schemas. | `ReportReason`, `REPORT_REASON_LABELS`, `createReportSchema` | `backend` (`admin/*`, `reports/*`), `web` (`AdminReports`, `AdminUserDetail`) | Used |
| `shared/src/contracts/section4.test.ts` | Combined contract tests for viewings, applications, conversations. | — | Vitest | Used |
| `shared/src/contracts/support.ts` | Help & support thread schemas, context types, rate/length limits. | `SUPPORT_LIMITS`, `SUPPORT_NAME`, `createSupportThreadSchema`, `adminSupportThreadSchema` | `backend` (`support/*`), `web` (`Support`, `AdminSupport*`) | Used |
| `shared/src/contracts/tenancies.ts` | Tenancy lifecycle, lease offer/signing, imported tenancy claim/dispute schemas. | `TenancySource`, `claimDetailsSchema`, `tenancyDetailSchema`, `importTenancySchema` | `backend` (`tenancies/*`), `web` (`Tenancies`, `TenancyDetail`, `ClaimTenancy`, `ImportTenancy`, `LeaseOfferForm`, `PrintableLease`) | Used |
| `shared/src/contracts/viewings.ts` | Viewing request, counter-propose, status, and inbox schemas. | `ViewingStatus`, `ViewingAction`, `requestViewingSchema`, `tenantViewingSchema`, `landlordViewingSchema` | `backend` (`inbox/*`, `viewings/*`), `web` (`ViewingCard`) | Used |
| `shared/src/data/lgas.ts` | All 774 Nigerian LGAs grouped by state, state capital coordinates, helpers. | `NIGERIA_LGAS`, `STATE_CAPITALS`, `lgasFor`, `isLgaOf` | `backend` (`properties.routes.ts`), `web` (`listings.ts`, `Explore`, `Property*`) | Used |
| `shared/src/data/lgas.test.ts` | Verifies 774 LGA counts and state key alignment. | — | Vitest | Used |
| `shared/src/data/nigeria.ts` | Nigerian states/cities map, phone normalization/validation, masking. | `NIGERIAN_STATES_CITIES`, `ALL_NIGERIAN_STATES`, `normalizeNigerianPhone`, `maskEmail`, `maskPhone` | `backend` (`tenancies.service.ts`), `web` (`listings.ts`, `Account`, `Explore`, `Property*`) | Used |
| `shared/src/data/nigeria.test.ts` | Unit tests for Nigerian phone validation and masking. | — | Vitest | Used |
| `shared/src/data/property.ts` | Property/unit/amenity/rent-period enums, labels, legacy amenity mapper, upload limits. | `PropertyType`, `Amenity`, `AMENITY_LABELS`, `mapLegacyAmenities`, `UnitType`, `RentPeriod`, `UPLOAD_LIMITS` | `backend` (`seed.ts`, `uploads.ts`), `web` (`Explore`, `PropertyWizard`, etc.) | Used |

