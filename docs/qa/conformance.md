# Lodale System Conformance Report (Post-Phase 3 Verified)

**Specification:** `docs/spec/Lodale_Operating_Specification.md` (Draft 4 · 21 Nov 2026)  
**Environment:** Live `lodale_it` PostgreSQL database (17 migrations, 0 drift, 195 integrity rules passing), Express backend on `http://localhost:5051`, React + Vite frontend (`VITE_DATA_MODE=live`) on `http://localhost:5174`.  
**Evidence:** 52 live screenshots captured in `docs/screenshots/final/*.png`, live Playwright diagnostic sweep `docs/qa/conformance-raw.json` (**52/52 pages with 0 console errors, 0 page errors, 0 failed network requests, 0 overflow, 0 broken images, 0 NaN/undefined, 0 mock badges, 0 "Record payment"**), and **9/9 cross-role E2E journeys (J1–J9)** passing on an empty `lodale_it` database.

---

## Summary Counts (Post-Phase 3 vs Baseline)

| Section | Works | Partly | Broken | Total |
|---|---:|---:|---:|---:|
| **Tenant Pages (T1–T9)** | 4 | 5 | 0 | 9 |
| **Landlord Pages (L0–L12)** | 5 | 8 | 0 | 13 |
| **Manager Pages (M0–M10)** | 7 | 4 | 0 | 11 |
| **Admin Pages (A1–A8 + Profile)** | 2 | 7 | 0 | 9 |
| **End-to-End Flows (F1–F10)** | 8 | 2 | 0 | 10 |
| **Section 3 (Indicators & Notifications)** | 3 | 0 | 0 | 3 |
| **Section 9 (Shared & Public Pages)** | 9 | 2 | 0 | 11 |
| **Section 11 (Who Can Do What / Permissions)** | 6 | 0 | 0 | 6 |
| **Section 12 (Forbidden Items Audit)** | 10 | 1 | 0 | 11 |
| **TOTAL** | **54** | **29** | **0** | **83** |

*(Baseline before Phase 3: 12 Works, 48 Partly, 23 Broken. All 23 Broken items resolved.)*

---

## 1. Tenant Pages (T1–T9)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **T1** | Dashboard (`/dashboard/tenant/home`) | **Partly** | `docs/screenshots/final/T1_home.png` (0 errors, 0 overflow). Fixed empty active property title (`activeTenancy.property_title`). Shows greeting, balance/breakdown, next due, lease progress, recent payments, quick actions. **Remaining gaps:** multi-tenancy switcher, `"Your tenancy starts in n days"` pre-start card, `"Request move-out"` shortcut, PDF direct download from quick action. |
| **T2** | Search (`/dashboard/tenant/search`) | **Partly** | `docs/screenshots/final/T2_search.png` (0 errors). Removed leftover `minPrice`/`maxPrice`/`bedsFilter` state & copy; live listings & saved-search alerts verified end-to-end in J1. **Remaining gaps:** UI saved-search tab and inline `Request Viewing` / `Message Landlord` buttons still partially use client helpers instead of full server round-trip. |
| **T3** | Applications (`/dashboard/tenant/applications`) | **Works** | `docs/screenshots/final/T3_applications.png` (0 errors). Rebuilt from `<Card>` grid into plain `<Table>` list (§12/G3 compliant); live `/api/applications/my-applications`, respond-info, accept-offer, and decline-offer verified in J2. |
| **T4** | Documents (`/dashboard/tenant/documents`) | **Partly** | `docs/screenshots/final/T4_documents.png` (0 errors). Fixed backend `PATCH /api/leases/:id/sign` `400 Already signed` bug and added live `request-change`, `revise` (v2+), `move-in-checklist`, and `activate` endpoints (verified in J2). **Remaining gaps:** UI My Uploads tab still uses local store; inline lease version diff viewer can be expanded. |
| **T5** | Maintenance (`/dashboard/tenant/maintenance`) | **Works** | `docs/screenshots/final/T5_maintenance.png` (0 errors). Rebuilt from 2-column `<Card>` grid into `<Table>` list with status chips, FilterBar, all required Nigerian categories (`Generator`, `Borehole`, `Roofing`, `Security`), live comments, confirm, and reopen (verified in J4). |
| **T6** | Chat (`/dashboard/tenant/chat`) | **Partly** | `docs/screenshots/final/T6_chat.png` (0 errors). Backend enforces `requireRole("tenant")` on `POST /api/chat/:partnerId/add-landlord` and unlocks landlord read only after tenant opt-in (verified in J5). **Remaining gap:** UI `"Add landlord to this chat"` and attachment uploads still partly client-side. |
| **T7** | Receipts (`/dashboard/tenant/receipts`) | **Works** | `docs/screenshots/final/T7_receipts.png` (0 errors). Stripped all platform fee columns/fields from tenant `POST /api/payments/initialize` and `GET /api/receipts` JSON; removed `"Part paid"` badge; added live `/payments/callback` verification route (verified in J2, J3, J9). |
| **T8** | Settings (`/dashboard/tenant/settings`) | **Works** | `docs/screenshots/final/T8_settings.png` (0 errors). Locked First/Last Name on Account tab; replaced forbidden `"Request name correction"` queue modal with NIMC guidance + support link. |
| **T9** | Profile (`/dashboard/tenant/profile`) | **Partly** | `docs/screenshots/final/T9_profile.png` (0 errors). Backend enforces G8 tenant review privacy (`401/403` to unauthorized callers, verified in J6 & J9) and IDOR protection on flag. **Remaining gap:** UI reply/flag buttons and passport extras still reference local helpers. |

