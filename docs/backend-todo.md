# Backend TODOs & Missing Endpoints (`docs/backend-todo.md`)

> Discovered during the `lodale-web/` frontend inspection and Phase 5 landlord shell migration.

## 1. Missing Endpoints Required by Spec v3 & Existing UI

1. **Admin Review Moderation (`AdminDashboard.jsx` `reviews` tab):**
   - Currently initializes `reviews` to `INITIAL_REVIEWS = []` with no backend endpoint.
   - Needs `GET /api/admin/reviews` (flagged reviews queue) and `POST /api/admin/reviews/:id/moderate` (keep/hide/warn).
2. **Real NIN Verification & OTP (`useSignUpForm.js`):**
   - Currently simulated using a hardcoded `MOCK_NIN_NAMES` array (`nin.slice(-2) % 6`).
   - Needs `POST /api/auth/nin-lookup` (NIMC integration + 3/day rate limit) and phone OTP endpoints.
3. **Google OAuth (`useSignUpForm.js`):**
   - Currently simulated (`google.user@example.com`). Needs real OAuth callback/token verification if kept.
4. **Forgot / Reset Password (`Login.jsx`):**
   - Currently shows a static inline confirmation message with no API call. Needs `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`.
5. **Manager Role & Delegation (`D1–D10`, `A9`):**
   - `backend/` currently has no `manager` role, `manager_access` table, property scoping, permission toggles, or `X-Acting-For` context.
6. **Spec v3 Coming-Soon Pages:**
   - **Landlord Finance Performance Overview & Receipts** (`A6`, `A7`): portfolio collection rate, ageing buckets, sequential QR receipts, void invoice.
   - **Documents** (`A8`, `B4`): unified Leases / Inspection Reports / Other Documents endpoints.
   - **Admin Verifications, Payments & Revenue, Audit Log, Platform Settings** (`C9–C12`).
7. **Property Status Change Reason Persistence (`PATCH /api/properties/:id/status`):**
   - `QuickEditPropertyModal.jsx` sends `{ status, reason }` to `PATCH /api/properties/:id/status`; ensure `reason` is persisted/forwarded to admin review notes.


8. **Needs Attention Snooze (`LandlordHome.jsx`):**
   - Currently stored in `localStorage` (`lodale_needs_attention_snooze`). Needs `POST /api/notifications/snooze` (`{ key, until }`) and `GET /api/notifications/snooze` (`{ snoozed: Record<string, number> }`).

9. **Tenant Payment Confirmation (`Tenants.jsx` — `src/services/mock/tenantConfirmationMock.js`):**
   - `POST /api/rent/payments/:paymentId/request-confirmation`
   - Request: `{ leaseId, invoiceId, amount, method, reference, note }`
   - Response: `{ ok: true, confirmationStatus: "pending_tenant_confirmation", reference, requestedAt }`

10. **Guarantor Confirmation Request (`LandlordApplications.jsx` — `src/services/mock/guarantorMock.js`):**
   - `POST /api/applications/:id/guarantor-confirmation`
   - Request: `{ applicationId, guarantorName, guarantorEmail, guarantorPhone }`
   - Response: `{ ok: true, applicationId, status: "sent", sentAt }`

11. **Recurring Services (`LandlordMaintenance.jsx` — `src/services/mock/recurringServicesMock.js`):**
   - `GET /api/maintenance/recurring` & `PATCH /api/maintenance/recurring/:id`
   - Request: `{ paused: boolean }`
   - Response: `{ ok: true, id, paused, updatedAt }`

12. **Finance Performance & Overdue Reminders (`PerformanceOverview.jsx` — `src/services/mock/financePerformanceMock.js`):**
   - `GET /api/finance/performance` (portfolio collection rate, vacancy loss, ageing buckets)
   - `POST /api/rent/invoices/:id/remind`
   - Request: `{ tenantId, invoiceId, bucket }`
   - Response: `{ ok: true, sentAt }`

13. **Public Receipt Verification & Void (`ReceiptsPage.jsx`, `VerifyReceiptPage.jsx` — `src/services/mock/receiptVerificationMock.js`):**
   - `GET /api/receipts/verify/:code` -> `{ found: boolean, receipt?: { code, receiptNumber, amount, date, propertyName } }`
   - `POST /api/rent/invoices/:id/void` -> `{ ok: true, status: "void", reason }`

14. **Property Documents & Lease Addendums (`DocumentsPage.jsx` — `src/services/mock/documentsMock.js`):**
   - `GET /api/documents`, `POST /api/documents`, `PATCH /api/documents/:id` (`{ name, sharedWithTenant, deleted }`)
   - `POST /api/leases/:id/addendum` -> `{ ok: true, addendum }`

15. **Property Managers (`ManagersPage.jsx`, `ManagerDetailPage.jsx` — `src/services/mock/managersMock.js`):**
   - `POST /api/managers/invite` (`{ name, email, phone, propertyIds, permissions, exclusive }`)
   - `POST /api/managers/accept` (`{ inviteToken }`)
   - `PATCH /api/managers/:id/permissions` (`{ permissions, exclusive }`)
   - `GET /api/managers/:id/activity` (landlord-scoped action log, never message content) & `GET /api/managers/:id/performance`
   - `PATCH /api/managers/:id/status` (`{ status: "active" | "suspended" }`) & `DELETE /api/managers/:id`

16. **Chat Attachments, Mute & Report (`Landllordchat.jsx` — `src/services/mock/chatAttachmentMock.js`):**
   - `POST /api/chat/attachments` (multipart image/PDF upload -> `{ id, name, url, type }`)
   - `POST /api/chat/:partnerId/mute` & `POST /api/chat/:partnerId/report` (`{ reason }`)

