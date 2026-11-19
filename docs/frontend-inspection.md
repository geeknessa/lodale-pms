# Lodale Frontend Inspection (`lodale-web/`)

> **Inspection Date:** 2026-11-18  
> **Scope:** Read-only inspection of `lodale-web/` (React + Vite, JavaScript), cross-referenced against `backend/src/routes/` and `docs/spec/Lodale_Page_Specification_v3.md` (via `git show redesign/tenant-dashboard:docs/spec/Lodale_Page_Specification_v3.md`).

---

## 1. Stack

- **Framework & Build:** React `^19.2.7`, React DOM `^19.2.7`, Vite `^8.1.1` (`@vitejs/plugin-react` `^6.0.3`), Oxlint `^1.71.0` (`lodale-web/package.json`, `lodale-web/.oxlintrc.json`).
- **Router:** `react-router-dom` `^7.11.0` (`BrowserRouter`, `Routes`, `Route` with `React.lazy` + `Suspense` in `lodale-web/src/App.jsx`).
- **Styling Approach:**
  - Tailwind CSS v4 (`tailwindcss` `^4.3.3` + `@tailwindcss/vite` `^4.3.3`) configured in `lodale-web/vite.config.js` and `lodale-web/src/index.css` (`@import "tailwindcss";`, `@theme`, `@custom-variant dark (&:where(.dark, .dark *));`).
  - **10 custom CSS files** alongside pages/components (no CSS Modules, MUI, or styled-components):
    - `lodale-web/src/pages/DashboardAddProperty.css`
    - `lodale-web/src/pages/LandlordDashboard/LandlordDashboard.css`
    - `lodale-web/src/pages/LandlordDashboard/LandlordProperties.css`
    - `lodale-web/src/pages/LandlordDashboard/Settings.css`
    - `lodale-web/src/pages/LandlordDashboard/Tenants.css`
    - `lodale-web/src/pages/LandlordDashboard/components/Landllordchat.css`
    - `lodale-web/src/pages/TenantDashboard/TenantChat.css`
    - `lodale-web/src/pages/TenantDashboard/TenantDashboard.css`
    - `lodale-web/src/pages/TenantDashboard/TenantSearch.css`
    - `lodale-web/src/pages/TenantDashboard/TenantSettings.css`
- **UI / Icons / Charts / Animation / Maps / 3D:**
  - **UI library:** None (custom components + Tailwind).
  - **Icons:** `lucide-react` `^1.25.0`.
  - **Charts:** None (custom SVG/CSS progress bars and charts).
  - **Animation:** `gsap` `^3.15.0` (used in `Login.jsx`, `SignUp.jsx`, `HowItWorks.jsx`, `LandlordDashboard.jsx`, `TenantDashboard.jsx`, `Landllordchat.jsx`, `TenantChat.jsx`, `SuccessOverlay.jsx`, `useSignUpForm.js`).
  - **Maps:** `leaflet` `^1.9.4` (used in `lodale-web/src/components/PropertyDetailMap.jsx`).
  - **3D:** None (unreferenced `.glb`/`.png` files exist in `lodale-web/public/3d/` and `lodale-web/src/assets/3d/`, but nothing in `lodale-web/src/` imports or uses Three.js or 3D assets).
- **Forms & Validation:** Controlled React state (no `react-hook-form` or `formik`), validated with `zod` `^4.6.5` via:
  - `lodale-web/src/schemas/authSchemas.js` (`signUpSchema`)
  - `lodale-web/src/schemas/applicationSchemas.js` (`getApplicationSchema`)
- **State Management / Context:**
  - `lodale-web/src/context/ThemeContext.jsx` (`ThemeProvider`, `useTheme`) — persists `"theme"` in `localStorage` and toggles `document.body.classList` `"dark"`.
  - `lodale-web/src/context/ToastContext.jsx` (`ToastProvider`, `triggerToast`, `useToast`) — deduplicates toasts within 2000ms, max 5 visible, supports `"lodale-toast"` `CustomEvent`.