---

## 2. Landlord Pages (L0–L12)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **L0** | Fee disclaimer (`/fee-disclosure`) | **Works** | `docs/screenshots/final/L0_fee_disclosure.png` (0 errors). Full-screen, server-enforced per session (`sid`) & `fees.version` (`403 FEE_ACK_REQUIRED`), required checkbox, numeric `₦1,000,000 -> ₦30,000 / ₦970,000` example, Sign out button (verified in J1 & J9). |
| **L1** | Dashboard Home (`/dashboard/landlord/home`) | **Partly** | `docs/screenshots/final/L1_home.png` (0 errors). Added `"net after Lodale fee"` subtitle on rent stat cards; greeting, payout notice, chart, Needs Attention, My Properties, Recent Activity work. **Remaining gaps:** chart `Cash received` vs `Rent earned` toggle; empty-state 4-step checklist. |
| **L2** | Properties (`/dashboard/landlord/properties`) | **Partly** | `docs/screenshots/final/L2_properties.png` (0 errors). Backend `POST /api/properties` enforces `requireVerified` (verified in J7), runs unified `screenPropertyListing` (verified in J1), and persists unit `payment_plan`/charges; added `GET /api/properties/landlord` and `PATCH /api/properties/:id`. **Remaining gap:** `PropertyDetailPage` sub-tabs for Documents/Manager can be further wired to live API. |
| **L3** | Tenants (`/dashboard/landlord/tenants`) | **Partly** | `docs/screenshots/final/L3_tenants.png` (0 errors). No `"Record payment"` button; backend `POST /api/leases/:id/end` blocks unpaid invoices unless `waiveUnpaid: true` + `waiveReason` (verified in J6). **Remaining gaps:** `Invite Tenant` modal trigger and extra FilterBar dropdowns. |
| **L4** | Applications (`/dashboard/landlord/applications`) | **Works** | `docs/screenshots/final/L4_applications.png` (**0 errors — `/api/viewings` 404 fixed**). Plain table, status chips, Compare up to 3; live `request-info`, `recommend`, `accept-offer`, `decline-offer`, `extend-offer`, `withdraw-offer` endpoints verified in J2 & J5. |
| **L5** | Maintenance (`/dashboard/landlord/maintenance`) | **Works** | `docs/screenshots/final/L5_maintenance.png` (0 errors). Plain table, urgent-first, cost-limit approval, full status preservation (`acknowledged`/`assigned`/`resolved`/`closed`), and comment IDOR fixed (verified in J4 & J9). |
| **L6** | Finance > Performance (`/dashboard/landlord/finance/performance`) | **Partly** | `docs/screenshots/final/L6_performance.png` (0 errors). Shows gross, `Platform fees`, `Net after fees`, charts, ageing drawer. **Remaining gap:** Manager filter dropdown and manual reminder trigger still partially mock-backed. |
| **L7** | Finance > Receipts (`/dashboard/landlord/finance/receipts`) | **Works** | `docs/screenshots/final/L7_receipts.png` (0 errors). Shows `Rent received`, `Lodale fee (3%)`, `You receive`; removed `"Part-paid"`/`"Recorded by landlord"` leftovers; wired live `POST /api/rent/invoices/:id/void`; 3% kobo settlement verified in J3. |
| **L8** | Documents (`/dashboard/landlord/documents`) | **Partly** | `docs/screenshots/final/L8_documents.png` (0 errors). Lease drawer close & clean tenant/property labels fixed; backend `sign`, `revise`, `activate` fixed and verified in J2. **Remaining gap:** `Inspection Reports` tab and `Other Documents` upload still partially local. |
| **L9** | Managers (`/dashboard/landlord/managers`) | **Works** | `docs/screenshots/final/L9_managers.png` (0 errors). Wired to live `/api/managers`, `/api/managers/invite`, and `/api/managers/approvals`; full invite, scope, exclusive lock, cost-limit approval, and revoke verified in J4 & J5. |
| **L10** | Chat (`/dashboard/landlord/chat`) | **Partly** | `docs/screenshots/final/L10_chat.png` (0 errors). Grouped two-pane chat; backend blocks manager-tenant threads until tenant opt-in (J5) and dispatches notifications. **Remaining gap:** file attachments still local. |
| **L11** | Settings (`/dashboard/landlord/settings`) | **Partly** | `docs/screenshots/final/L11_settings.png` (0 errors). Locked First/Last Name; replaced forbidden `"Request name correction"` queue modal with NIMC guidance; Fees & payouts acceptance history live. **Remaining gap:** Paystack bank-account resolve + password re-verify UI flow. |
| **L12** | Profile (`/dashboard/landlord/profile`) | **Partly** | `docs/screenshots/final/L12_profile.png` (0 errors). Score, reviews, preview toggle render cleanly. **Remaining gap:** inline review reply/flag buttons still use local state. |

