# Lodale API Contract & Endpoint Inventory

> **Source of truth:** `lodale-web/src/services/*`, `lodale-web/src/lib/mockApi/*`, `lodale-web/src/services/mock/*`, compared against `backend/src/routes/*` & `backend/src/controllers/*`.
> **Base URL (backend):** `/api` (e.g. `https://api.lodale.ng/api`)
> **Auth Header:** `Authorization: Bearer <jwt>`
> **Manager Scoping Header:** `X-Acting-For: <landlordId>` (required for managers acting on a specific landlord's portfolio)

---

## Summary Totals

| Status vs `backend/src/routes` | Count |
|---|---:|
| **Exists (shape matches)** | 28 |
| **Exists (shape differs)** | 22 |
| **Missing** (frontend/mock-only or Paystack integration) | 57 |
| **Total Contract Endpoints** | **107** |

> **Pagination & Sorting Conventions (Target):** List endpoints support `?page=1&limit=20&sort=created_at:desc` (unless noted). Current `backend/src` only implements `page`/`limit` on `GET /api/properties/`; other list endpoints currently return full arrays or unpaginated objects and should adopt `{ data, pagination: { page, limit, total } }` or preserve existing top-level keys with `pagination` metadata.

---

## 1. Auth & Sessions

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /auth/login` | Public | **Exists (shape differs)** | Backend returns `402` for `pending_restoration_fee`; frontend `mockApi` returns `403` for suspended and checks `requiresRestorationFee`. Both return `{ user, token, isInvited }`. |
| `POST /auth/register` | Public | **Exists (shape differs)** | Backend `registerSchema` expects `firstName, lastName, email, password, role?, phone?`; frontend `SignUp.jsx` also sends `primary_role, nin, propertyCount, id_verification_status` (stripped by Zod). |
| `GET /auth/me` | Authenticated | **Exists (shape matches)** | Returns `{ user }` without `password_hash`. |
| `POST /auth/forgot-password` | Public | **Missing** | Currently `authRecoveryMock.requestPasswordReset(email)` + `authHandlers.js` stub. Req: `{ email }`. Res: `{ ok: true, message }`. |
| `POST /auth/reset-password` | Public | **Missing** | Currently `authRecoveryMock.completePasswordReset({ token, newPassword })` + `authHandlers.js` stub. |
| `POST /auth/send-otp` | Public | **Missing** | Needed for phone OTP verification in `SignUp.jsx`. Req: `{ phone }`. Res: `{ ok: true, message }`. |
| `POST /auth/verify-otp` | Public | **Missing** | Req: `{ phone, code }`. Res: `{ ok: true, verified: true }`. |
| `POST /auth/2fa/toggle` | Authenticated | **Missing** | Currently `settingsMock` in `Settings.jsx`. Req: `{ enabled: boolean }`. Res: `{ ok: true, twoFactorEnabled }`. |

**Example (`POST /auth/login` 200):**
```json
{
  "user": { "id": "usr-landlord-deji", "first_name": "Deji", "last_name": "Adeyemi", "email": "deji@lodale.ng", "primary_role": "landlord", "id_verification_status": "verified", "account_status": "active" },
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "isInvited": false
}
```
**Errors:** `400 { error }`, `401 { error: "Invalid email or password." }`, `402 { error, requiresRestorationFee: true, restorationFeeAmount }`, `403 { error, isDeactivated? }`, `429 { error }`.
**Pages:** `Login.jsx`, `SignUp.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx`, `Settings.jsx`.

---

## 2. Identity (NIN Lookup & Verification Requests)

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /identity/nin-lookup` | Public (Signup) | **Missing** | `identityService.lookupNin` calls `/identity/nin-lookup` when `VITE_IDENTITY_PROVIDER=real` (alias `/auth/nin-lookup` in mockApi). Req: `{ nin }` (11 digits). Res: `{ fullName }`. Must enforce 3 lookups/day/device (`429`) and never return raw NIN back. |
| `POST /verifications/request` | Public / Auth | **Missing** | Currently `verificationStore.submitVerificationRequest`. Supports `type: "alternative_id"` (document upload) and `type: "name_correction"`. |

**Errors:** `400 { error }`, `404 { error: "NIN not found" }`, `429 { error: "Too many attempts" }`, `503 { error: "Verification service unavailable" }`.
**Pages:** `SignUp.jsx`.

---

## 3. Users & Profiles

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /users/me` | Authenticated | **Exists (shape matches)** | Returns safe user row. |
| `PUT /users/me` | Authenticated | **Exists (shape matches)** | Req: `{ first_name?, last_name?, phone_number?, avatar_url? }`. |
| `GET /users/tenants` | Landlord, Manager, Admin | **Exists (shape differs)** | Backend allows `['landlord', 'admin']` (no `manager` / `X-Acting-For` scoping yet); frontend expects manager scoping. |
| `POST /users/me/deactivate` | Authenticated | **Exists (shape matches)** | Req: `{ reason? }`. Soft-deletes user. |
| `POST /users/me/pay-restoration-fee` | Authenticated | **Exists (shape differs)** | Backend returns `400` stub ("gateway not integrated"); needs Paystack verification. |
| `PUT /users/me/change-password` | Authenticated | **Exists (shape matches)** | Req: `{ currentPassword, newPassword }`. |
| `POST /users/me/request-email-change` | Authenticated | **Exists (shape differs)** | Backend returns `demoCode` in response — must send via email only in production. |
| `POST /users/me/verify-email-change` | Authenticated | **Exists (shape differs)** | **Bug in backend:** `verifyEmailChangeSchema` only allows `{ code }` and strips `newEmail`, while controller reads `req.body.newEmail`. |
| `POST /users/invite-tenant` | Landlord, Manager, Admin | **Exists (shape differs)** | Backend returns `defaultPassword` in JSON and excludes `manager`; should issue invite token email instead. |
| `GET /profile` | Authenticated | **Exists (shape matches)** | Returns `{ profile }` (`landlord_profiles` or `tenant_profiles`, `null` for admin). |
| `PUT /profile` | Tenant, Landlord, Manager | **Exists (shape differs)** | Landlord `Settings.jsx` sends `bank_name, bank_account_number, bank_account_name, display_name`; `ManagerSettings` sends `first_name, last_name, phone`. Needs `manager` support. |
| `POST /profile/avatar` | Authenticated | **Exists (shape matches)** | Req: `{ image }` (base64, max 2MB). Res: `{ message, avatar_url }`. |
| `GET /profile/landlord/:userId` | Admin | **Exists (shape matches)** | Res: `{ profile }`. |
| `GET /profile/tenant/:userId` | Admin | **Exists (shape matches)** | Res: `{ profile }`. |
| `POST /profile/name-correction` | Authenticated | **Missing** | Currently `settingsMock.requestNameCorrection`. Req: `{ currentName, requestedName, reason }`. |
| `PUT /tenant/passport-details` | Tenant | **Missing** | Currently `tenantProfileMock`. Req: `{ occupation, employer, monthlyIncome, guarantorName, guarantorPhone, guarantorEmail }`. |
| `PUT /settings/:section` | Landlord, Tenant | **Missing** | Currently `settingsMock` (`notifications`, `rent-rules`, `invoice-branding`). |

**Pages:** `DashboardLayout.jsx`, `LandlordHome.jsx`, `Tenants.jsx`, `ProfilePage.jsx`, `Settings.jsx`, `ManagerHome.jsx`, `ManagerProfile.jsx`, `ManagerSettings.jsx`, `TenantHome.jsx`, `TenantProfile.jsx`, `TenantSettings.jsx`, `Login.jsx`.

---

## 4. Invitations

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /invites/:token` | Public | **Missing** | Currently `inviteMock.lookupInviteToken`. Res: `{ valid, token, role, landlordName, properties }`. |
| `POST /invites/:token/respond` | Public / Auth | **Missing** | Currently `inviteMock.respondToInvite`. Req: `{ decision: "accepted" | "declined" }`. |

**Pages:** `InvitePage.jsx`.

---

## 5. Properties, Units & Listings (including Favourites & Saved Searches)

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /properties` | Public / All | **Exists (shape differs)** | Query: `status, type, minPrice, maxPrice, bedrooms, search, page, limit, city, propertyType`. Backend strips `units`/`blocks` on list; frontend `TenantSearch` & `AdminListings` read `units` and `rent_amount`. |
| `GET /properties/landlord/:landlordId` | Landlord, Manager | **Exists (shape differs)** | Backend forbids `manager` role; needs `X-Acting-For` + assigned `propertyIds` filter. |
| `GET /properties/:id` | Public / All | **Exists (shape matches)** | Supports UUID/TEXT id or `slug`. Includes `blocks`, `units`, `amenities`. |
| `POST /properties` | Landlord, Manager (if permitted) | **Exists (shape differs)** | Frontend sends `lga`, `area`, `ownershipDoc`, `units[].annual_rent`, `units[].payment_plan`; backend `createPropertySchema` uses `rent_amount`, `rent_period`, `ownership_doc_url`. |
| `PUT /properties/:id` | Landlord, Manager (if permitted) | **Exists (shape differs)** | `QuickEditPropertyModal` sends `clear_cover_image`, `clear_images`, `minimumIncome` aliases; Zod strips aliases unless normalized. |
| `PATCH /properties/:id/status` | Landlord, Admin | **Exists (shape differs)** | Frontend sends `{ status: "change_request", reason }`; backend only permits `'inactive' | 'occupied' | 'active_occupied'` and does not persist `reason`. |
| `POST /properties/:id/request-deletion` | Landlord | **Exists (shape matches)** | Req: `{ reason }`. |
| `POST /properties/:id/request-suspension` | Landlord | **Exists (shape matches)** | Req: `{ reason }`. |
| `DELETE /properties/:id` | Landlord | **Exists (shape differs)** | Backend hard-deletes; frontend expects soft-delete into Recycle Bin (30-day retention). |
| `GET /properties/saved` | Tenant | **Exists (shape matches)** | Returns array of saved properties. |
| `POST /properties/:id/save` | Tenant | **Exists (shape matches)** | Saves property for user. |
| `DELETE /properties/:id/save` | Tenant | **Exists (shape matches)** | Unsaves property. |
| `PATCH /properties/:id/save-meta` | Tenant | **Missing** | Currently `savedSearchesMock.setSavedPropertyMeta`. Req: `{ note?, priceAlert? }`. |
| `GET /searches` | Tenant | **Missing** | List saved searches (limit 10). |
| `POST /searches` | Tenant | **Missing** | Create saved search (`filters, alertsEnabled, channels, frequency`). |
| `PATCH /searches/:id` | Tenant | **Missing** | Update alert settings / pause after 60 days. |
| `DELETE /searches/:id` | Tenant | **Missing** | Delete saved search. |

**Pages:** `GuestDashboard.jsx`, `TenantSearch.jsx`, `PropertyView.jsx`, `LandlordProperties.jsx`, `PropertyDetailPage.jsx`, `PropertyForm`, `QuickEditPropertyModal.jsx`, `AdminListings.jsx`.

---

## 6. Applications & Drafts

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /applications` | Tenant | **Exists (shape matches)** | Req: `{ propertyId, unitName?, notes?, occupants?, rentalHistory?, guarantorName?, ... }`. |
| `GET /applications/me` | Tenant | **Exists (shape differs)** | Frontend expects `approved_at` and `offer_expires_at` (72h countdown) on approved applications. |
| `GET /applications/landlord` | Landlord, Manager | **Exists (shape differs)** | Needs `manager` + `X-Acting-For` scoping. |
| `PATCH /applications/:id/status` | Landlord, Manager (if permitted) | **Exists (shape differs)** | Mock auto-creates a `draft` lease and sets `offer_expires_at = +72h` on `approved`; backend does not yet set `offer_expires_at` or support `shortlisted` / `under_review` / `manager` permissions. |
| `DELETE /applications/:id` | Tenant | **Exists (shape matches)** | Withdraw application. |
| `DELETE /applications/landlord/:id` | Landlord | **Exists (shape matches)** | Delete application. |
| `GET /applications/drafts` | Tenant | **Missing** | Currently `applicationOfferMock.listApplicationDrafts`. |
| `POST /applications/drafts` | Tenant | **Missing** | Save in-progress application draft. |
| `DELETE /applications/drafts/:id` | Tenant | **Missing** | Delete draft. |
| `POST /applications/:id/guarantor-confirmation` | Landlord, Manager | **Missing** | Currently `guarantorMock`. Req: `{ applicationId, guarantorName, guarantorEmail, guarantorPhone }`. |

**Pages:** `Application.jsx`, `TenantApplications.jsx`, `LandlordApplications.jsx`.

---

## 7. Leases & Signatures

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /leases/generate` | Landlord, Manager (if permitted) | **Exists (shape differs)** | Needs `manager` permission check (`create_leases`), `unit_id` / `unit_name`, and `payment_plan` (`annual | bi-annual | quarterly | monthly`). |
| `GET /leases/me` | Tenant, Landlord, Manager | **Exists (shape differs)** | Needs `manager` + `X-Acting-For` scoping and `tenant_signed` / `landlord_signed` booleans. |
| `GET /leases/:id` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns `{ lease }`. |
| `PATCH /leases/:id/sign` | Tenant, Landlord, Manager (if permitted) | **Exists (shape differs)** | Needs `manager` permission (`sign_leases_as_landlord`). |
| `PATCH /leases/:id` | Landlord, Manager | **Exists (shape matches)** | Updates lease status (e.g. `"ended"`). |
| `POST /leases/:id/addendum` | Landlord, Manager | **Missing** | Currently `documentsMock`. Appends addendum to lease. |
| `POST /leases/:id/move-out` | Tenant | **Missing** | Req: `{ moveOutDate, reason }`. |

**Pages:** `LeaseBuilderModal.jsx`, `TenantLeaseModal.jsx`, `Tenants.jsx`, `DocumentsPage.jsx`, `TenantHome.jsx`, `TenantDocuments.jsx`, `TenantApplications.jsx`.

---

## 8. Invoices & Receipts

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /rent/invoices` | Tenant, Landlord, Manager | **Exists (shape differs)** | Backend returns snake+camel fields; frontend expects `paid_amount`, `balance`, `invoice_type`, `receiptNumber`, `verificationCode`, and `manager` scoping. |
| `GET /rent/invoice/application/:applicationId` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns single formatted invoice. |
| `POST /rent/invoice` | Landlord, Manager (if permitted) | **Exists (shape differs)** | Frontend sends `invoice_type`, `deliveryChannel`, `items`; needs `manager` permission (`create_invoices`). |
| `POST /rent/invoices/:id/void` | Landlord | **Missing** | Currently `ReceiptsPage` local/mock. Req: `{ reason }`. Sets status `void` (managers never permitted). |
| `POST /rent/invoices/:id/dispute` | Tenant | **Missing** | Req: `{ reason }`. Flags invoice dispute for landlord/admin. |
| `POST /rent/invoices/:id/remind` | Landlord, Manager | **Missing** | Currently `financePerformanceMock.sendOverdueReminder`. Req: `{ tenantId, invoiceId, bucket }`. |
| `GET /finance/performance` | Landlord, Manager (if permitted) | **Missing** | Server-computed collection rate, vacancy loss, ageing buckets (permission `view_finance`). |

**Pages:** `ReceiptsPage.jsx`, `TenantReceipts.jsx`, `TenantHome.jsx`, `PerformanceOverview.jsx`, `InvoiceBuilderModal.jsx`, `Tenants.jsx`.

---

## 9. Payments (including Paystack)

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /rent/pay/:invoiceId` | Tenant, Landlord, Manager | **Disabled (`410 Gone`)** | All rent and tenancy fees must be paid through Lodale checkout (`POST /payments/initialize`). Offline/direct payment recording returns `410 { code: "OFFLINE_PAYMENTS_DISABLED" }`. |
| `POST /rent/invoices/:id/offline-payment` | Landlord, Manager | **Disabled (`410 Gone`)** | Offline/cash payment recording is disabled (`410 { code: "OFFLINE_PAYMENTS_DISABLED" }`). |
| `POST /rent/receipts/:id/confirm` | Tenant | **Disabled (`410 Gone`)** | Offline payment confirmation is disabled (`410 { code: "OFFLINE_PAYMENTS_DISABLED" }`). |
| `GET /fees/disclosure` | Authenticated | **Exists (shape matches)** | Returns active fee disclosure (`version, feeBps, feePercentLabel, text, textHash, acceptedForSession`). |
| `POST /fees/disclosure/accept` | Landlord | **Exists (shape matches)** | Req: `{ version, accepted: true }`. Records session acceptance in `landlord_fee_acknowledgements` and clears `FEE_ACK_REQUIRED`. |
| `GET /fees/acknowledgements` | Landlord | **Exists (shape matches)** | Returns the landlord's historical fee disclosure acceptances for Settings > Fees and payouts. |
| `GET /admin/revenue` | Admin | **Exists (shape matches)** | Returns platform fee ledger revenue (`totalNetFeeKobo`, `thisMonthNetFeeKobo`, `byLandlord`). |
| `POST /admin/transactions/export-csv` | Admin | **Exists (shape matches)** | Audited CSV export of transactions including `amount`, `fee`, `net`, and `fee_below_processing_cost`. |
| `POST /payments/initialize` | Tenant | **Exists (shape matches)** | Paystack transaction initialization with 3% (`300` bps) platform fee split (`subaccount`, `transaction_charge`, `bearer`). |
| `GET /payments/:reference/status` | Tenant, Landlord, Manager, Admin | **Missing** | Calls Paystack `GET /transaction/verify/:reference`, returns `{ status: "success"|"pending"|"failed", receiptId?, message? }`. |
| `POST /webhooks/paystack` | Public (Paystack IP + HMAC) | **Missing** | Verifies `x-paystack-signature` (HMAC-SHA512), idempotently marks invoices paid, issues sequential receipt. |
| `GET /banks` | Landlord | **Missing** | Proxies Paystack `GET /bank?country=nigeria`. |
| `POST /payout-accounts/resolve` | Landlord | **Missing** | Proxies Paystack `GET /bank/resolve?account_number=&bank_code=`. |
| `POST /payout-accounts` | Landlord | **Missing** | Requires password re-entry; creates Paystack subaccount (`POST /subaccount`) and saves `subaccount_code`. |
| `GET /rent/virtual-account` | Tenant | **Missing** | Returns Dedicated Virtual Account (DVA) for tenancy if enabled on Paystack business account. |
| `POST /refunds` | Admin (dual approval) | **Missing** | Initiates Paystack `POST /refund` for a transaction reference. |

**Pages:** `TenantReceipts.jsx`, `TenantHome.jsx`, `PaymentCallback.jsx`, `ReceiptsPage.jsx`, `Settings.jsx`, `AdminPayments.jsx`.

---

## 10. Maintenance

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /maintenance` | Tenant, Landlord, Manager | **Exists (shape differs)** | Needs `unit_name`, `category`, `estimated_cost`, and `manager` scoping. |
| `POST /maintenance` | Tenant | **Exists (shape differs)** | `TenantMaintenance.jsx` sends `{ title, category, urgency, description, attachments }`; backend expects `propertyId` and `priority`. |
| `PATCH /maintenance/:id` | Landlord, Manager, Tenant | **Exists (shape differs)** | Backend restricts to `landlord`; frontend allows `manager` (within `costLimitNgn`) and `tenant` (confirm/reopen), plus `actual_cost`, `assignee`. |
| `GET /maintenance/:id/comments` | Tenant, Landlord, Manager | **Missing** | Currently `tenantMaintenanceMock`. |
| `POST /maintenance/:id/comments` | Tenant, Landlord, Manager | **Missing** | Req: `{ text }`. |
| `GET /maintenance/recurring` | Landlord, Manager | **Missing** | Currently `recurringServicesMock`. |
| `PATCH /maintenance/recurring/:id` | Landlord, Manager | **Missing** | Req: `{ paused: boolean }`. |

**Pages:** `TenantMaintenance.jsx`, `LandlordMaintenance.jsx`.

---

## 11. Chat, Attachments & Support

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /chat/conversations` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns `{ success: true, conversations }`. |
| `GET /chat/:partnerId` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns `{ success: true, messages }`. |
| `POST /chat` | Tenant, Landlord, Manager | **Exists (shape matches)** | Req: `{ receiverId, propertyId?, message }`. |
| `DELETE /chat/:partnerId` | Tenant, Landlord, Manager | **Exists (shape matches)** | Deletes conversation. |
| `POST /chat/attachments` | Tenant, Landlord, Manager | **Missing** | Currently `chatAttachmentMock`. Multipart image/PDF -> `{ id, name, url, type }`. |
| `POST /chat/:partnerId/mute` | Tenant, Landlord, Manager | **Missing** | Mutes thread notifications. |
| `POST /chat/:partnerId/report` | Tenant, Landlord, Manager | **Missing** | Req: `{ reason }`. Creates moderation flag. |
| `POST /chat/:partnerId/add-landlord` | Tenant | **Missing** | Escalates manager thread to include landlord. |
| `GET /support` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns user's support messages. |
| `POST /support` | Tenant, Landlord, Manager | **Exists (shape matches)** | Req: `{ message }`. |
| `GET /support/admin/threads` | Admin | **Exists (shape differs)** | Frontend expects `status`, `priority`, `assignee` fields on each thread. |
| `POST /support/admin/reply` | Admin | **Exists (shape matches)** | Req: `{ userId, message }`. |

**Pages:** `TenantChat.jsx`, `Landllordchat.jsx`, `AdminSupportChat.jsx`.

---

## 12. Notifications & Snooze

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /notifications` | Authenticated | **Exists (shape matches)** | Returns `{ success: true, notifications }`. |
| `PATCH /notifications/:id/read` | Authenticated | **Exists (shape matches)** | `:id` or `'all'`. |
| `DELETE /notifications/:id` | Authenticated | **Exists (shape matches)** | `:id` or `'all'`. |
| `POST /notifications` | Authenticated | **Exists (shape matches)** | Req: `{ userId, type, title, message }`. |
| `GET /notifications/snooze` | Landlord, Manager | **Missing** | Currently `localStorage` in `LandlordHome.jsx`. Res: `{ snoozed: Record<string, number> }`. |
| `POST /notifications/snooze` | Landlord, Manager | **Missing** | Req: `{ key, until }`. |

**Pages:** `DashboardLayout.jsx`, `LandlordHome.jsx`.

---

## 13. Ratings & Reviews

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /ratings/user/:userId` | Authenticated / Public | **Exists (shape differs)** | Backend supports UUID/`me`/email + `?type=`; should enforce double-blind visibility (hidden until both parties submit or 14 days pass). |
| `POST /ratings` | Tenant, Landlord | **Exists (shape differs)** | Should enforce completed-lease-only & one review per side per lease. |
| `POST /ratings/:id/reply` | Landlord, Tenant | **Missing** | Currently `profileReviewMock`. Req: `{ replyText }`. |
| `POST /ratings/:id/flag` | Landlord, Tenant | **Missing** | Currently `profileReviewMock`. Req: `{ reason }`. |

**Pages:** `ProfilePage.jsx`, `TenantProfile.jsx`, `LandlordApplications.jsx`, `Tenants.jsx`.

---

## 14. Reminders

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `POST /reminders/run` (server cron) | System | **Missing** | Currently `reminderService.js` runs in browser; must become server cron for rent due (7d, 1d, overdue) and lease expiry (60d, 30d). |

**Pages:** `reminderService.js` (should not run on client in live mode).

---

## 15. Inspections

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /inspections` | Tenant, Landlord, Manager | **Exists (shape matches)** | Returns inspections list. |
| `POST /inspections` | Landlord, Manager, Tenant | **Exists (shape matches)** | Req: `{ propertyId, tenantId?, applicationId?, date, time?, location?, notes?, status? }`. |
| `PATCH /inspections/:id` | Landlord, Manager, Tenant | **Exists (shape matches)** | Updates `status, date, time, location, notes`. |

**Pages:** `InspectionCalendarModal.jsx`, `LandlordApplications.jsx`.

---

## 16. Documents & Uploads

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /documents` | Landlord, Manager | **Missing** | Currently `documentsMock`. Lists property/lease documents. |
| `POST /documents` | Landlord, Manager | **Missing** | Upload document metadata + file. |
| `PATCH /documents/:id` | Landlord, Manager | **Missing** | Req: `{ name?, sharedWithTenant?, deleted? }`. |
| `GET /tenant/documents` | Tenant | **Missing** | Currently `tenantDocumentsMock`. |
| `POST /tenant/documents` | Tenant | **Missing** | Upload reusable verification/application document. |
| `PATCH /tenant/documents/:id` | Tenant | **Missing** | Req: `{ reuseInApplications: boolean }`. |

**Pages:** `DocumentsPage.jsx`, `TenantDocuments.jsx`.

---

## 17. Managers (Invites, Permissions, Approvals, Activity, Acting-For)

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /managers` | Landlord | **Missing** | Currently `managersMock.listManagers`. |
| `POST /managers/invite` | Landlord | **Missing** | Req: `{ name, email, phone, propertyIds, permissions, exclusive }`. |
| `GET /managers/:id` | Landlord | **Missing** | Manager detail + scoped properties. |
| `PATCH /managers/:id/permissions` | Landlord | **Missing** | Req: `{ permissions, exclusive }`. |
| `PATCH /managers/:id/cost-limit` | Landlord | **Missing** | Req: `{ costLimitNgn }`. |
| `PATCH /managers/:id/status` | Landlord | **Missing** | Req: `{ status: "active" | "suspended" }`. |
| `DELETE /managers/:id` | Landlord | **Missing** | Remove manager access. |
| `GET /managers/:id/activity` | Landlord | **Missing** | Scoped action log (never private chat content). |
| `GET /managers/:id/performance` | Landlord | **Missing** | Response time, tasks closed, occupancy metrics. |
| `GET /manager/landlords` | Manager | **Missing** | Returns landlords this manager acts for (`ActingForContext`). |
| `GET /manager/approvals` | Manager, Landlord | **Missing** | Pending permission/action approval requests. |
| `POST /manager/approvals` | Manager | **Missing** | Req: `{ permKey, target, note }`. |
| `POST /landlord/manager-approvals/:id/respond` | Landlord | **Missing** | Req: `{ decision: "approved_once" | "granted" | "declined" }`. |

**Pages:** `ManagersPage.jsx`, `ManagerDetailPage.jsx`, `ActingForContext.jsx`, `usePermissions.js`.

---

## 18. Admin

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /admin/properties/pending` | Admin | **Exists (shape matches)** | Also aliased at `GET /admin/properties`. |
| `GET /admin/properties/requests` | Admin | **Exists (shape matches)** | Deletion/suspension requests. |
| `POST /admin/properties/:id/review` | Admin | **Exists (shape matches)** | Req: `{ action: "approve"|"reject"|"request_info", reason?, notes? }`. |
| `POST /admin/properties/:id/approve-deletion` | Admin | **Exists (shape matches)** | Soft-deletes property. |
| `POST /admin/properties/:id/reject-deletion` | Admin | **Exists (shape matches)** | Clears deletion request. |
| `POST /admin/properties/:id/approve-suspension` | Admin | **Exists (shape matches)** | Suspends listing. |
| `POST /admin/properties/:id/reject-suspension` | Admin | **Exists (shape matches)** | Clears suspension request. |
| `GET /admin/users` | Admin | **Exists (shape differs)** | Backend returns `role: 'Landlord'` capitalized; frontend expects `primary_role` / lowercase + `nin` last-4 + `pendingIdDoc` join. |
| `PATCH /admin/users/:id/status` | Admin | **Exists (shape matches)** | Req: `{ status, reason? }`. |
| `DELETE /admin/users/:id` | Admin | **Exists (shape matches)** | Moves user to Recycle Bin (blocked if active tenancy). |
| `GET /admin/recycle-bin` | Admin | **Exists (shape matches)** | `{ deletedUsers, deletedProperties }`. |
| `POST /admin/recycle-bin/restore` | Admin | **Exists (shape matches)** | Req: `{ itemType, itemId, restorationFee?, isFeePaidManually? }`. |
| `GET /admin/verifications` | Admin | **Missing** | List `alternative_id` & `name_correction` verification requests. |
| `PATCH /admin/verifications/:id` | Admin | **Missing** | Req: `{ status: "approved"|"rejected", note? }`. |
| `GET /admin/reviews` | Admin | **Missing** | Flagged reviews moderation queue. |
| `POST /admin/reviews/:id/moderate` | Admin | **Missing** | Req: `{ decision: "kept"|"hidden"|"evidence_requested", reason? }`. |
| `GET /admin/transactions` | Admin | **Missing** | Platform-wide payment transactions & disputes. |
| `POST /admin/transactions/:id/refund` | Admin | **Missing** | Triggers Paystack refund + audit log (dual approval). |
| `GET /admin/audit-log` | Admin | **Missing** | Append-only audit log entries (filterable by action/date/search). |
| `POST /admin/audit-log` | Admin | **Missing** | Server writes audit logs automatically; endpoint for client-recorded views/exports if needed. |
| `GET /admin/health` | Admin | **Missing** | NIN provider, Paystack webhook, DB latency, queue depth. |
| `GET /admin/settings` | Admin | **Missing** | Returns all 6 platform setting sections + version history. |
| `PUT /admin/settings/:section` | Admin | **Missing** | Saves setting version (requires 2nd admin for risky sections). |
| `POST /admin/settings/:section/rollback` | Admin | **Missing** | Restores prior settings version. |

**Pages:** `AdminOverview.jsx`, `AdminUsers.jsx`, `AdminListings.jsx`, `AdminRequests.jsx`, `AdminReviews.jsx`, `AdminSupportChat.jsx`, `AdminPayments.jsx`, `AdminAuditLog.jsx`, `AdminSettings.jsx`, `AdminRecycleBin.jsx`.

---

## 19. Public

| Method & Path | Roles | Status vs Backend | Differences / Notes |
|---|---|---|---|
| `GET /receipts/verify/:code` | Public | **Missing** | Currently `receiptVerificationMock`. Res: `{ found: boolean, receipt?: { code, receiptNumber, amount, date, propertyName } }`. |
| `GET /health` | Public | **Exists (shape matches)** | Backend `/api/health`. |
| `GET /properties` & `GET /properties/:id` | Public | **Exists (shape differs)** | Used by `GuestDashboard.jsx` (`/explore`) and `PropertyView.jsx` (`/listings/:id`). |

**Pages:** `VerifyReceiptPage.jsx`, `GuestDashboard.jsx`, `PropertyView.jsx`.