- **API Client (`lodale-web/src/lib/apiClient.js` & `lodale-web/src/services/`):**
  - `fetch`-based wrapper (`apiClient`) with base URL `import.meta.env.VITE_API_BASE_URL || 'http://localhost:5050/api'`.
  - Reads `lodale_token` via `safeGetItem('session', 'lodale_token')` and attaches `Authorization: Bearer <token>`.
  - Handles `FormData` vs JSON and normalizes 401/403/404/5xx errors.
- **Frontend Environment Variable Names** (no `.env*` files exist in `lodale-web/`):
  - `VITE_API_BASE_URL` (`lodale-web/src/lib/apiClient.js:3`, plus direct `fetch` fallbacks in `TenantDashboard.jsx:299` and `TenantSettings.jsx:107`)
  - `DEV` (`import.meta.env?.DEV` in `lodale-web/src/utils/safeStorage.js:103`)

---

## 2. Design Tokens

### Colours (Exact Hex Values)

| Token / Purpose | Light Mode Hex | Dark Mode Hex | Where Defined |
|---|---|---|---|
| **Primary (Moss)** | `#2C4633` (`moss-700`), `#3A5A40` (`moss-600`), `#4C7256` (`moss-500`), `#E8EFE9` (`moss-100`) | `#E5C583` (gold accent), `#D8B672` (hover) | `lodale-web/src/index.css:15-18, 85, 132` |
| **Forest** | `#1C2D22` (`forest-700`), `#2C4633` (`forest-600`) | — | `lodale-web/src/index.css:19-20` |
| **Page Background** | `#FAF8F5` / `linear-gradient(165deg, #FAF8F5 0%, #FAF8F5 35%, #E8EFE9 100%)` | `#07130D` | `lodale-web/src/index.css:14, 48, 53-54` |
| **Landlord Page / Card BG** | `--db-bg: #FAF8F6`, `--card-bg: #FFFFFF` | `--db-bg: #07130D`, `--card-bg: #192A1F` | `lodale-web/src/pages/LandlordDashboard/LandlordDashboard.css:4-5, 23-24` |
| **Tenant Page / Card BG** | `--tenant-canvas: #F4F6F9`, `--tenant-card-bg: #FFFFFF` | `--tenant-canvas: #07130D`, `--tenant-card-bg: #07130D` | `lodale-web/src/pages/TenantDashboard/TenantDashboard.css:4-5, 15-16` |
| **Admin Page / Sidebar BG** | Page `#DAD7CD`, Sidebar `#344E41`, Active `#3A5A40` | Page `#262626`, Sidebar `#1a1a1a` | `lodale-web/src/pages/AdminDashboard/AdminDashboard.jsx:695, 747, 777` |
| **Sidebar Active Pill** | `#2C4633` (Landlord), `#1E3324` (Tenant), `#3A5A40` (Admin) | `#14221B` / `#E5C583` (Landlord), `#07130D` (Tenant) | `LandlordDashboard.css:6,25`, `TenantDashboard.css:11,22`, `AdminDashboard.jsx:777` |
| **Accents** | `--accent-yellow: #D2FF3A`, `--accent-green-light: #E4EAE1` | `#E5C583` | `LandlordDashboard.css:10, 16, 46-47` |
| **Text / Muted Text** | `#1C1917` / `#44403C` / `#71717A` (`index.css`), `#262626` / `#4A4A46` / `#8C8C86` (Landlord), `#1A1A1A` / `#8A8D93` (Tenant) | `#FFFFFF`, `#A3BCA7`, `#DAD7CD` (Admin) | `index.css:21-23`, `LandlordDashboard.css:13-15,28-30`, `TenantDashboard.css:8-9,19-20`, `AdminDashboard.jsx:695` |
| **Borders** | `#E7E5E0` (`index.css`), `rgba(38,38,38,0.08)` (Landlord), `rgba(38,38,38,0.06)` (Tenant) | `#2C4633` (Landlord), `rgba(255,255,255,0.08)` (Tenant) | `index.css:24`, `LandlordDashboard.css:12,27`, `TenantDashboard.css:10,21` |
| **Success / Paid** | `#047857` (Tenant streak), `#0E2018` toast bg | `#34D399` | `TenantDashboard.css:915, 919`, `ToastContext.jsx:115` |
| **Warning** | `#20180E` toast bg | `#FCD34D` | `ToastContext.jsx:123` |
| **Error / Logout** | `#EF4444` (Tenant logout), `#200E12` toast bg | `#EF4444` | `TenantDashboard.css:156, 161`, `ToastContext.jsx:119` |
| **Status Chips** | Repair: `#E6F4EA` / `#137333`; Upgrade & Pending: `#FEF3C7` / `#B45309` & `#D97706`; In-progress: `#DBEAFE` / `#2563EB` | Repair `#86EFAC`; Upgrade `#FCD34D`; Pending `#FBBF24`; In-progress `#60A5FA` | `LandlordDashboard.css:135-142, 1357-1417` |