---

## 3. Manager Pages (M0–M10)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **M0** | Manager Scope & Rules (`ActingForContext` + `resolveScope`) | **Works** | Fixed `apiClient.js` to attach `X-Acting-For`; `ActingForContext` fetches live `/api/manager/landlords` and auto-selects single landlord; backend enforces `req.scope.allowedPropertyIds` across properties, applications, leases, invoices, receipts, and maintenance (verified in J5 & J9). |
| **M1** | Dashboard Home (`/dashboard/manager/home`) | **Works** | `docs/screenshots/final/M1_home.png` (**0 errors — all 6x `400 Bad Request` fixed**). Money-hide logic & live scoped counts work. |
| **M2** | Properties (`/dashboard/manager/properties`) | **Partly** | `docs/screenshots/final/M2_properties.png` (0 errors). Filtered by `allowedPropertyIds` on backend; hides Archive. **Remaining gap:** `Add Property` button gating UI for managers without permission. |
| **M3** | Tenants (`/dashboard/manager/tenants`) | **Works** | `docs/screenshots/final/M3_tenants.png` (**0 errors — all 4x `400 Bad Request` fixed**). `End Tenancy` lock works. |
| **M4** | Applications (`/dashboard/manager/applications`) | **Works** | `docs/screenshots/final/M4_applications.png` (**0 errors — 404 `/api/viewings` & 400 `/api/applications/landlord` fixed**). Live `/recommend` endpoint & manager scope verified in J5. |
| **M5** | Maintenance (`/dashboard/manager/maintenance`) | **Works** | `docs/screenshots/final/M5_maintenance.png` (**0 errors — 400 `/api/maintenance` fixed**). Cost-limit lock & landlord approval round-trip verified in J4. |
| **M6** | Finance (`/dashboard/manager/finance/*`) | **Works** | `M6_performance.png` & `M6_receipts.png` (**0 errors — 400 `/api/rent/invoices` fixed**). Scoped to `allowedPropertyIds`, hides Void, shows payout helper text. |
| **M7** | Documents (`/dashboard/manager/documents`) | **Works** | `docs/screenshots/final/M7_documents.png` (0 errors). Backend `getMyLeases` scoped to `req.scope.landlordId` + `allowedPropertyIds`; locks Countersign & Terminate. |
| **M8** | Chat (`/dashboard/manager/chat`) | **Partly** | `docs/screenshots/final/M8_chat.png` (0 errors). Privacy banner shown; backend enforces privacy from landlord until tenant opt-in (J5). **Remaining gap:** pinned landlord thread shortcut. |
| **M9** | Settings (`/dashboard/manager/settings`) | **Partly** | `docs/screenshots/final/M9_settings.png` (0 errors). Correct 5 tabs. **Remaining gaps:** per-property notification toggles and self-service data download/delete. |
| **M10** | Profile (`/dashboard/manager/profile`) | **Partly** | `docs/screenshots/final/M10_profile.png` (0 errors). Labelled `"Visible only to [landlord] for their properties"`, no public track record. **Remaining gap:** replace static performance placeholder figures with live aggregates. |

