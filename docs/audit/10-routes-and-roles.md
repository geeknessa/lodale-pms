# Routes and Roles (`web/`)

> **Source of truth:** `web/src/routes.tsx`, `web/src/layouts/AppShell.tsx`, `web/src/layouts/phoneNav.ts`, `web/src/components/auth/RouteGuards.tsx`, `web/src/context/AuthContext.tsx`.

---

## 1. Every Route

### A. Public Routes (`PublicLayout` — light-only, unauthenticated access allowed)

| URL | Page Component | Role Allowed | Protected? |
|---|---|---|---|
| `/` | `HomePage` | Any | Public |
| `/explore` | `ExplorePage` | Any | Public |
| `/compare` | `CompareListingsPage` | Any | Public |
| `/saved-searches/action` | `SavedSearchActionPage` | Any | Public |
| `/how-it-works` | `HowItWorksPage` | Any | Public |
| `/fees` | `FeesPage` | Any | Public |
| `/about` | `AboutPage` | Any | Public |
| `/contact` | `ContactPage` | Any | Public |
| `/listings/:id` | `ListingDetailPage` | Any | Public |
| `/landlords/:id/record` | `PublicLandlordRecordPage` | Any | Public |
| `/status` | `StatusPage` | Any | Public |
| `/manager-invite` | `ManagerInviteAcceptPage` | Any | Public |
| `/claim` | `ClaimTenancyPage` | Any | Public |
| `/design` | `DesignPage` | Any (`DEV` only) | Public (`import.meta.env.DEV`) |
| `/dev/outbox` | `DevOutboxPage` | Any (`DEV` only) | Public (`import.meta.env.DEV`) |
| `/dev/pay/:reference` | `DevPaymentSimulatorPage` | Any (`DEV` only) | Public (`import.meta.env.DEV`) |
| `*` | `NotFoundPage` | Any | Public |

### B. Auth Routes (`AuthLayout` — light-only)

| URL | Page Component | Role Allowed | Protected? |
|---|---|---|---|
| `/signup` | `SignUpPage` | Any | Public |
| `/login` | `LoginPage` | Any | Public |
| `/forgot-password` | `ForgotPasswordPage` | Any | Public |
| `/reset-password` | `ResetPasswordPage` | Any | Public |
| `/verify-email` | `VerifyEmailPage` | Any | Public |
| `/welcome` | `WelcomePage` | Any signed-in | Protected (`RequireAuth`) |

### C. App Routes (`/app/*`, wrapped in `RequireAuth` + `AppShell`)

> Note: `AppShell` also enforces `needsIdentityGate(user, pathname)` for non-admin users with `idVerificationStatus === 'NONE' | 'DEMO'`, rendering `ConfirmIdentityScreen` on all `/app/*` routes except `/app/support`.

