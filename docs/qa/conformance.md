# Lodale System Conformance Report (Baseline)

**Specification:** `docs/Lodale_Operating_Specification (3).md` (Draft 4 · 21 Nov 2026)  
**Environment:** Live `lodale_it` PostgreSQL database, Express backend on `http://localhost:5051`, React + Vite frontend (`VITE_DATA_MODE=live`) on `http://localhost:5174`.  
**Evidence:** Screenshots captured in `docs/screenshots/final/*.png`, live Playwright diagnostic log in `docs/qa/conformance-raw.json`, and full-stack source audits.

---

## Summary Counts (Baseline before Phase 3 Fixes)

| Section | Works | Partly | Broken | Total |
|---|---:|---:|---:|---:|
| **Tenant Pages (T1–T9)** | 0 | 8 | 1 | 9 |
| **Landlord Pages (L0–L12)** | 1 | 11 | 1 | 13 |
| **Manager Pages (M0–M10)** | 1 | 5 | 5 | 11 |
| **Admin Pages (A1–A8 + Profile)** | 0 | 9 | 0 | 9 |
| **End-to-End Flows (F1–F10)** | 0 | 6 | 4 | 10 |
| **Section 3 (Indicators & Notifications)** | 0 | 1 | 2 | 3 |
| **Section 9 (Shared & Public Pages)** | 4 | 4 | 3 | 11 |
| **Section 11 (Who Can Do What / Permissions)** | 1 | 2 | 3 | 6 |
| **Section 12 (Forbidden Items Audit)** | 5 | 2 | 4 | 11 |
| **TOTAL** | **12** | **48** | **23** | **83** |

---

## 1. Tenant Pages (T1–T9)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **T1** | Dashboard (`/dashboard/tenant/home`) | **Partly** | `docs/screenshots/final/T1_home.png` (0 console errors, 0 overflow). Shows greeting, balance/breakdown, next due, lease progress, recent payments, quick actions. **Gaps:** missing multi-tenancy switcher, missing `"Your tenancy starts in n days"` pre-start card, missing pending application next-step card, missing `"Request move-out"` link, `Renew` routes to Chat instead of renewal request, `Latest receipt` navigates instead of PDF download. |
| **T2** | Search (`/dashboard/tenant/search`) | **Partly** | `docs/screenshots/final/T2_search.png` (0 errors). Shows 3 tabs, FilterBar, photo cards, map drawer. **Gaps:** leftover `minPrice`/`maxPrice`/`bedsFilter` state & copy (`TenantSearch.jsx:134-136,498`), saved searches use mock store, detail drawer missing price breakdown & recent reviews, `Request Viewing` only shows toast, `Message Landlord` doesn't open/create thread. |
| **T3** | Applications (`/dashboard/tenant/applications`) | **Partly** | `docs/screenshots/final/T3_applications.png` (0 errors). Has 4 tabs & 5-step modal. **Gaps:** renders `<Card>` cards instead of a list/table (violates G3/§12), no detail page for submitted apps, `Decline offer` calls `"withdrawn"` without reason. |
| **T4** | Documents (`/dashboard/tenant/documents`) | **Partly** | `docs/screenshots/final/T4_documents.png` (0 errors). Has 3 tabs & clauses. **Gaps:** one-click sign skips typed full name + declaration + code; backend `PATCH /api/leases/:id/sign` fails with `400 Already signed` bug (`leases.js:40-51` + `leaseController.js:128`); missing version history diff & signature trail; My Uploads uses mock store. |
| **T5** | Maintenance (`/dashboard/tenant/maintenance`) | **Broken** | `docs/screenshots/final/T5_maintenance.png` (0 errors). **Violates G3/§12:** renders 2-column `<Card>` grid instead of a table/list; missing status chips with counts and FilterBar; missing categories (`Generator`, `Borehole`, `Roofing`, `Security`); comments endpoint has critical IDOR. |
| **T6** | Chat (`/dashboard/tenant/chat`) | **Partly** | `docs/screenshots/final/T6_chat.png` (0 errors). Two-pane grouped list works. **Gaps:** `"Add landlord to this chat"` is local state only (not wired to `POST /api/chat/:partnerId/add-landlord`); attachments use mock store. |
| **T7** | Receipts (`/dashboard/tenant/receipts`) | **Partly** | `docs/screenshots/final/T7_receipts.png` (0 errors). Shows `To Pay`/`Paid`, Paystack checkout, QR drawer with `"Paid securely through Lodale"` and no fee line. **Gaps:** missing FilterBar; `Dispute invoice` only shows toast; `callbackUrl` skips `/payments/callback`; backend `POST /api/payments/initialize` and `GET /api/receipts` leak `platform_fee_kobo` fields to tenant JSON; leftover `"Part paid"` badge. |
| **T8** | Settings (`/dashboard/tenant/settings`) | **Partly** | `docs/screenshots/final/T8_settings.png` (0 errors). **Gaps:** Account name is editable (must be locked), password fields not wired, extra `"Payment methods"` tab, Verification still opens forbidden `"Request name correction"` queue modal instead of NIMC guidance + support link. |
| **T9** | Profile (`/dashboard/tenant/profile`) | **Partly** | `docs/screenshots/final/T9_profile.png` (0 errors). Shows reliability score, `"New · ID Verified"`, preview toggle. **Gaps:** review reply/flag and passport extras use mock stores; backend `GET /api/ratings/user/:userId` is unauthenticated (exposes tenant reviews publicly, violating G8). |

