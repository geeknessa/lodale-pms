# Folder Audit: `web/`

## 1. Purpose & Relationship to Other Folders

- **`web/` (`@lodale/web`)**: Active React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + TanStack Query v5 + React Router v7 SPA. Serves both the public marketing/explore website (`/`, `/explore`, `/how-it-works`, `/fees`, `/about`, `/contact`, `/status`) and the authenticated application (`/app/*` for `TENANT`, `LANDLORD`, `MANAGER`; `/admin/*` for `ADMIN`).
- **Relationship to `shared/` (`@lodale/shared`)**: Imports Zod request/response schemas, TypeScript types (`Role`, `MeResponse`, `ManagerPermissionKey`, etc.), domain constants (`ALL_NIGERIAN_STATES`, `PROPERTY_TYPE_LABELS`, `NIN_CONSENT_TEXT`), money helpers (`formatNaira`, `toKobo`), and Lagos time helpers (`formatLagos`) from `@lodale/shared`.
- **Relationship to `backend/` (`@lodale/backend`)**: Communicates via `/api/v1/*` (`VITE_API_BASE_URL` or `/api/v1`). Vite dev server proxies `/api` and `^/l/` to `LODALE_API_PROXY || http://localhost:5050`; production Nginx (`web/nginx.conf`) proxies `/api/` and `/l/` to `http://api:5050`.
- **Relationship to `legacy/` and `lodale-web/`**: No imports or runtime dependency on `legacy/` or `lodale-web/`.

---

## 2. File-by-File Inventory (`298` files)

### A. Config & Root (`7 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/.oxlintrc.json` | Oxlint configuration enabling `react/rules-of-hooks`. | — | `npm run lint` | Used |
| `web/Dockerfile` | Multi-stage Docker build (Node 22 builder → unprivileged Nginx on port 8080). | — | `docker-compose.prod.yml` | Used |
| `web/index.html` | SPA HTML shell with pre-paint theme script, hero preload, PWA meta. | — | Vite / Nginx | Used |
| `web/nginx.conf` | Nginx config with CSP, `/api/` & `/l/` proxy to `api:5050`, SPA fallback. | — | `web/Dockerfile` | Used |
| `web/package.json` | `@lodale/web` manifest and scripts (`dev`, `build`, `test`, audit scripts). | — | npm workspaces | Used |
| `web/tsconfig.json` | TypeScript config extending `tsconfig.base.json`. | — | `tsc --noEmit` | Used |
| `web/vite.config.ts` | Vite + React + Tailwind v4 + Vitest config with `/api` & `^/l/` proxy. | Default Vite config | Vite / Vitest | Used |

### B. Public Assets (`web/public/` — `41 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/public/app-icon.svg`, `icon-192.png`, `icon-512.png` | PWA app icons. | — | `web/public/manifest.webmanifest` | Used |
| `web/public/apple-touch-icon.png`, `favicon.svg`, `manifest.webmanifest` | Browser/PWA metadata & icons. | — | `web/index.html` | Used |
| `web/public/landing/building-sm.webp`, `building.webp` | Hero building artwork. | — | `index.html`, `LandingHero.tsx`, `Wordmark.tsx`, `About.tsx` | Used |
| `web/public/landing/cloud-1-sm.webp`, `cloud-1.webp`, `cloud-2-sm.webp`, `cloud-2.webp` | Parallax cloud graphics. | — | `landing.css` | Used |
| `web/public/landing/sky-sm.webp`, `sky.webp` | Hero sky backdrop. | — | `index.html`, `LandingHero.tsx`, `Home.tsx` | Used |
| `web/public/landing/why-lodale-poster.webp`, `why-lodale-sm.mp4`, `why-lodale.mp4` | "Why Lodale" video + poster (placeholder video). | — | `WhyVideo.tsx`, `landing-check.ts` | Used |
| `web/public/screens/{landlord-end,landlord-lease,landlord-list,landlord-rent,landlord-repairs,landlord-review,tenant-apply,tenant-find,tenant-pay,tenant-record,tenant-repair,tenant-sign}-{desktop,phone}.webp` (24 files) | Step-by-step product screenshots. | — | `LandingSteps.tsx` (via `landingContent.ts`), `HowItWorks.tsx` | Used |