### Fonts, Radius, Shadows, Spacing, Breakpoints & Dark Mode
- **Fonts:** Loaded via Google Fonts in `lodale-web/index.html:23` (`Inria Serif` 400/700, `Inter` 400/500/600/700, `Playball`, `Playfair Display` 400–900) and duplicated in `lodale-web/src/index.css:1` (without `Playball`), plus `Great Vibes` in `Settings.css:1`.
  - `--font-sans`: `"Inter", ui-sans-serif, ...`
  - `--font-display`: `"Inria Serif", "Playfair Display", ui-serif, ...`
  - Body/UI sizes: `11px`–`14px`; card headings `16px` (`ListingCard.jsx:76`); logo `24px` (`Logo.jsx:106`).
- **Border Radius:** Cards `32px` (`LandlordDashboard.css:620`), `28px` (`TenantDashboard.css:856`, `Settings.css:58`), `20px` (`Tenants.css:31`), `16px` (`rounded-2xl`); buttons/inputs `12px` (`rounded-xl`); pills `100px` / `50%`.
- **Shadows:** Multi-tier soft shadows (`0 4px 12px`, `0 10px 30px`, `0 12px 30px`, `0 20px 50px`, `0 24px 60px`, `0 30px 70px`), plus gold-tinted dark-mode shadows (`rgba(229, 197, 131, 0.15–0.3)`).
- **Spacing & Breakpoints:** Dashboard main padding `32px` desktop / `16px 12px` mobile (`TenantDashboard.css:171, 178`), grid gaps `24px`–`32px`. CSS `@media` breakpoints: `600px`, `640px`, `768px`, `900px`, `1024px`, `1150px`, `1280px`.
- **Dark Mode:** Supported globally via `ThemeContext.jsx` toggling `body.dark` + Tailwind `@custom-variant dark (&:where(.dark, .dark *));`.
- **Inconsistencies:**
  1. Four different light-mode page backgrounds (`#FAF8F5`, `#FAF8F6`, `#F4F6F9`, `#DAD7CD`) and three different dark-mode card/sidebar backgrounds (`#192A1F`, `#07130D`, `#1a1a1a`).
  2. Three different primary ink colours (`#1C1917`, `#262626`, `#1A1A1A`).
  3. Custom `1150px` breakpoint in `TenantDashboard.css` vs standard Tailwind breakpoints elsewhere.

---

## 3. Dashboard Architecture

| Dashboard | File Path | Line Count | Shared Layout? |
|---|---|---|---|
| **Tenant** | `lodale-web/src/pages/TenantDashboard/TenantDashboard.jsx` | 3,790 | None |
| **Landlord** | `lodale-web/src/pages/LandlordDashboard/LandlordDashboard.jsx` | 3,029 | None |
| **Admin** | `lodale-web/src/pages/AdminDashboard/AdminDashboard.jsx` | 2,969 | None |

- **Tenant (`TenantDashboard.jsx`):**
  - *Sidebar:* Inline array of 6 items inside JSX (`L2617-2624`), duplicated in the mobile drawer (`L1378-1385`).
  - *Switching:* Numeric `activeTab` (`0`–`5`) + ternary chain (`L2654-3383`).
  - *Top bar:* Rendered only inside `activeTab === 0` (`L2658-2732`): greeting + `firstName`, syncing indicator, "Take a Tour" button, date pill, notifications bell, chat shortcut, avatar button.
  - *Mobile:* Dedicated `<header className="mobile-header md:hidden">` opening a full-screen `.mobile-nav-drawer`.