17. **Landlord Settings Extras (`Settings.jsx` — `src/services/mock/settingsMock.js`):**
   - `POST /api/auth/2fa/toggle` (`{ enabled: boolean }`)
   - `POST /api/profile/name-correction` (`{ currentName, requestedName, reason }`)
   - `PUT /api/settings/notifications`, `PUT /api/settings/rent-rules`, `PUT /api/settings/invoice-branding`

18. **Landlord Profile Review Reply & Flag (`ProfilePage.jsx` — `src/services/mock/profileReviewMock.js`):**
   - `POST /api/ratings/:id/reply` (`{ replyText }`)
   - `POST /api/ratings/:id/flag` (`{ reason }`)

19. **Tenant Autopay & Move-Out Request (`TenantHome.jsx` — `src/services/mock/tenantHomeMock.js`):**
   - `POST /api/rent/autopay` (`{ enabled: boolean }`)
   - `POST /api/leases/:id/move-out` (`{ moveOutDate, reason }`)

20. **Tenant Saved Searches & Notes (`TenantSearch.jsx` — `src/services/mock/savedSearchesMock.js`):**
   - `GET /api/searches`, `POST /api/searches`, `PATCH /api/searches/:id`, `DELETE /api/searches/:id` (limit 10, 60-day auto-pause, channels + frequency)
   - `PATCH /api/properties/:id/save-meta` (`{ note, priceAlert }`)

21. **Tenant Application Drafts & 72h Offer Countdown (`TenantApplications.jsx` — `src/services/mock/applicationOfferMock.js`):**
   - `GET /api/applications/drafts`, `POST /api/applications/drafts`, `DELETE /api/applications/drafts/:id`
   - `approved_at` / `offer_expires_at` timestamp on approved applications for 72-hour countdown

22. **Tenant Reusable Document Uploads (`TenantDocuments.jsx` — `src/services/mock/tenantDocumentsMock.js`):**
   - `GET /api/tenant/documents`, `POST /api/tenant/documents`, `PATCH /api/tenant/documents/:id` (`{ reuseInApplications }`)

23. **Tenant Maintenance Comments (`TenantMaintenance.jsx` — `src/services/mock/tenantMaintenanceMock.js`):**
   - `GET /api/maintenance/:id/comments`, `POST /api/maintenance/:id/comments` (`{ text }`)

24. **Tenant Chat Manager Escalation (`TenantChat.jsx`):**
   - `POST /api/chat/:partnerId/add-landlord` (tenant-initiated addition of landlord to a manager thread)

25. **Tenant Invoice Dispute & Dedicated Virtual Account (`TenantReceipts.jsx`):**
   - `POST /api/rent/invoices/:id/dispute` (`{ reason }`)
   - `GET /api/rent/virtual-account` (dedicated bank transfer account per tenancy)

26. **Tenant Rental Passport Extras (`TenantProfile.jsx` — `src/services/mock/tenantProfileMock.js`):**
   - `PUT /api/tenant/passport-details` (`{ occupation, employer, monthlyIncome, guarantorName, guarantorPhone, guarantorEmail }`)

27. **NIN Identity Lookup (`identityService.js` — `src/services/mock/identityMock.js`):**
   - `POST /identity/nin-lookup` (`{ nin }` -> `{ fullName }` only; enforce 3/day rate limit)

28. **Name Correction & Foreign-Resident ID Manual Review (`SignUp.jsx` — `src/services/mock/verificationStore.js`):**
   - `GET /api/admin/verifications`, `POST /api/verifications/request` (`{ type: "name_correction" | "alternative_id", ... }`), `PATCH /api/admin/verifications/:id`
   - `POST /api/auth/send-otp` & `POST /api/auth/verify-otp` (`{ phone, code }`)

29. **Invite Token Lookup & Response (`InvitePage.jsx` — `src/services/mock/inviteMock.js`):**
   - `GET /api/invites/:token` -> `{ valid, role, landlordName, properties }`
   - `POST /api/invites/:token/respond` (`{ decision: "accepted" | "declined" }`)

30. **Password Recovery (`ForgotPassword.jsx`, `ResetPassword.jsx` — `src/services/mock/authRecoveryMock.js`):**
   - `POST /api/auth/forgot-password` (`{ email }`)
   - `POST /api/auth/reset-password` (`{ token, newPassword }`)

31. **Admin Store: Audit Log, Health, Payments, Platform Settings (`adminStore.js`):**
   - `GET /api/admin/audit-log`, `POST /api/admin/audit-log` (append-only)
   - `GET /api/admin/health`, `GET /api/admin/transactions`, `POST /api/admin/transactions/:id/refund` (dual admin approval)
   - `GET /api/admin/settings`, `PUT /api/admin/settings/:section`, `POST /api/admin/settings/:section/rollback`

32. **Manager Acting-For Scoping, Permissions & Approvals (`ActingForContext.jsx`, `usePermissions.js`, `managersMock.js`):**
   - Support `X-Acting-For: <landlordId>` request header on all manager API calls and scope returned properties/leases/invoices/maintenance
   - `GET /api/manager/landlords`, `GET /api/manager/approvals`, `POST /api/manager/approvals` (`{ permKey, target, note }`)
   - `POST /api/landlord/manager-approvals/:id/respond` (`{ decision: "approved_once" | "granted" | "declined" }`)
   - `PATCH /api/managers/:id/cost-limit` (`{ costLimitNgn }`)