### C. Scripts (`web/scripts/` — `8 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/scripts/pages.ts` | Shared Playwright auth, seed-discovery helpers & `SHOTS` list. | `REPO`, `BASE`, `SEED_PASSWORD`, `USERS`, `SHOTS`, `settle`, `signIn`, `prepare` | `a11y-audit.ts`, `landing-check.ts`, `mobile-audit.ts`, `public-check.ts`, `screenshots.ts` | Used |
| `web/scripts/screenshots.ts` | Captures desktop/mobile/dark/print screenshots. | `LANDING_SCREENS` | `npm run screenshots` | Used |
| `web/scripts/a11y-audit.ts` | Runs `@axe-core/playwright` across pages. | — | `npm run a11y-audit` | Used |
| `web/scripts/mobile-audit.ts` | Audits mobile layout/overflow/tap targets. | — | `npm run mobile-audit` | Used |
| `web/scripts/landing-check.ts` | Verifies landing scroll, video, and axe. | — | `npm run landing-check` | Used |
| `web/scripts/public-check.ts` | Checks public pages, wordmark, axe, byte budgets. | — | `npm run public-check` | Used |
| `web/scripts/wordmark-paths.ts` | Generates SVG path data from font via `opentype.js`. | `WordmarkLetter`, `WORDMARK_VIEWBOX`, `WORDMARK_GUIDES`, `WORDMARK_LETTERS` | Standalone generator (output in `wordmarkPaths.ts`) | Used |
| `web/scripts/opentype.d.ts` | Ambient type declarations for `opentype.js`. | — | `wordmark-paths.ts` | Used |

### D. Entry, Styles & Context (`web/src/` — `7 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/src/main.tsx` | App entry mounting `ThemeProvider`, `QueryClientProvider`, `AuthProvider`, `RouterProvider`. | — | `web/index.html` | Used |
| `web/src/routes.tsx` | Central router definition & lazy page imports. | `appRoutes`, `router` | `main.tsx`, `routes.test.tsx` | Used |
| `web/src/vite-env.d.ts` | Vite client ambient types. | — | `tsconfig.json` | Used |
| `web/src/styles/theme.css` | Tailwind v4 `@theme` design tokens, dark mode vars, base typography. | CSS | `main.tsx` | Used |
| `web/src/context/AuthContext.tsx` | Session restore, login/logout, token refresh, manager `actingFor` state. | `AuthContextValue`, `AuthProvider`, `useAuth` | `main.tsx`, `RouteGuards.tsx`, `AppShell.tsx`, `PublicLayout.tsx`, `SiteFooter.tsx`, `Redirect.tsx`, `useOptionalAuth.ts`, pages/tests | Used |
| `web/src/context/ThemeContext.tsx` | Light/dark/system theme state + `useForceLightTheme` for public/auth pages. | `ThemeProvider`, `useTheme`, `useForceLightTheme`, `isLightOnlyPath` | `main.tsx`, `routes.tsx`, `PublicLayout.tsx`, `ThemeToggle.tsx`, `SettingsAppearance.tsx`, tests | Used |
| `web/src/context/useOptionalAuth.ts` | Safe `useAuth()` wrapper returning `null` outside `AuthProvider`. | `useOptionalAuth` | `PageHeader.tsx`, `SectionTabs.tsx`, `EndOfTenancyPanel.tsx`, `RequestApprovalPanel.tsx`, 8 pages | Used |

### E. Layouts (`web/src/layouts/` — `6 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/src/layouts/AppShell.tsx` | Authenticated shell (desktop sidebar, mobile top bar/drawer/tabs, identity gate, email banner). | `NavItem`, `AppShellProps`, `needsIdentityGate`, `AppShell` | `routes.tsx`, `AppShell.test.tsx`, `ManagersV2.test.tsx` | Used |
| `web/src/layouts/AuthLayout.tsx` | Split-screen layout for login/signup/recovery. | `AuthLayout`, `AuthHeading`, `AuthMessage` | `routes.tsx`, auth pages | Used |
| `web/src/layouts/PublicLayout.tsx` | Public site header, mobile menu, lazy footer, `PublicOutletContext`. | `HeaderTone`, `PublicOutletContext`, `PublicLayout` | `routes.tsx`, `Home.tsx` | Used |
| `web/src/layouts/SiteFooter.tsx` | Lazy-loaded public footer fetching `/contact`. | Default `SiteFooter` | `PublicLayout.tsx` | Used |
| `web/src/layouts/phoneNav.ts` | Phone bottom tabs and detail-page back-button config. | `PhoneTab`, `phoneTabsFor`, `phoneBar` | `AppShell.tsx`, `AppShell.test.tsx` | Used |
| `web/src/layouts/shellContext.tsx` | Context for pages to hide phone bottom tabs when showing sticky bars. | `ShellContext`, `useClaimBottom`, `usePhoneTabs` | `AppShell.tsx`, `PageHeader.tsx`, `CompareBar.tsx`, `StickyActionBar.tsx`, `Messages.tsx`, `AppShell.test.tsx` | Used |