- **Landlord (`LandlordDashboard.jsx`):**
  - *Sidebar:* `sidebarItems` array (`L788-797`, 8 items). Supports desktop collapse (`isSidebarCollapsed`).
  - *Switching:* Numeric `activeTab` (`0`–`6`) + `activePill` (`"Overview" | "Applications" | "Maintenance"` on tab `0`) via ternary chain (`L1639-2575`).
  - *Top bar:* Persistent `<header className="db-header">` (`L1137-1528`) with mobile toggle, `<Logo />`, active tenants avatar stack, `+` Add Property button, notifications bell + dropdown, messages icon, and landlord profile chip.
  - *Mobile:* Hamburger toggles `sidebarOpen` backdrop + `.mobile-open` on `<aside className="db-sidebar">`.
- **Admin (`AdminDashboard.jsx`):**
  - *Sidebar:* Hardcoded `<button>` elements (`L769-951`, 9 items) + footer links.
  - *Switching:* String `activeTab` (`"overview"`, `"users"`, `"listings"`, `"requests"`, `"recycle_bin"`, `"reviews"`, `"support"`, `"notifications"`, `"profile"|"settings"`).
  - *Top bar:* Mobile-only sticky header (`md:hidden`, `L705-733`) with hamburger, `<Logo />`, notifications bell, and `"Admin"` badge. No desktop top bar.
  - *Mobile:* Slide-in `<aside>` with Escape-key listener and backdrop.
- **Duplicated Code Between Dashboards:**
  - Profile/avatar re-sync on mount (`userService.getProfile()` + `profileService.getMyProfile()`) in Tenant & Landlord.
  - `handleSignOut` storage-clearing + `/login` redirect across all 3.
  - Interactive Tour (`TOUR_STEPS`, spotlight/tooltip positioning) & GSAP welcome overlay in Tenant & Landlord.
  - Notification fetching, unread count, mark-as-read, and deep-linking across all 3.
  - Mobile drawer state, theme toggle, greeting/date helpers, `getInitials`/`resolveAvatarUrl`.

---

## 4. Page Inventory