| URL | Page Component | Role Allowed | Protected? |
|---|---|---|---|
| `/app` (index) | `AppHomePage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/settings` | `AccountPage` (`mode="settings"`) | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/settings/payouts` | `PayoutPage` | `LANDLORD` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/settings/appearance` | `SettingsAppearancePage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/settings/privacy` | `SettingsPrivacyPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/profile` | `ProfilePage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/account` | `Redirect` (→ `/admin/profile` or `/app/settings[/privacy]`) | Any signed-in | Protected (`RequireAuth`) |
| `/app/properties` | `PropertiesListPage` | `LANDLORD`, `MANAGER`, `ADMIN` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/properties/new` | `PropertyWizardPage` | `LANDLORD` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/properties/:id` | `PropertyDetailPage` | `LANDLORD`, `MANAGER`, `ADMIN` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/properties/:id/edit` | `PropertyFormPage` | `LANDLORD`, `MANAGER`, `ADMIN` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/payout` | `Redirect` (→ `/app/settings/payouts`) | Any signed-in | Protected (`RequireAuth`) |
| `/app/managers` | `ManagersPage` | `LANDLORD` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/managers/:id` | `ManagerDetailPage` | `LANDLORD` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/listings` | `LandlordListingsPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/listings/new` | `ListingFormPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/listings/:id/edit` | `ListingFormPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/listings/:id/result` | `ListingResultPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/find` | `ExplorePage` (`inApp`) | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/find/saved` | `SavedListingsPage` | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/find/searches` | `SavedSearchesPage` | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/find/compare` | `CompareListingsPage` (`inApp`) | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/saved`, `/app/saved-searches`, `/app/record`, `/app/landlord/record` | `Redirect`s | Any signed-in | Protected (`RequireAuth`) |
| `/app/applications` | `ApplicationsPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/applications/:id` | `ApplicationDetailPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/applications/:id/offer` | `LeaseOfferFormPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/tenancies`, `/app/tenancies/*` | `Redirect` (→ `/app/tenants/*`) | Any signed-in | Protected (`RequireAuth`) |
| `/app/tenants` | `TenanciesPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/tenants/import` | `ImportTenancyPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/tenants/:id` | `TenancyDetailPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/tenants/:id/move-out` | `MoveOutFormPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/tenants/:id/lease` | `PrintableLeasePage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/repairs` | `RepairsPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/repairs/:id` | `RepairDetailPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/payments` | `PaymentsPage` | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/payments/paid` | `ReceiptsPage` | `TENANT` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/finances` | `RentPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/finances/receipts` | `ReceiptsPage` | `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/rent`, `/app/receipts` | `Redirect`s | Any signed-in | Protected (`RequireAuth`) |
| `/app/payments/return` | `PaymentReturnPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/receipts/:id` | `PrintableReceiptPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/messages`, `/app/messages/:id` | `MessagesPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/support` | `SupportPage` | `TENANT`, `LANDLORD`, `MANAGER` | Protected (`RequireAuth` + `RequireRole`) |
| `/app/notifications` | `NotificationsPage` | `TENANT`, `LANDLORD`, `MANAGER`, `ADMIN` | Protected (`RequireAuth` only) |

### D. Admin Routes (`/admin/*`, wrapped in `RequireAuth` + `RequireRole(['ADMIN'])` + `AppShell userRole="ADMIN"`)

| URL | Page Component | Role Allowed | Protected? |
|---|---|---|---|
| `/admin` (index) | `AdminHomePage` | `ADMIN` | Protected |
| `/admin/verifications` | `AdminVerificationsPage` | `ADMIN` | Protected |
| `/admin/verifications/:id` | `AdminVerificationDetailPage` | `ADMIN` | Protected |
| `/admin/flagged-listings` | `AdminListingReviewsPage` | `ADMIN` | Protected |
| `/admin/flagged-listings/:id` | `AdminListingReviewPage` | `ADMIN` | Protected |
| `/admin/listings` | `AdminListingsPage` | `ADMIN` | Protected |
| `/admin/listings/:id` | `AdminListingPage` | `ADMIN` | Protected |
| `/admin/payments` | `AdminPaymentFlagsPage` | `ADMIN` | Protected |
| `/admin/reports` | `AdminReportsPage` | `ADMIN` | Protected |
| `/admin/reports/disputes` | `AdminDisputesPage` | `ADMIN` | Protected |
| `/admin/reviews` | `AdminReviewFlagsPage` | `ADMIN` | Protected |
| `/admin/profile` | `AccountPage` (`mode="profile"`) | `ADMIN` | Protected |
| `/admin/users` | `AdminUsersPage` | `ADMIN` | Protected |
| `/admin/users/:id` | `AdminUserDetailPage` | `ADMIN` | Protected |
| `/admin/audit` | `AdminAuditPage` | `ADMIN` | Protected |
| `/admin/settings` | `AdminSettingsPage` | `ADMIN` | Protected |
| `/admin/support` | `AdminSupportPage` | `ADMIN` | Protected |
| `/admin/support/:id` | `AdminSupportThreadPage` | `ADMIN` | Protected |
| `/admin/listing-reviews`, `/admin/listing-reviews/*`, `/admin/payment-flags`, `/admin/review-flags`, `/admin/disputes` | `Redirect`s | `ADMIN` | Protected |

---

## 2. Sidebar Menu Items & Pages Per Role

### `LANDLORD`
- **Sidebar:**
  - `Home` → `/app` (`AppHomePage`)
  - `Properties` → `/app/properties` (`PropertiesListPage`)
  - `Listings` → `/app/listings` (`LandlordListingsPage`)
  - `Tenants` → `/app/tenants` (`TenanciesPage`)
  - `Applications` → `/app/applications` (`ApplicationsPage`)
  - `Repairs` → `/app/repairs` (`RepairsPage`)
  - `Finances` → `/app/finances` (`RentPage`)
  - `Managers` → `/app/managers` (`ManagersPage`)
  - `Messages` → `/app/messages` (`MessagesPage`)
  - `Settings` → `/app/settings` (`AccountPage`)
  - `Profile` → `/app/profile` (`ProfilePage` → `LandlordOwnRecordPage`)
  - `Help` → `/app/support` (`SupportPage`)
  - Header bell → `/app/notifications` (`NotificationsPage`)