### F. Lib (`web/src/lib/` — `17 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `web/src/lib/api.ts` | Fetch wrapper with auth headers, 401 refresh retry, suspension redirect, Zod validation, `downloadFile`. | `ApiError`, `configureApiAuth`, `apiFetch`, `downloadFile` | Pages, components, context, tests | Used |
| `web/src/lib/queryClient.ts` | Shared TanStack `QueryClient` with 4xx no-retry policy. | `queryClient` | `main.tsx` | Used |
| `web/src/lib/errorMessage.ts` | Maps `ApiError` codes and network errors to user-friendly strings. | `errorMessage` | Most pages & dialogs, `LoadError.tsx`, `errorMessage.test.ts` | Used |
| `web/src/lib/cn.ts` | `clsx` + `tailwind-merge` helper. | `cn` | UI, layout, and page components | Used |
| `web/src/lib/admin.ts` | Admin user status labels/tones and query key. | `USER_STATUS_LABELS`, `USER_STATUS_TONES`, `roleWord`, `adminOverviewKey` | `AdminHome`, `AdminSupport*`, `AdminUserDetail`, `AdminUsers` | Used |
| `web/src/lib/compare.ts` | LocalStorage-backed listing comparison selection + hook. | `getCompareSelection`, `toggleCompareSelection`, `removeCompareSelection`, `clearCompareSelection`, `useCompareSelection` | `CompareBar`, `ListingCard`, `CompareListings`, `ListingDetail`, tests | Used |
| `web/src/lib/downscaleImage.ts` | Client-side canvas image downscaling (max 1600px JPEG). | `MAX_PHOTO_SIDE`, `targetSize`, `downscaleImage`, `downscaleImages` | `RepairDialogs`, `MoveOutForm`, `Payments`, `PropertyDetail`, `PropertyWizard`, `TenancyDetail`, tests | Used |
| `web/src/lib/endOfTenancy.ts` | Date label & naira/kobo input conversion helpers. | `dayLabel`, `nairaToKobo`, `koboToNairaInput` | `EndOfTenancyPanel`, `OfferRenewalDialog`, `AdminDisputes`, `MoveOutForm`, tests | Used |
| `web/src/lib/inbox.ts` | Polling intervals, status tones, Lagos time formatters, inbox queries. | `THREAD_POLL_MS`, `LIST_POLL_MS`, `VIEWING_TONES`, `APPLICATION_TONES`, `viewingLabel`, `applicationLabel`, `lagosWhen`, `unreadNotificationsQuery`, `conversationsQuery`, `refreshInbox` | `AppShell`, `ViewingCard`, `ApplyDialog`, `MessageBubble`, `Messages`, `Applications`, `ApplicationDetail`, `Notifications` | Used |
| `web/src/lib/listings.ts` | Rent/date formatters, Explore URL filter serialization, chips, `safeNextPath`. | `bedsBaths`, `rentLabel`, `rentPlanLine`, `ExploreFilters`, `filtersFromParams`, `paramsFromFilters`, `searchQueryFor`, `activeFilterChips`, `safeNextPath`, etc. | `Explore`, `ListingDetail`, `ListingCard`, `SavedListings`, `SavedSearches`, `Login`, `SignUp`, tests | Used |
| `web/src/lib/publicInfo.ts` | Public `/fees` and `/contact` TanStack hooks + bps formatter. | `feesKey`, `useFees`, `useContact`, `percentFromBps` | `SiteFooter`, `About`, `Contact`, `Fees`, `LandingMore`, `FeeCards`, `PlatformFeeNotice` | Used |
| `web/src/lib/repairs.ts` | Repair status/priority tones and relative `ageLabel`. | `REPAIR_STATUS_TONES`, `REPAIR_PRIORITY_TONES`, `ageLabel` | `Repairs`, `RepairDetail`, `AdminReports` | Used |
| `web/src/lib/shellQueries.ts` | Shared queries for shell badges. | `adminReviewsQuery`, `tenantInvoicesQuery`, `newApplicationsCountQuery` | `AppShell`, `AdminListingReviews`, `Payments` | Used |
| `web/src/lib/tenancies.ts` | Claim badge helper for imported tenancies. | `claimBadge` | `Tenancies`, `TenancyDetail`, `tenancies.test.ts` | Used |
| `web/src/lib/useBackToClose.ts` | History state hook so mobile Back closes sheets/dialogs. | `useBackToClose` | `Dialog`, `Drawer`, `Gallery` | Used |
| `web/src/lib/useNearScreen.ts` | IntersectionObserver hook for lazy-loading offscreen sections. | `useNearScreen` | `PublicLayout`, `Home`, `LandingHomes`, `LandingSteps` | Used |
| `web/src/lib/usePageMeta.ts` | Sets `document.title` and `<meta name="description">`. | `usePageMeta` | Public pages | Used |

