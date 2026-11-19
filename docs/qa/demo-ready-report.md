# Lodale Demo-Ready QA Report (`polish/demo-ready`)

- **Branch:** `polish/demo-ready` (started from `polish/final`, tagged `pre-demo-ready`)
- **Generated:** 2026-11-19
- **Mode:** `VITE_DATA_MODE=mock`

## Build & Lint
- `npm --prefix lodale-web run build`: **Passed** (0 errors, 2455 modules transformed).
- `npm --prefix lodale-web run lint` (`oxlint`): **Passed** (0 errors; 75 pre-existing warnings).

## Automated Playwright Verification
| Suite | Scope | Result |
|---|---|---|
| `npm --prefix lodale-web run qa:audit:quick` (`qa/audit.spec.js --quick`) | 92 route/viewport checks across `public`, `landlord`, `manager`, `tenant`, `admin` at 390px & 1440px (light) | **Passed (1/1)** — 0 console errors, 0 page errors, 0 failed requests, 0 horizontal overflows, 0 broken images |
| `qa/dataIntegrity.spec.js` | Demo store referential integrity, derived balances, manager scoping, and rendered pages across roles (`NaN`/`undefined`/`Your Home`) | **Passed (2/2)** |
| `qa/typing.spec.js` | Focus retention while typing `"Chinedu Okeke"` (40ms delay) in Add Property Manager modal, Generate Invoice modal, Admin Audit Log filter, and Review Document drawer | **Passed (2/2)** |
| `qa/tour.spec.js` | Spotlight tour at 1440px (Landlord), bottom-sheet tour at 390px via `Restart tours` (Tenant), and `Take a Tour` hidden on Admin | **Passed (3/3)** |
| `qa/fonts-and-buttons.spec.js` | Full sequential button-click + computed-font scan across all routes | **Timed out** at 600s (`page.goto` hit 10m global test timeout after visiting most routes) |

## Key Implemented Changes
1. **Single Source of Truth (`src/lib/demoStore/selectors.js` & `seed.js`):** Derived tenant balances, invoices, receipts, overdue flags, lease progress, landlord KPIs, admin KPIs, and manager scoping directly from `lodale_demo_v1`.
2. **Tenant Home & Autopay Removal (`TenantHome.jsx`, `TenantReceipts.jsx`, `TenantSettings.jsx`):** Rebuilt Tenant Home on a 12-column grid (Balance with Breakdown Drawer, Next rent due, My Lease progress + Renew CTA, My Tenancy, Recent payments & 2x2 quick actions) and removed all Autopay controls/endpoints.
3. **One-Row `FilterBar` & Clean Tenant Search (`FilterBar.jsx`, `TenantSearch.jsx`, Admin & Landlord pages):** Single non-wrapping desktop row with `More` popover, `DateRangeFilter`, and `Clear (n)` + mobile bottom-sheet `Drawer`.
4. **Admin Polish (`AdminUsers.jsx`, `AdminListings.jsx`, `AdminAuditLog.jsx`, `AdminSettings.jsx`, `AdminOverview.jsx`, `DashboardLayout.jsx`):** Merged `alternative_id` review into Users (`ID document` chip + `Needs ID review` filter + `Review document` Drawer), added full-height listing review Drawer, 6 interactive Settings tabs with unsaved-changes guard, updated Audit Log subtitle, and hid `Take a Tour` + duplicate top-bar label on Admin.
5. **Landlord Lists, Sidebar & Focus Fix (`LandlordApplications.jsx`, `LandlordMaintenance.jsx`, `DashboardLayout.jsx`, `Modal.jsx`, `Drawer.jsx`):** Replaced Kanban boards with list `Table`s + segmented status chips, collapsed `Finance` sidebar group by default outside finance routes, and stabilized `Modal`/`Drawer` `useEffect` dependencies (`[isOpen]`) to eliminate keystroke focus loss.
6. **Spotlight Tour (`src/config/tours.js`, `DashboardTour.jsx`):** Role-scoped spotlight tours for Tenant, Landlord, and Manager with mobile bottom sheet and `Restart tours` in avatar menu.
7. **Typography & Spec (`Card.jsx`, `docs/audit/Lodale_Page_Specification_v3.md`):** Switched `CardTitle` and card headings to `font-sans` and updated the page specification.

## Screenshots
- Saved 100 audit screenshots to `docs/screenshots/demo-ready/` (copied from `docs/screenshots/qa/`).