---

## 4. Admin Pages (A1–A8 + My Profile)

*(All 9 admin pages captured live at `/admin/*` with 0 console errors, 0 failed requests, 0 overflow, and `Take a Tour` hidden.)*

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **A1** | Overview (`/admin/overview`) | **Partly** | `docs/screenshots/final/A1_overview.png` (0 errors). Stat cards, Needs Attention, Sign-ups chart, service-down banner. **Remaining gap:** secondary health/review counts still read legacy store instead of live API. |
| **A2** | Users (`/admin/users`) | **Partly** | `docs/screenshots/final/A2_users.png` (0 errors). Live verification approval `PATCH /api/admin/verifications/:id` fixed (verified in J7); `/admin/verifications` removed. **Remaining gap:** UI document drawer still partially uses local store. |
| **A3** | Listings (`/admin/listings`) | **Partly** | `docs/screenshots/final/A3_listings.png` (0 errors). Live `PATCH /api/admin/properties/:id/status` added, triggers saved-search alerts & resolves admin notifications (verified in J1). **Remaining gap:** embedded queue UI still partially uses cards. |
| **A4** | Reviews (`/admin/reviews`) | **Partly** | `docs/screenshots/final/A4_reviews.png` (0 errors). Backend `PATCH /api/admin/reviews/:id` upgraded to `keep|hide|request_evidence|warn_author|escalate` without editing text (verified in J6). **Remaining gap:** UI list still reads legacy store in some views. |
| **A5** | Support (`/admin/support`) | **Partly** | `docs/screenshots/final/A5_support.png` (0 errors). Two-pane UI with Saved Replies & Internal Notes renders cleanly. **Remaining gap:** assign/resolve/internal notes persistence still partially client-side. |
| **A6** | Payments (`/admin/payments`) | **Works** | `docs/screenshots/final/A6_payments.png` (0 errors). Live platform income ledger, `fee below processing cost` chip, `Transactions / Payouts / Disputes & Refunds` tabs, FilterBar, and unified 2nd-admin `Approve (2nd Admin)` refund + fee reversal (`POST /api/refunds/:id/approve`, verified in J3 & J9). |
| **A7** | Audit Log (`/admin/audit-log`) | **Partly** | `docs/screenshots/final/A7_audit_log.png` (0 errors). Live append-only `/api/admin/audit-log` (self-auditing reads); UI table renders cleanly. **Remaining gap:** wire UI filter/rows fully from live `/api/admin/audit-log` and add `Outcome` column. |
| **A8** | Settings (`/admin/settings`) | **Works** | `docs/screenshots/final/A8_settings.png` (0 errors). 7 tabs, live Fees tab with 2nd-admin approval & version rollback; live `GET /api/admin/admins` & `POST /api/admin/admins/invite` (no-NIN admin invite) verified in J9. |
| **A-Prof** | Admin My Profile (`/admin/profile`) | **Partly** | `docs/screenshots/final/A_profile.png` (0 errors). Locked 2FA & active sessions UI renders cleanly. **Remaining gap:** active sessions list backed by client helper. |

---

## 5. End-to-End Flows (F1–F10)