- **Phone bottom tabs (`phoneNav.ts`):** `Home`, `Finances`, `Repairs`, `Messages`, `More` (opens remaining sidebar items).

### `MANAGER`
- **Sidebar:** Same as `LANDLORD`, **except**:
  - No `Managers` menu item.
  - `Finances` links to `/app/finances/receipts` (`ReceiptsPage`) when `activeActing.permissions.canViewFinances === false`, or `/app/finances` (`RentPage`) otherwise.
  - Includes a `Managing for` landlord switcher in the sidebar / More drawer.
- **Phone bottom tabs:** `Home`, `Finances` (dynamic href), `Repairs`, `Messages`, `More`.

### `TENANT`
- **Sidebar:**
  - `Home` → `/app` (`AppHomePage`)
  - `Find a home` → `/app/find` (`ExplorePage`)
  - `Applications` → `/app/applications` (`ApplicationsPage`)
  - `Payments` → `/app/payments` (`PaymentsPage`)
  - `My tenancy` → `/app/tenants` (`TenanciesPage`)
  - `Repairs` → `/app/repairs` (`RepairsPage`)
  - `Messages` → `/app/messages` (`MessagesPage`)
  - `Settings` → `/app/settings` (`AccountPage`)
  - `Profile` → `/app/profile` (`ProfilePage` → `TenantRecordPage`)
  - `Help` → `/app/support` (`SupportPage`)
  - Header bell → `/app/notifications` (`NotificationsPage`)
- **Phone bottom tabs:** `Home`, `Payments`, `Repairs`, `Messages`, `More`.

### `ADMIN`
- **Sidebar:**
  - `Overview` → `/admin` (`AdminHomePage`)
  - *Safety & management*: `Users` (`/admin/users` → `AdminUsersPage`), `Verifications` (`/admin/verifications` → `AdminVerificationsPage`), `Listings` (`/admin/listings` → `AdminListingsPage`), `Flagged listings` (`/admin/flagged-listings` → `AdminListingReviewsPage`), `Reviews` (`/admin/reviews` → `AdminReviewFlagsPage`), `Reports & disputes` (`/admin/reports` → `AdminReportsPage`), `Support` (`/admin/support` → `AdminSupportPage`)
  - *Business & system*: `Payments` (`/admin/payments` → `AdminPaymentFlagsPage`), `Audit log` (`/admin/audit` → `AdminAuditPage`), `Settings` (`/admin/settings` → `AdminSettingsPage`)
  - Footer: `Profile` (`/admin/profile` → `AccountPage`), plus header bell (`/app/notifications` → `NotificationsPage`).
- **Phone bottom tabs:** None (uses top bar + drawer).

---

## 3. Unlinked Routes & Dead Links

- **Unlinked routes (intentional external/callback/redirect entry points):**
  - `/dev/pay/:reference` (opened via backend fake Paystack `authorizationUrl`, DEV-only)
  - `/saved-searches/action` (email alert action links)
  - `/manager-invite` (email invite acceptance links)
  - `/claim` (tenancy claim invite links)
  - `/app/payments/return` (Paystack redirect callback)
  - `/welcome` (post-signup navigation target)
  - Legacy `Redirect` aliases (`/app/account`, `/app/payout`, `/app/saved`, `/app/saved-searches`, `/app/record`, `/app/landlord/record`, `/app/tenancies*`, `/app/rent`, `/app/receipts`, `/admin/listing-reviews*`, `/admin/payment-flags`, `/admin/review-flags`, `/admin/disputes`).
- **Dead links / dead buttons:** None detected in `web/` — all static internal `<Link>` targets resolve to valid routes in `web/src/routes.tsx`.
- **Minor role-guard quirk:** `/app/properties`, `/app/properties/:id`, and `/app/properties/:id/edit` include `ADMIN` in `RequireRole` even though `ADMIN` normally operates under `/admin/*`.