### G. Components (`web/src/components/` — `56 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `admin/AuditList.tsx` | Renders admin audit log entries. | `AuditList` | `AdminAudit`, `AdminUserDetail` | Used |
| `admin/LoadError.tsx` | Reusable error card with retry button. | `LoadError` | 10 admin pages + `Support` | Used |
| `admin/TakedownDialog.tsx` | Modal for admin listing takedown with reason. | `TakedownDialog` | `AdminListingReview`, `AdminReports` | Used |
| `auth/RouteGuards.tsx` | Route authentication and role guard wrappers. | `RequireAuth`, `RequireRole` | `routes.tsx` | Used |
| `endOfTenancy/EndOfTenancyPanel.tsx` | Notice, renewal, move-out inspection & deduction dispute UI. | `endOfTenancyKey`, `MoveOutRecordView`, `EndOfTenancyPanel` | `TenancyDetail`, `MoveOutForm`, tests | Used |
| `endOfTenancy/OfferRenewalDialog.tsx` | Modal for landlord renewal offer. | `OfferRenewalDialog` | `EndOfTenancyPanel` | Used |
| `inbox/ActivityLinks.tsx` | Links to viewings/applications/messages from listings/properties. | `ActivityLinks` | `LandlordListings`, `PropertyDetail` | Used |
| `inbox/ApplyDialog.tsx` | Tenant application modal + readiness checks. | `ApplicationNotReadyAlert`, `notReadyItems`, `ApplyDialog` | `TenantActions`, tests | Used |
| `inbox/ListingThumb.tsx` | Small listing thumbnail. | `ListingThumb` | `ViewingCard`, `Applications`, `Messages` | Used |
| `inbox/MessageBubble.tsx` | Chat message bubble + `DayDivider`. | `MessageBubble`, `DayDivider` | `Messages` | Used |
| `inbox/ViewingCard.tsx` | Viewing request card with accept/decline/reschedule actions. | `useViewingAction`, `viewingSummary`, `ViewingActions`, `RevealedDetails`, `ViewingCard` | `TenantActions`, `Applications` | Used |
| `inbox/ViewingTimeDialog.tsx` | Date/time picker dialog for viewings. | `ViewingTimeDialog` | `ViewingCard`, `TenantActions` | Used |
| `layout/{Container,Measure,Page,PageHeader,Section,SectionTabs,rhythm}.tsx|ts` (7 files) | Layout primitives, page widths, section tabs. | `Container`, `Measure`, `Page`, `PageHeader`, `Section`, `SectionTabs`, `rhythm` | Pages & features | Used |
| `layout/index.ts` | Barrel re-exporting layout primitives. | Re-exports | **None** | **Unused** |
| `listings/CompareBar.tsx` | Sticky bar showing selected listings to compare. | `CompareBar` | `Explore`, `ListingDetail`, `SavedListings` | Used |
| `listings/Gallery.tsx` | Photo gallery with lightbox. | `GalleryPhoto`, `Gallery` | `AdminListingReview`, `ListingDetail` | Used |
| `listings/ListingCard.tsx` | Listing summary card + skeleton + grid class. | `ListingCard`, `ListingCardSkeleton`, `listingGridClass` | `LandingHomes`, `Explore`, `ListingDetail`, `SavedListings`, tests | Used |
| `listings/NotReadyAlert.tsx` | Alert showing why a listing cannot be submitted. | `NotReadyAlert` | `LandlordListings`, `ListingForm` | Used |
| `listings/SaveButton.tsx` | Bookmark/save toggle for tenants. | `SaveButton` | `ListingCard`, `ListingDetail` | Used |
| `listings/ShareButton.tsx` | Copies/shares listing `/l/:id` URL. | `ShareButton` | `ListingDetail` | Used |
| `listings/TenantActions.tsx` | Request viewing / apply / message actions on listing detail. | `TenantActions` | `ListingDetail` | Used |
| `managers/RequestApprovalPanel.tsx` | Manager permission approval request & landlord decision UI. | `extractPermissionError`, `useManagerApprovalRequests`, `RequestApprovalButton`, `LockedActionCard`, `ApprovalDecisionControls` | `EndOfTenancyPanel`, 9 pages | Used |
| `payments/PlatformFeeNotice.tsx` | Explains platform fee on online payments. | `platformFeeSentence`, `PlatformFeeNotice` | `LeaseOfferForm`, `ListingForm`, `Payout`, `Rent` | Used |
| `properties/AmenityList.tsx` | Renders amenity icons + labels. | `AMENITY_ICONS`, `AmenityList` | `AdminListingReview`, `ListingDetail`, `PropertyDetail`, `PropertyWizard` | Used |
| `properties/LeafletMap.tsx` + `leafletOverrides.css` | Lazy Leaflet map component & styles. | Default `LeafletMap` | `LocationMap` | Used |
| `properties/LocationMap.tsx` | Wrapper fetching `/map-config` and lazy-loading `LeafletMap`. | `LocationMap` | `ListingDetail`, `PropertyDetail`, `PropertyWizard` | Used |
| `properties/UnitFormDialog.tsx` | Create/edit unit modal. | `UnitFormDialog` | `PropertyDetail`, `PropertyWizard` | Used |
| `repairs/RepairDialogs.tsx` | Report/log repair modal + `useActiveTenancies`. | `RepairDialogs`, `useActiveTenancies` | `Repairs` | Used |
| `reports/ReportDialog.tsx` | Abuse/issue report modal & button. | `ReportDialog`, `ReportButton` | `ApplicationDetail`, `Applications`, `ListingDetail`, `Messages`, `TenancyDetail` | Used |
| `routing/Redirect.tsx` | Role/param-aware redirect for legacy URLs. | `Redirect`, `moved` | `routes.tsx` | Used |
| `routing/ScrollManager.tsx` | Scroll restoration, top-on-navigate, hash following. | `ScrollManager` | `routes.tsx` | Used |
| `support/SupportMessages.tsx` | Renders support thread messages. | `SupportMessages` | `AdminSupportThread`, `Support` | Used |
| `ui/{Alert,Button,Card,DetailList,Dialog,Drawer,EmptyState,Input,Logo,Pagination,Spinner,StatusBadge,StickyActionBar,Tabs,ThemeToggle}.tsx` + `ui/index.ts` (16 files) | Core UI kit components and barrel export. | UI primitives | `Design.tsx` (`ui/index.ts`) + app pages/components | Used |