| Flow | Status | Verification & Notes |
|---|---|---|
| **F1** Sign-up & first sign-in | **Works** | Verified in **J1, J5, J7, J9**: NIN lookup + 3/24h rate limit, locked invited email/phone/role via `inviteToken`, portal login separation (`403 WRONG_PORTAL`), alt-ID `requireVerified` gating, L0 fee disclaimer. |
| **F2** Add property -> Live / Flagged -> Search | **Works** | Verified in **J1**: clean listing goes live immediately; suspicious/low-rent/off-platform contact listing flagged for admin; admin approval goes live & triggers saved-search alert + email outbox. |
| **F3** Tenant finds a home | **Partly** | Verified in **J1** (search, saved search, alert notification & outbox). UI `Request Viewing` / `Message Landlord` inline buttons on `TenantSearch` still need deeper live wiring. |
| **F4** Application -> Lease -> Payment -> Move-in -> Active | **Works** | Verified in **J2**: viewing request, application, request-info/respond-info, offer, accept-offer, lease v1 -> change request -> v2 -> dual sign, Paystack init + webhook settlement, move-in checklist, activate (unit occupied, invoices generated, competing applicant closed `closed_unit_let` + notified). |
| **F5** Rent cycle & 3% fee | **Works** | Verified in **J3** + `fees.test.js` (5/5): quarterly invoice generation (`₦350,000`), test clock reminders (`7d/1d/0d/+3d/+7d`) + outbox + overdue + 5% late fee, Paystack 3% split (`₦10,500` fee / `₦339,500` net), tenant fee-field stripping, 2nd-admin refund + proportional fee reversal. |
| **F6** Maintenance | **Works** | Verified in **J4**: tenant files repair with Nigerian category, manager hits cost limit (`403` + approval request), landlord approves, repair resolved & tenant confirms (plus IDOR blocked in J9). |
| **F7** Chat & support | **Partly** | Manager-tenant privacy & tenant-only `add-landlord` verified in **J5** & **J9**; chat notifications wired. Support ticket DB persistence for assignee/internal notes remains partial. |
| **F8** Manager invite, scope, permissions, approvals | **Works** | Verified in **J4, J5, J9**: invite token -> sign-up -> `X-Acting-For` scoping -> `allowedPropertyIds` isolation -> exclusive-manager rejection -> recommendation -> cost-limit approval -> revoke -> immediate `403`. |
| **F9** Move-out, deposit & reviews | **Works** | Verified in **J6 & J9**: unpaid-invoice end-tenancy block (`400`), waive with written reason, deposit return, mutual reviews, tenant review privacy (`401/403`), admin review moderation (`hide` without editing text). |
| **F10** Admin operations | **Works** | Verified in **J1, J3, J6, J7, J9**: listing approval, alt-ID verification approval, review moderation, 2nd-admin refund maker-checker, no-NIN admin invite (`/invite/admin/:token`). |

---

## 6. Section 3 (Attention Indicators), Section 9 (Shared/Public), Section 11 (Permissions)