### Tenant Dashboard
| Sidebar Label | Component & Lines | Data Source | Loading | Empty State | Error Handling | Responsive |
|---|---|---|---|---|---|---|
| Dashboard home | `TenantDashboard.jsx` (3,790) `activeTab === 0` | Real API (`leaseService`, `rentService`, `maintenanceService`, `ratingService`, `notificationService`, `userService`, `profileService`) | Yes | Yes | Friendly (`triggerToast` / silent fallback) | Yes |
| Search | `TenantSearch.jsx` (1,625) | Real API (`propertyService`, `applicationService`, `profileService`, `chatService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |
| Chat | `TenantChat.jsx` (529) | Real API (`supportService`, `chatService`) | Yes | Yes | Friendly (`triggerToast`) | Yes |
| Applications | `TenantApplications.jsx` (1,301) | Real API (`applicationService`, `chatService`, `invoiceService`, `inspectionService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |
| Payment History | `TenantDashboard.jsx` (3,790) `activeTab === 5` | Real API (`rentService`, `leaseService`) | Yes | Yes | Friendly (`triggerToast`) | Yes |
| Settings | `TenantSettings.jsx` (1,642) | Real API (`userService`, `profileService`, `leaseService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |

### Landlord Dashboard
| Sidebar Label | Component & Lines | Data Source | Loading | Empty State | Error Handling | Responsive |
|---|---|---|---|---|---|---|
| Dashboard Home | `LandlordDashboard.jsx` (3,029) `activeTab === 0` | Real API (`propertyService`, `leaseService`, `rentService`, `applicationService`, `maintenanceService`, `ratingService`, `notificationService`, `reminderService`) | Yes | Yes | Friendly (`triggerToast`) | Yes |
| Properties | `LandlordProperties.jsx` (1,098) | Real API (`propertyService`, `leaseService`, `applicationService`, `ratingService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |
| Tenants | `Tenants.jsx` (1,285) | Real API (`propertyService`, `leaseService`, `applicationService`, `chatService`, `reminderService`, `profileService`, `ratingService`, `/users/tenants`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |
| Applications | `LandlordApplications.jsx` (1,543) | Real API (`applicationService`, `chatService`, `leaseService`, `invoiceService`, `inspectionService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |
| Maintenance | `LandlordMaintenance.jsx` (245) | Real API (`maintenanceService`) | Yes | Yes | Friendly (inline + Retry + `triggerToast`) | Yes |
| Chat | `Landllordchat.jsx` (566) | Real API (`supportService`, `chatService`, `applicationService`) | Yes | Yes | Friendly (`triggerToast`) | Yes |
| Schedule | `LandlordCalendar.jsx` (591) | Real API (`reminderService`, `inspectionService`, `maintenanceService`) | **No** | Yes | Friendly (`triggerToast`) | Yes |
| Settings | `Settings.jsx` (1,145) | Real API (`userService`, `profileService`, `leaseService`, `reminderService`) | Yes | Yes | Friendly (`triggerToast` + inline) | Yes |

### Admin Dashboard
| Sidebar Label | Component & Lines | Data Source | Loading | Empty State | Error Handling | Responsive |
|---|---|---|---|---|---|---|
| Dashboard Overview | `AdminDashboard.jsx` (2,969) `overview` | Real API (`adminService`, `propertyService`, `notificationService`) | Yes | Yes | Friendly (`showToast`) | Yes |
| User Management | `AdminDashboard.jsx` `users` | Real API (`adminService`) | Yes | Yes | Friendly (`showToast`) | Yes |
| Listings | `AdminDashboard.jsx` `listings` | Real API (`adminService`, `propertyService`) | Yes | Yes | Friendly (`showToast`) | Yes |
| Property Requests | `AdminDashboard.jsx` `requests` | Real API (`adminService.getPendingRequests`) | Yes | Yes | Friendly (`showToast`) | Yes |
| Recycle Bin / Trash | `AdminDashboard.jsx` `recycle_bin` | Real API (`adminService.getRecycleBinItems`) | Yes | Yes | Friendly (`showToast`) | Yes |
| Review Moderation | `AdminDashboard.jsx` `reviews` | **Hardcoded empty** (`INITIAL_REVIEWS = []`, no API call) | Yes | Yes | Friendly (`showToast`) | Yes |
| Support Messages | `AdminSupportChat.jsx` (184) | Real API (`supportService`) | **No** | Yes | Friendly (`triggerToast` on reply) | **No** (fixed `w-1/3` + `flex-1`) |
| Notifications | `AdminDashboard.jsx` `notifications` | Real API (`notificationService`) | No | Yes | Silent `console.warn` | Yes |
| My Profile | `AdminDashboard.jsx` `profile`\|`settings` | Real API (`authService.getCurrentUser`) + `sessionStorage` | No | N/A | Friendly (`showToast`) | Yes |

### Public & Standalone Sub-Pages
- `GuestDashboard.jsx` (1,201 lines, `/explore`): Real API (`propertyService.getProperties`), loading/empty states, responsive.
- `PropertyView.jsx` (913 lines, `/listings/:id` & `/dashboard/landlord/properties/:id`): Real API (`propertyService.getPropertyById`, `ratingService`).
- `PropertyForm/` (`index.jsx` + `usePropertyFormState.js` 1,358 lines): Real API (`propertyService.createProperty`/`updateProperty`).
- `Application.jsx` (`/apply/:listingId`): Real API (`propertyService`, `applicationService`).

---

## 5. Reusable Components (`lodale-web/src/components/`)

- **UI Primitives:**
  - `Button.jsx` (`children, variant, className, as, ...props`)
  - `Input.jsx` (`label, id, type, light, multiline, rows, className, containerClassName, error, touched, helperText, ...props`)
  - `Avatar.jsx` (`src, name, className, style`)
  - `Logo.jsx` (`LogoMark`, `Logo`, `VerifiedBadge`)
  - `PageLoader.jsx` (no props)
  - `ListingCard.jsx` (`listing`), `ListingCardSkeleton.jsx` (no props)
  - `DropdownWithOther.jsx`, `SearchableDropdown.jsx`, `SearchableOccupationSelect.jsx`, `NigerianLocationSelect.jsx`
  - `PropertyDetailMap.jsx` (`latitude, longitude, title, address, city, state`)
  - `NavBar.jsx` (`transparentMode`), `Footer.jsx`
- **Feature Modals & Views:** `AutomatedRemindersModal.jsx`, `InspectionCalendarModal.jsx`, `InvoiceBuilderModal.jsx`, `LeaseBuilderModal.jsx`, `MoveInSetupModal.jsx`, `QuickEditPropertyModal.jsx`, `RateLandlordModal.jsx`, `RateTenantModal.jsx`, `TenantInvoiceModal.jsx`, `TenantLeaseModal.jsx`, `PropertyView.jsx`, `PropertyForm/` (+ 11 subcomponents).
- **Unused Components:** `EmailVerificationModal.jsx` (0 imports), `RoleAccessPrompt.jsx` (0 imports).
- **Missing Primitives (re-implemented inline):** `Modal`/`Dialog`, `Card`, `Table`, `Badge`/`StatusChip`, `EmptyState`, `Select`/`Checkbox`/`Switch`/`Tabs`, `Chart`.

---

## 6. Auth and Roles

- **Login (`Login.jsx` + `authService.signIn`):** Calls `POST /auth/login`, handles optional `requiresRestorationFee` modal, reads `res.user.primary_role` (defaults to `"tenant"`), stores `lodale_token`, `lodale_user`, `isAuthenticated`, `userRole`, `db_user_id`, `sessionExpiresAt` in both `sessionStorage` and `localStorage` via `safeStorage.js`, and redirects to `/admin/dashboard` or `/dashboard/${userRole}`.
- **Sign-Up (`SignUp.jsx` + `useSignUpForm.js` + `authService.signUp`):** Calls `POST /auth/register`, stores token/user/role in `sessionStorage`, redirects to `/apply/:listingId` or `/dashboard/{tenant|landlord}`.
- **Protected Routes (`App.jsx`):** `AdminProtectedRoute`, `LandlordProtectedRoute`, and `TenantProtectedRoute` check `isAuthenticated`/`adminAuthenticated`/`lodale_token` and read `userRole` (populated from `primary_role` on login). `AdminProtectedRoute` requires `admin`; `LandlordProtectedRoute` allows `landlord` or `admin`; `TenantProtectedRoute` allows `tenant` or `admin`.
- **Wrong-Role URL:** Unauthenticated users redirect to `/login` (or `/admin/login`); authenticated users with a mismatched role redirect to `/access-denied` (`AccessDenied.jsx`).
- **Adding a `manager` Role:** Requires updating `App.jsx` (new `ManagerProtectedRoute` / `/dashboard/manager` or shared landlord route), `Login.jsx` (post-login redirect), `AccessDenied.jsx` (`handleGoBack`), `SignUp.jsx`/`useSignUpForm.js` (invite-only or role picker), and `LandlordDashboard.jsx` (removing strict `pLandlordId === currentUserId` filtering and hardcoded `role: "landlord"` profile merge, plus gating landlord-only actions like payouts/deletions).

---

## 7. API Map

*(Full per-function table in `lodale-web/src/services/*.js`: `adminService`, `applicationService`, `authService`, `chatService`, `inspectionService`, `invoiceService`, `leaseService`, `maintenanceService`, `notificationService`, `profileService`, `propertyService`, `ratingService`, `reminderService`, `rentService`, `supportService`, `userService`, plus direct `apiClient` calls in `LandlordDashboard.jsx` and `Tenants.jsx`.)*

### Frontend Calls with NO Matching Backend Route
- `QuickEditPropertyModal.jsx:236` calls `propertyService.requestPropertyStatusChange(...)` — **does not exist** in `propertyService.js` and no `/api/properties/:id/status-change` route exists on `backend/` (throws `TypeError` at runtime).

### Backend Routes Never Used by Frontend
- `GET /api/health` (`backend/src/server.js:122`)
- `GET /api/admin/properties` (`backend/src/routes/admin.js:22`)
- `GET /api/profile/landlord/:userId`, `GET /api/profile/tenant/:userId` (`backend/src/routes/profile.js:54-55`)
- Defined in `services/*.js` but never called in UI: `PATCH /api/properties/:id/status`, `POST /api/properties/:id/request-deletion`, `POST /api/properties/:id/request-suspension`, `POST /api/properties/:id/save`, `DELETE /api/properties/:id/save`, `POST /api/users/me/deactivate`, `GET /api/leases/:id`.

---

## 8. Sign-Up Flow

- **Login Screen (`Login.jsx`):** Email (or Username for Admin) + Password, client-side lockout check (cleared on mount), inline "Forgot password?" static message (no API call), and optional Restoration Fee modal.
- **Sign-Up Screen (`SignUp.jsx` + `useSignUpForm.js`) — Yes, a NIN step exists:**
  1. **Step 1 (Who are you?):** Role picker (`Tenant` or `Landlord`).
  2. **Step 2 (Verify ID — NIN Step):** 11-digit NIN input. Submitting runs a 2.5s GSAP animation and **simulates** NIMC lookup against a hardcoded `MOCK_NIN_NAMES` array (`nin.slice(-2) % 6`), then shows an `"Is this you?"` confirmation card.
  3. **Step 3 (Your details):** Read-only `First Name` and `Last Name` (locked with `NIN` badge), editable `Email` & `Password` (4-rule checklist), Terms checkbox, `"Complete Sign Up"` (`POST /auth/register`), plus a simulated `"Sign up with Google"` button.

---

## 9. Code Health

- **Files > 800 lines (16 files):** `TenantDashboard.jsx` (3,790), `LandlordDashboard.jsx` (3,029), `LandlordDashboard.css` (2,764), `AdminDashboard.jsx` (2,969), `TenantDashboard.css` (2,058), `TenantSettings.jsx` (1,535), `TenantSearch.jsx` (1,509), `LandlordApplications.jsx` (1,424), `usePropertyFormState.js` (1,358), `TenantApplications.jsx` (1,204), `GuestDashboard.jsx` (1,201), `Tenants.jsx` (1,159), `Settings.jsx` (1,066), `LandlordProperties.jsx` (1,001), `DashboardAddProperty.css` (928), `PropertyView.jsx` (913).
- **Inline `style={{` counts (263 across 19 files):** Top offenders: `GuestDashboard.jsx` (170), `RequestInfo.jsx` (19), `ListingCard.jsx` (15), `TenantDashboard.jsx` (10), `TenantSearch.jsx` (9), `TenantChat.jsx` (7), `Landllordchat.jsx` (6), `LandlordDashboard.jsx` (5).
- **`console.log` statements:** `0` in `lodale-web/src/`.
- **`TODO` / `FIXME` comments:** `0` in `lodale-web/src/`.
- **Unused components:** `EmailVerificationModal.jsx`, `RoleAccessPrompt.jsx`.
- **Build (`npm --prefix lodale-web run build`):** Succeeded in 28.61s (1,993 modules transformed) with **0 errors and 0 warnings** (only `[PLUGIN_TIMINGS]` informational breakdown).

---

## 10. Screenshots

- **Skipped:** `chrome_devtools` MCP could not connect (`DevToolsActivePort` not found because Google Chrome was not running with remote debugging enabled).

---

## 11. Comparison with Spec (`Lodale_Page_Specification_v3.md`)

### Section 3: Sign-Up & Onboarding
| Spec ID & Page | Status | Missing / Notes |
|---|---|---|
| Sec 3. NIN-first Sign-up & Onboarding | **Partial** | Uses mocked `MOCK_NIN_NAMES` array; missing real NIN API, 3/day rate limit, 18+ checkbox, phone OTP, alt-ID upload, Manager/Admin invites. |

### Part A: Landlord (A1–A12)
| Spec ID & Page | Status | Missing / Notes |
|---|---|---|
| A1. Dashboard Home | **Partial** | Missing cash-vs-earned toggle, Needs Attention dismiss/snooze, Getting Started checklist, manager activity feed. |
| A2. Properties | **Partial** | Missing multi-unit per-unit frequency/duplicate, 5-step draft autosave, drag-reorder photos, auto-approval rules. |
| A3. Tenants | **Partial** | Missing bulk overdue reminders, <30s cash recording with tenant confirm, Notice templates, Evidence Pack PDF. |
| A4. Applications | **Partial** | Missing Kanban pipeline columns, Compare 3 applicants, Guarantor confirmation link flow. |
| A5. Maintenance | **Partial** | Missing Kanban view, Recurring Services tab, response/resolution SLA metrics, vendor assignment. |
| A6. Finance: Performance Overview | **Missing** | No dedicated Performance Overview page, KPIs, overdue ageing chart, or PDF/CSV export. |
| A7. Finance: Receipts | **Partial** | Missing dedicated Receipts/Invoices page, sequential QR receipts, void invoice, partial payments. |
| A8. Documents | **Partial** | Missing dedicated Documents sidebar page, Inspection Reports/Other Docs tabs, renewal addendum, expiry alerts. |
| A9. Managers | **Missing** | No Managers page, invite flow, property scoping, granular permissions, or activity log. |
| A10. Chat | **Partial** | Missing grouping by Tenants/Applicants/Managers/Support, context chips, attachments, mute/report. |
| A11. Settings | **Partial** | Missing Verification tab, Payouts bank tab, Invoice Branding, 2FA, Download Data, wired Delete Account. |
| A12. Profile | **Partial** | Missing dedicated Profile page, category score breakdown, reply-once, flag review, preview as tenant. |

### Part B: Tenant (B1–B9)
| Spec ID & Page | Status | Missing / Notes |
|---|---|---|
| B1. Dashboard | **Partial** | Missing 4-card Balance/Next Rent/Recent/Lease with autopay, multi-tenancy switcher, reliability chip. |
| B2. Search | **Partial** | Missing Saved Searches alerts, Saved notes/price-change/compare-3, save/unsave wiring. |
| B3. Applications | **Partial** | Missing Drafts/Submitted/Approved/Rejected tabs, 5-step autosaved form, 72h expiry, unified Accept & Pay flow. |
| B4. Documents | **Missing** | No dedicated Documents sidebar tab (lease viewing is inside `TenantSettings.jsx`). |
| B5. Maintenance | **Partial** | Missing dedicated Maintenance sidebar tab, timeline, comments, photo/video upload, Confirm Resolved, 7-day reopen. |
| B6. Chat | **Partial** | Missing grouping by Landlords/Managers/Support, context chips, attachments, mute/report. |
| B7. Receipts | **Partial** | Missing To Pay vs Paid tabs, Paystack checkout/virtual account, autopay, dispute, QR receipts. |
| B8. Settings | **Partial** | Missing Verification tab, Payment Methods/Autopay, notification preferences, 2FA, Download Data, Delete Account. |
| B9. Profile | **Missing** | No dedicated Tenant Profile ("rental passport") page. |

### Part C: Admin (C1–C12)
| Spec ID & Page | Status | Missing / Notes |
|---|---|---|
| C1. Dashboard Overview | **Partial** | Missing sign-ups/listings charts, Money cards, partner Health strip, actionable To-Do queue. |
| C2. User Management | **Partial** | Missing Manager/verification filters, View Profile side panel, reset/resend actions, pagination, bulk actions. |
| C3. Listings | **Partial** | Missing city/landlord/reported filters, report counts, fraud signals, pause/feature, side panel. |
| C4. Property Requests | **Partial** | Missing flagged-only auto-approval queue, Why Flagged chips, false-alarm feedback, spot-check sampling. |
| C5. Recycle Bin / Trash | **Partial** | Missing Listings/Documents tabs, 30-day countdown, permanent DELETE confirmation. |
| C6. Review Moderation | **Partial** | Tab exists (`activeTab === "reviews"`) but uses `INITIAL_REVIEWS = []` with no backend API. |
| C7. Support Messages | **Built** | Core support inbox & reply built (`AdminSupportChat.jsx`), lacking ticket status/priority/saved replies. |
| C8. My Profile | **Partial** | Missing 2FA enforcement, password persistence, active sessions list. |
| C9. Verifications | **Missing** | No Verifications queue or manual ID approval workflow. |
| C10. Payments and Revenue | **Missing** | No Payments and Revenue console, payouts, refunds, or CSV export. |
| C11. Audit Log | **Missing** | No Audit Log page or query endpoint. |
| C12. Platform Settings | **Missing** | No Platform Settings page. |

### Part D: Manager (D1–D10)
| Spec ID & Page | Status | Missing / Notes |
|---|---|---|
| D1–D10 (All Manager Pages) | **Missing** | No `manager` role, `ManagerDashboard`, landlord switcher, or permission-scoped manager pages exist in `lodale-web/`. |