---

## 2. Landlord Pages (L0–L12)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **L0** | Fee disclaimer (`/fee-disclosure`) | **Works** | `docs/screenshots/final/L0_fee_disclosure.png` (0 errors). Full-screen, server-enforced per session (`sid`) & `fees.version` (`403 FEE_ACK_REQUIRED`), required checkbox, numeric `₦1,000,000 -> ₦30,000 / ₦970,000` example, Sign out button. |
| **L1** | Dashboard Home (`/dashboard/landlord/home`) | **Partly** | `docs/screenshots/final/L1_home.png` (0 errors). Greeting, payout notice, 4 stat cards, chart, Needs Attention, My Properties, Recent Activity. **Gaps:** rent stat cards omit `"net after Lodale fee"` underneath; chart missing `Cash received` vs `Rent earned` toggle; Needs Attention missing `"Manager recommendations"`; empty state missing 4-step checklist. |
| **L2** | Properties (`/dashboard/landlord/properties`) | **Partly** | `docs/screenshots/final/L2_properties.png` (0 errors). Photo cards + list toggle + wizard + 8-tab detail. **Gaps:** hardcodes `"Manager: Unassigned"`; `PropertyDetailPage` Documents/Manager tabs are placeholders; unit wizard defaults rent period to `"annually"` instead of required with no default (`annual, bi-annual, quarterly, monthly`); `POST /api/properties` missing `requireVerified` and drops `payment_plan`/charges on unit insert. |
| **L3** | Tenants (`/dashboard/landlord/tenants`) | **Partly** | `docs/screenshots/final/L3_tenants.png` (0 errors). No `"Record payment"` button. **Gaps:** missing `Invite Tenant` button/modal; FilterBar missing Property & Rent status filters; `End Tenancy` does not block unpaid invoices unless waived with reason. |
| **L4** | Applications (`/dashboard/landlord/applications`) | **Broken** | `docs/screenshots/final/L4_applications.png` — **2x `404 GET /api/viewings` console/network errors**. Uses plain table, status chips, Compare up to 3. **Gaps:** `/api/viewings` missing on backend; opening an app doesn't auto-transition `submitted` -> `under_review`; missing `Extend offer (+24h)` / `Withdraw offer` / `Request info` / `Recommend` backend endpoints. |
| **L5** | Maintenance (`/dashboard/landlord/maintenance`) | **Partly** | `docs/screenshots/final/L5_maintenance.png` (0 errors). Plain table, urgent-first, cost-limit lock. **Gaps:** missing Category filter & dedicated Acknowledge action; `maintenanceController` collapses statuses; `GET/POST /api/maintenance/:id/comments` has critical IDOR. |
| **L6** | Finance > Performance (`/dashboard/landlord/finance/performance`) | **Partly** | `docs/screenshots/final/L6_performance.png` (0 errors). Shows gross, `Platform fees`, `Net after fees`, charts, ageing drawer. **Gaps:** Manager filter disabled; overdue reminder calls mock service. |
| **L7** | Finance > Receipts (`/dashboard/landlord/finance/receipts`) | **Partly** | `docs/screenshots/final/L7_receipts.png` (0 errors). Shows `Rent received`, `Lodale fee (3%)`, `You receive`, no Record Payment button. **Gaps:** `Void` only mutates local React state (doesn't call `POST /api/rent/invoices/:id/void`); leftover `Part-paid` filter/status. |
| **L8** | Documents (`/dashboard/landlord/documents`) | **Partly** | `docs/screenshots/final/L8_documents.png` (0 errors). Lease drawer close fixed. **Gaps:** missing `Inspection Reports` tab & FilterBar; `PATCH /api/leases/:id/sign` backend bug (`400 Already signed`); `Other Documents` uses mock store; missing live `Revise` endpoint. |
| **L9** | Managers (`/dashboard/landlord/managers`) | **Partly** | `docs/screenshots/final/L9_managers.png` (0 errors). Full 4-step Add Manager modal, Exclusive switch, Approval requests panel. **Gaps:** reads/writes mock `managersMock.js` instead of live `/api/managers*` endpoints. |
| **L10** | Chat (`/dashboard/landlord/chat`) | **Partly** | `docs/screenshots/final/L10_chat.png` (0 errors). Grouped two-pane chat. **Gaps:** attachments/reports use mock store; `POST /api/chat` doesn't validate active relationship. |
| **L11** | Settings (`/dashboard/landlord/settings`) | **Partly** | `docs/screenshots/final/L11_settings.png` (0 errors). All 8 tabs, Fees & payouts tab with acceptance history. **Gaps:** Account name editable; password change not wired; payout bank uses free text instead of Paystack bank resolve + server password re-verify; Verification still has `"Request name correction"` queue modal. |
| **L12** | Profile (`/dashboard/landlord/profile`) | **Partly** | `docs/screenshots/final/L12_profile.png` (0 errors). Score, reviews, preview toggle. **Gaps:** reply/flag use mock store; category bars derive identically from overall avg. |

---

## 3. Manager Pages (M0–M10)

| ID | Page | Status | Evidence & Findings |
|---|---|---|---|
| **M0** | Manager Scope & Rules (`ActingForContext` + `resolveScope`) | **Broken** | **`apiClient.js` does not attach `X-Acting-For` header in live mode**, causing `400 Bad Request` (`ACTING_FOR_REQUIRED`) across M1, M3, M4, M5, M6! Also `ActingForContext` reads mock `managersMock` instead of `/api/manager/landlords`, fails to auto-select when `landlords.length === 1`, and backend never filters queries by `req.scope.allowedPropertyIds`. |
| **M1** | Dashboard Home (`/dashboard/manager/home`) | **Broken** | `docs/screenshots/final/M1_home.png` — **6x `400 Bad Request`** (`/api/applications/landlord`, `/api/rent/invoices`, `/api/maintenance`) due to missing `X-Acting-For` header. Money-hide logic works. |
| **M2** | Properties (`/dashboard/manager/properties`) | **Partly** | `docs/screenshots/final/M2_properties.png` (0 errors). Hides Archive. **Gaps:** `Add Property` button not locked/gated for managers; not filtered by `allowedPropertyIds`. |
| **M3** | Tenants (`/dashboard/manager/tenants`) | **Broken** | `docs/screenshots/final/M3_tenants.png` — **4x `400 Bad Request`** (`/api/rent/invoices`, `/api/maintenance`). `End Tenancy` lock works. |
| **M4** | Applications (`/dashboard/manager/applications`) | **Broken** | `docs/screenshots/final/M4_applications.png` — **2x `404 /api/viewings` + 2x `400 /api/applications/landlord`**. Recommend action UI works; backend missing `/recommend` & manager scope check in `applicationController`. |
| **M5** | Maintenance (`/dashboard/manager/maintenance`) | **Broken** | `docs/screenshots/final/M5_maintenance.png` — **2x `400 /api/maintenance`**. Cost-limit `LockedAction` UI & backend check exist. |
| **M6** | Finance (`/dashboard/manager/finance/*`) | **Partly** | `M6_performance.png` (0 errors; `<Permitted>` works) / `M6_receipts.png` (**2x `400 /api/rent/invoices`**). Hides Void, shows payout helper text. |
| **M7** | Documents (`/dashboard/manager/documents`) | **Partly** | `docs/screenshots/final/M7_documents.png` (0 errors). Locks Countersign & Terminate. **Gap:** backend `leaseController` checks `landlord_id !== req.user.id` instead of `req.scope.landlordId`. |
| **M8** | Chat (`/dashboard/manager/chat`) | **Partly** | `docs/screenshots/final/M8_chat.png` (0 errors). Privacy banner shown; backend blocks landlord from reading manager-tenant threads. **Gap:** missing pinned landlord thread. |
| **M9** | Settings (`/dashboard/manager/settings`) | **Partly** | `docs/screenshots/final/M9_settings.png` (0 errors). Correct 5 tabs. **Gaps:** name editable; notifications not per-property; missing Download my data & Delete account. |
| **M10** | Profile (`/dashboard/manager/profile`) | **Works** | `docs/screenshots/final/M10_profile.png` (0 errors). Labelled `"Visible only to [landlord] for their properties"`, no public track record (metrics currently static placeholders). |

---

## 4. Admin Pages (A1–A8 + My Profile)

*(Note: initial sweep script matched `/login/admin` against `/\/admin/`, corrected in Phase 3/4 re-run; findings below combine live code & API inspection.)*

| ID | Page | Status | Findings |
|---|---|---|---|
| **A1** | Overview (`/admin/overview`) | **Partly** | 4 stat cards, Needs Attention, Sign-ups chart, service-down banner. Missing `"Disputes"` & `"Setting changes awaiting a second admin"` rows; reads mock stores for health/reviews/verifications. |
| **A2** | Users (`/admin/users`) | **Partly** | Filters, `"Needs ID review (n)"` chip, masked NIN last-4, ID document drawer, Suspend/Reactivate/Delete. Reads `pendingVerDocs` & writes audit from mock stores; missing `Joined` column & full drawer tabs. |
| **A3** | Listings (`/admin/listings`) | **Partly** | `All listings` & `Flagged` tabs + fraud chips. Embedded `AdminRequests` renders `<Card>` items instead of table, hides `Pause auto-approval` & `Spot-check` when embedded. |
| **A4** | Reviews (`/admin/reviews`) | **Partly** | UI matches spec (Keep/Hide/Request evidence/Warn/Escalate, never edits text), but backed by mock `adminStore`; backend `PATCH /api/admin/reviews/:id` only supports `keep`/`hide`. |
| **A5** | Support (`/admin/support`) | **Partly** | Two-pane UI, Saved Replies, Internal Notes. Assign/Resolve/Internal Notes only mutate local React state; backend uses legacy `support_messages` instead of `support_tickets`. |
| **A6** | Payments (`/admin/payments`) | **Partly** | Platform income ledger & `fee below processing cost` chip work on live API. Missing `Transactions / Payouts / Disputes and refunds` tabs and FilterBar; `POST /api/admin/transactions/:id/refund` lacks 2nd-admin maker-checker while `POST /api/refunds/:id/approve` omits `reverseFeeForRefund()`. |
| **A7** | Audit Log (`/admin/audit-log`) | **Partly** | Append-only DB table exists; frontend reads mock `adminStore`; missing Senior-admin restriction and `Outcome` column. |
| **A8** | Settings (`/admin/settings`) | **Partly** | 7 tabs + Fees tab with 2nd-admin approval & version history. `Admin roles` Invite Admin is mock-only (no `/invite/admin/:token`); `Listing rules` missing min photos & below-area-average %; `Templates` missing per-event templates. |
| **A-Prof** | Admin My Profile (`/admin/profile`) | **Partly** | Has locked 2FA & active sessions UI, backed by mock store instead of live API. |

---

## 5. End-to-End Flows (F1–F10)

| Flow | Status | Gaps |
|---|---|---|
| **F1** Sign-up & first sign-in | **Partly** | NIN lookup + L0 fee gate work; `Login` does not separate `/login` vs `/login/admin`; `SignUp` doesn't pre-fill/lock invited email & phone; `"This is not me"` opens name-correction queue instead of NIMC guidance; `register` ignores `inviteToken`; `POST /api/properties` missing `requireVerified` for alt-ID pending users. |
| **F2** Add property -> Live / Flagged -> Search | **Partly** | `POST /api/properties` uses legacy 3-rule `PropertyVerificationService` instead of `screenPropertyListing`; unit `payment_plan` dropped on insert; saved-search alerts not triggered on publish and miss `'active_vacant'`. |
| **F3** Tenant finds a home | **Partly** | Listing search works; `Request Viewing` modal doesn't call backend; `Message Landlord` doesn't start thread; saved searches use mock store. |
| **F4** Application -> Lease -> Payment -> Move-in -> Active | **Broken** | `GET /api/viewings` 404; `PATCH /api/leases/:id/sign` fails `400 Already signed`; missing `request-info`, `respond-info`, `recommend`, `accept-offer`, `decline-offer`, `request-change`, `revise`, `move-in-checklist`, `activate` (close competing applicants) endpoints. |
| **F5** Rent cycle & 3% fee | **Partly** | 3% BigInt kobo fee engine, Paystack split, webhook idempotency & ledger work. Missing: test-only clock hook, `generateInvoicesForLease` wiring, rent due/overdue reminders + late fees in worker, 2nd-admin refund + fee reversal unified in one endpoint, tenant fee-field stripping. |
| **F6** Maintenance | **Partly** | Cost-limit approval & confirm/reopen exist. Critical IDOR on comments; status mapping collapses `acknowledged`/`assigned`/`closed`; `actual_cost_kobo` not persisted. |
| **F7** Chat & support | **Partly** | Manager-tenant privacy enforced; `add-landlord` missing `requireRole("tenant")` and thread read support; support tickets not persisted with priority/assignee/internal notes. |
| **F8** Manager invite, scope, permissions, approvals | **Broken** | `apiClient` omits `X-Acting-For`; `register` doesn't consume `inviteToken`; `invites/:token/respond` doesn't require auth or check email; `allowedPropertyIds` never enforced on backend; `ManagersPage` uses mock store. |
| **F9** Move-out, deposit & reviews | **Broken** | `leases/:id/end` doesn't block unpaid invoices or enforce review step; `GET /api/ratings/user/:userId` is unauthenticated (leaks tenant reviews); `ratings/:id/flag` has IDOR. |
| **F10** Admin operations | **Partly** | Risky settings 2nd-admin approval works; refund 2nd-admin approval split from fee reversal; admin invite missing; frontend Reviews/Audit/Users-verifications call mock stores. |

---

## 6. Section 3 (Attention Indicators), Section 9 (Shared/Public), Section 11 (Permissions)

| Section | Item | Status | Findings |
|---|---|---|---|
| **§3** | Sidebar count pill & pulse | **Partly** | Bell & sidebar counts render, but `DashboardLayout.jsx:248` overwrites browser tab title `(n) Lodale`. |
| **§3** | Action vs Update & seen vs resolved | **Broken** | Backend `notifications` lacks `kind` (`action`/`update`), `seen_at`, `resolved_at`, `entity_type`, `entity_id`, and `/api/notifications/indicators` / `/seen` endpoints. |
| **§3** | Cross-user resolution clearing | **Broken** | Completing an action (e.g. landlord decides recommendation, tenant pays invoice) does not clear the notification for co-scoped users. |
| **§9** | Explore, Notifications, AccessDenied, 404, Reset | **Works** | Render cleanly with 0 errors (`S1_explore.png`, `S7_reset.png`). |
| **§9** | Login (`/login`) & Admin Login (`/login/admin`) | **Broken** | No portal role separation on backend or frontend; no 2FA on `/login/admin`. |
| **§9** | Admin Invite (`/invite/admin/:token`) | **Broken** | Route, UI page, and backend endpoints do not exist. |
| **§9** | Payment Callback (`/payments/callback`) | **Broken** | `S8_payments_callback.png` renders `"Page not found"` (404). |
| **§9** | Sign-up, Invite, Guarantor, Verify, Forgot/Reset | **Partly** | Invite/Guarantor/Verify/ForgotPassword call mock stores; SignUp doesn't lock invited email/phone; Verify leaks tenant name on leases. |
| **§11** | Landlord fee gate & offline payment block | **Works** | `403 FEE_ACK_REQUIRED` and `410 OFFLINE_PAYMENTS_DISABLED` enforced server-side. |
| **§11** | Manager `allowedPropertyIds` isolation | **Broken** | Extracted in `resolveScope` but never applied in SQL queries. |
| **§11** | Maintenance comments & Rating flag IDOR | **Broken** | Any authenticated user can read/post comments on any ticket and flag any review; `GET /api/ratings/user/:userId` is public. |
| **§11** | Manager-tenant chat privacy | **Partly** | Blocked for landlords; `add-landlord` needs `requireRole("tenant")` and read-access wiring. |
| **§11** | Admin-only & 2nd-admin enforcement | **Partly** | Settings 2nd-admin works; refund 2nd-admin bypassed on `/api/admin/transactions/:id/refund`; `/api/admin/audit-log` lacks senior-admin check. |

---

## 7. Section 12 — Forbidden Items Audit ("Not in the product")

| Forbidden Item | Status | Evidence (Code & UI) |
|---|---|---|
| 1. Demo data, demo accounts, mock mode, "Demo tools" | **Broken** | Present in `lodale-web/src/lib/mode.js`, `demoStore/`, `mockApi/`, `services/mock/*`, `LiveServerGate.jsx:36-80` (`"MOCK data"`), `DashboardLayout.jsx:478,811-894` (`"Demo data"`, `"Demo Tools"`), `Login.jsx:228,325` (`"Demo accounts"`, `"Demo Admin Sign In"`). *(Not rendered when `VITE_DATA_MODE=live`, verified `hasMockBadge: false` on all live screenshots, but mock fallback code & mock service imports still execute on Admin/Manager/Tenant sub-features!)* |
| 2. Cash/offline payment recording, autopay, partial online payments | **Partly** | "Record payment" removed (`hasRecordPayment: false` on all live screenshots) and backend returns `410`. Leftovers: `Part-paid`/`PART PAID` UI (`ReceiptsPage.jsx:46`, `TenantReceipts.jsx:412`, `ReceiptDetailDrawer.jsx:60`), `tours.js:39` (`"record manual payments"`), `managersMock.js:10` (`"and record payments"`), `seed.js:2419` (`autopayByUser`). |
| 3. Paid history checks | **Works** | None found; trust summary explicitly labelled `(Free)`. |
| 4. Admin review of NIN lookups, name-correction queues, Verifications page | **Broken** | `App.jsx:278` (`/admin/verifications`), orphaned `AdminVerifications.jsx` (`Lookup Failed`, `Name Corrections`, `Allow +1 Lookup`), and `"Request name correction"` queue modals in `SignUp.jsx:429`, `Settings.jsx:747`, `TenantSettings.jsx:364`. |
| 5. Boards, grids, or cards on Applications and Maintenance | **Broken** | Landlord side uses tables (clean), but `TenantApplications.jsx:290-426` uses `<Card>` cards and `TenantMaintenance.jsx:155-179` uses a 2-column `<Card>` grid. |
| 6. Min/max price or bedroom filters on Search | **Partly** | UI inputs absent on Search, but `TenantSearch.jsx:134-136,232-234,498` still carries leftover `minPrice`/`maxPrice`/`bedsFilter` state & `"price range"` copy. |
| 7. Hidden address or price on listings | **Works** | Full address/location and price always displayed. |
| 8. Landlord access to manager-and-tenant chats | **Works** | Enforced on backend (`chat.js:36-79`) and frontend. |
| 9. Public manager track record | **Works** | Explicitly private (`"Visible only to [landlord] for their properties"`). |
| 10. Rent-financing partners | **Works** | None found anywhere in codebase. |
| 11. Take a Tour for admins | **Works** | Hidden for admin (`hasTakeATour: false` on admin pages, guarded in `DashboardLayout.jsx:567,793`). |