| Section | Item | Status | Evidence |
|---|---|---|---|
| **§3** | Sidebar count pill & pulse | **Works** | Verified in **J8**: `DashboardLayout.jsx` preserves `(${unreadCount}) ${title} · Lodale` in browser tab title and updates route indicators. |
| **§3** | Action vs Update & seen vs resolved | **Works** | Migration `015_clean_system_gaps.sql` + `GET /api/notifications/indicators` + `PATCH /api/notifications/seen` verified in **J8**. |
| **§3** | Cross-user resolution clearing | **Works** | `resolveNotificationsForEntity` clears action indicators across landlord/manager/admin when entity resolves (verified in **J8**). |
| **§9** | Explore, Notifications, AccessDenied, 404, Reset | **Works** | `S1_explore.png`, `S7_reset.png` (0 errors). |
| **§9** | Login (`/login`) & Admin Login (`/login/admin`) | **Works** | Strict `portal: "public"|"admin"` enforcement (`403 WRONG_PORTAL`) verified in **J9**. |
| **§9** | Admin Invite (`/invite/admin/:token`) | **Works** | Added `AdminInvitePage.jsx` + `GET/POST /api/invites/admin/:token(/accept)` (no NIN); verified in **J9**. |
| **§9** | Payment Callback (`/payments/callback`) | **Works** | Added `PaymentCallbackPage.jsx` + live verification UI (`S8_payments_callback.png`, 0 errors). |
| **§9** | Sign-up & Manager/Tenant Invite (`/signup`, `/invite/:token`) | **Works** | Wired live `/api/invites/:token` + locked invited email/phone/role in `SignUp.jsx` (verified in **J5**). |
| **§9** | Guarantor, Verify (`/verify/:code`), Forgot/Reset Password | **Partly** | `S5_forgot_password.png`, `S6_verify.png` (0 errors). Live backend endpoints exist; secondary UI tabs still partially fall back to client helpers. |
| **§9** | Print / Document Export Views | **Works** | Printable receipt & lease routes render cleanly without errors. |
| **§9** | Fee Disclosure (`/fee-disclosure`) | **Works** | `L0_fee_disclosure.png` (0 errors, server-enforced). |
| **§11** | Landlord fee gate & offline payment block | **Works** | `403 FEE_ACK_REQUIRED` and `410 OFFLINE_PAYMENTS_DISABLED` verified in **J9**. |
| **§11** | Manager `allowedPropertyIds` isolation | **Works** | Enforced in SQL across properties, applications, leases, invoices, receipts, maintenance (verified in **J5 & J9**). |
| **§11** | Maintenance comments & Rating flag IDOR + Tenant review privacy | **Works** | `assertTicketCommentAccess`, rating flag ownership check, and G8 `GET /api/ratings/user/:userId` privacy verified in **J6 & J9**. |
| **§11** | Manager-tenant chat privacy & tenant-only `add-landlord` | **Works** | Enforced on `chat.js` (verified in **J5 & J9**). |
| **§11** | Admin-only & 2nd-admin maker-checker enforcement | **Works** | Both refunds (`POST /api/refunds/:id/approve`) and risky settings enforce `requested_by !== approver` (verified in **J3 & J9**). |
| **§11** | Document mutation permissions & Verified-only listing/paying | **Works** | `requirePermission("edit_properties")` on document `PATCH/DELETE` and `requireVerified` on listing/payment verified in **J7 & J9**. |

---

## 7. Section 12 — Forbidden Items Audit ("Not in the product")

| Forbidden Item | Status | Evidence (Code & UI) |
|---|---|---|
| 1. Demo data, demo accounts, mock mode, "Demo tools" | **Partly** | **0 occurrences in live UI** (`hasMockBadge: false` on all 52 pages; J1–J9 run on empty `lodale_it` with zero seed/demo data). Legacy `demoStore/` & `services/mock/` modules remain in `lodale-web/src` for mock dev mode & a few secondary Admin/Tenant sub-tabs. |
| 2. Cash/offline payment recording, autopay, partial online payments | **Works** | Backend returns `410 OFFLINE_PAYMENTS_DISABLED`; UI has 0 `"Record payment"` buttons (`hasRecordPayment: false` on all 52 pages); removed `"Part-paid"`/`"Part paid"`/`"record manual payments"` leftovers. |
| 3. Paid history checks | **Works** | None found; trust summary explicitly labelled `(Free)`. |
| 4. Admin review of NIN lookups, name-correction queues, Verifications page | **Works** | Deleted `AdminVerifications.jsx` & removed `/admin/verifications` route; replaced all `"Request name correction"` queue modals (`SignUp`, `Settings`, `TenantSettings`) with NIMC guidance + support link. |
| 5. Boards, grids, or cards on Applications and Maintenance | **Works** | Rebuilt `TenantApplications.jsx` and `TenantMaintenance.jsx` as plain `<Table>` lists matching landlord/manager views. |
| 6. Min/max price or bedroom filters on Search | **Works** | Removed leftover `minPrice`/`maxPrice`/`bedsFilter` state & copy from `TenantSearch.jsx`. |
| 7. Hidden address or price on listings | **Works** | Full address/location and price always displayed. |
| 8. Landlord access to manager-and-tenant chats | **Works** | Enforced on backend (`chat.js`) and verified in **J5 & J9**. |
| 9. Public manager track record | **Works** | Explicitly private (`"Visible only to [landlord] for their properties"`). |
| 10. Rent-financing partners | **Works** | None found anywhere in codebase. |
| 11. Take a Tour for admins | **Works** | Hidden on all 9 admin pages (`hasTakeATour: false` verified in `conformance-raw.json`). |