### H. Features (`web/src/features/` — `37 files`)

| Path | What it does | Key functions / exports | Used by | Status |
|---|---|---|---|---|
| `identity/{ConfirmIdentityScreen,IdVerifiedMark,IdentityBadge,IdentityPanel}.tsx` (4 files) | NIN / alternative ID verification gate, status badges, and submission panel. | `ConfirmIdentityScreen`, `IdVerifiedMark`, `IdentityBadge`, `IdentityPanel` | `AppShell`, `Account`, `AppHome`, `Profile`, `Applications`, `ApplicationDetail`, `PublicLandlordRecord` | Used |
| `landing/{LandingHero,LandingHomes,LandingMore,LandingRecord,LandingSection,LandingSteps,LandingFaq,WhyLodale,WhyVideo,Wordmark}.tsx` + `landingContent.ts`, `landing.css`, `motion.ts`, `motionMode.ts`, `splitWords.ts`, `useMotionMode.ts`, `useScrollScene.ts`, `wordmarkPaths.ts` (18 files) | Public landing page sections, GSAP/Lenis scroll choreography, FAQ/steps data, generated wordmark paths. | Landing section components & motion utilities | `Home`, `HowItWorks`, `Fees`, `About`, tests | Used |
| `public/{FeeCalculator,FeeCards,HeroPhone,PageHero,TenancyTimeline}.tsx` + `feeMaths.ts`, `pageHero.css`, `useListPropertyHref.ts` (8 files) | Public marketing page components (fee calculator, timeline, hero). | `FeeCalculator`, `FeeCards`, `HeroPhone`, `PageHero`, `TenancyTimeline`, `feeMaths`, `useListPropertyHref` | `Fees`, `HowItWorks`, `About`, `Contact`, `LandingMore`, tests | Used |
| `rentalRecord/{FlagReviewDialog,LandlordRecordPanel,RatingSegments,RentalRecordDisplay,ReviewFormSheet,TenancyReviewsCard}.tsx` (6 files) | Rental record display, review submission sheet, and review flagging. | Rental record components | `ListingDetail`, `ApplicationDetail`, `LandlordOwnRecord`, `PublicLandlordRecord`, `TenantRecord`, `TenancyDetail` | Used |

### I. Pages (`web/src/pages/` — `79 files`, all `Used`)

- **Public & Dev (17):** `Home.tsx`, `Explore.tsx`, `CompareListings.tsx`, `ListingDetail.tsx`, `PublicLandlordRecord.tsx`, `HowItWorks.tsx`, `Fees.tsx`, `About.tsx`, `Contact.tsx`, `Status.tsx`, `ManagerInviteAccept.tsx`, `ClaimTenancy.tsx`, `SavedSearchAction.tsx`, `NotFound.tsx`, `Design.tsx` (DEV), `DevOutbox.tsx` (DEV), `DevPaymentSimulator.tsx` (DEV) — all imported by `routes.tsx`.
- **Auth (6):** `SignUp.tsx`, `Login.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `VerifyEmail.tsx`, `Welcome.tsx` — all imported by `routes.tsx`.
- **App (37):** `AppHome.tsx`, `Account.tsx`, `SettingsAppearance.tsx`, `SettingsPrivacy.tsx`, `Payout.tsx`, `Profile.tsx`, `LandlordOwnRecord.tsx` (used by `Profile.tsx`), `TenantRecord.tsx` (used by `Profile.tsx`), `PropertiesList.tsx`, `PropertyWizard.tsx`, `PropertyForm.tsx`, `PropertyDetail.tsx`, `Managers.tsx`, `LandlordListings.tsx`, `ListingForm.tsx`, `ListingResult.tsx`, `SavedListings.tsx`, `SavedSearches.tsx`, `Applications.tsx`, `ApplicationDetail.tsx`, `LeaseOfferForm.tsx`, `Tenancies.tsx`, `ImportTenancy.tsx`, `TenancyDetail.tsx`, `MoveOutForm.tsx`, `PrintableLease.tsx`, `Payments.tsx`, `PaymentReturn.tsx`, `Receipts.tsx`, `PrintableReceipt.tsx`, `Rent.tsx`, `Repairs.tsx`, `RepairDetail.tsx`, `Messages.tsx`, `Notifications.tsx`, `Support.tsx` — all imported by `routes.tsx` (or `Profile.tsx`).
- **Admin (19):** `AdminHome.tsx`, `AdminUsers.tsx`, `AdminUserDetail.tsx`, `AdminVerifications.tsx`, `AdminListings.tsx`, `AdminListingReviews.tsx`, `AdminListingReview.tsx`, `AdminPaymentFlags.tsx`, `AdminReports.tsx`, `AdminDisputes.tsx`, `AdminReviewFlags.tsx`, `AdminSupport.tsx`, `AdminSupportThread.tsx`, `AdminAudit.tsx`, `AdminSettings.tsx` — all imported by `routes.tsx`.

### J. Tests & Test Helpers (`web/src/` — `31 files`, all `Used` by Vitest)

- `web/src/tests/setup.ts`, `web/src/tests/renderPage.tsx`, `web/src/tests/designRules.test.ts`, `web/src/tests/screenshotsResilience.test.ts`, plus 27 component/lib/page test files (`routes.test.tsx`, `AppShell.test.tsx`, `Explore.test.tsx`, `Payments.test.tsx`, `Payout.test.tsx`, `Rent.test.tsx`, `Section4Pages.test.tsx`, `Section5Pages.test.tsx`, `Section6Pages.test.tsx`, `Section8Pages.test.tsx`, `Section9Pages.test.tsx`, `Section16Pages.test.tsx`, etc.).

---

## 3. Summary
- **Used:** `297` files
- **Unused:** `1` file (`web/src/components/layout/index.ts`)
- **Duplicate / Legacy / Unsure:** `0` files

