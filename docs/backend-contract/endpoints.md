# Lodale Backend API Endpoints Contract

**Source of truth:** `docs/Lodale_Backend_and_Database_Specification.md` (§3, §6) & `docs/backend-contract/openapi.yaml`
**Total canonical operations:** 268 across 232 paths

- **Base URL:** `/api`
- **Money:** Integer kobo (`BIGINT`, fields ending `Kobo`). Never floats.
- **Pagination:** `?limit=20&cursor=...` (max 100) -> `{ items, nextCursor, total? }`.
- **Error envelope:** `{ "error": { "code": "STRING", "message": "plain English", "details": {} } }`.
- **Headers:** `Authorization: Bearer <jwt>`, `X-Acting-For: <landlordId>`, `X-Request-Id`, `Idempotency-Key`.

## 6.1 System (Stage 1 · 5 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/health` | P | Health check (no secrets) |
| `GET` | `/api/events` | Auth | Server-Sent Events stream (with since polling fallback) |
| `POST` | `/api/files` | Auth | Upload file with purpose (multipart; magic-byte & size validated) |
| `GET` | `/api/files/{id}/signed-url` | Auth | Short-lived signed download URL for a private file |
| `GET` | `/api/dev/outbox` | A | Non-production outbox for email, SMS and WhatsApp |

## 6.2 Auth, Identity & Invitations (Stage 1 · 29 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `POST` | `/api/auth/identity/nin-lookup` | P | NIN lookup (3/day limit per device, IP, NIN hash); returns fullName & single-use identityToken |
| `POST` | `/api/auth/register` | P | Register verified tenant/landlord from identityToken (or invited manager) |
| `POST` | `/api/auth/otp/send` | Auth/P | Send phone verification OTP |
| `POST` | `/api/auth/otp/verify` | Auth/P | Verify phone OTP (max 5 attempts, 10m TTL) |
| `POST` | `/api/auth/email/verify` | P | Verify email address via single-use token |
| `POST` | `/api/auth/email/resend` | Auth | Resend email verification token |
| `POST` | `/api/auth/login` | P | Sign in for tenant, landlord, manager (rejects admins with generic error) |
| `POST` | `/api/auth/admin/login` | P | Sign in for admin accounts only (requires TOTP 2FA) |
| `POST` | `/api/auth/2fa/verify` | P | Complete admin or user TOTP two-factor challenge |
| `POST` | `/api/auth/refresh` | Auth | Rotate refresh token with family reuse detection |
| `POST` | `/api/auth/logout` | Auth | Revoke current refresh token family |
| `GET` | `/api/auth/me` | Auth | Current user, role, feeAckRequired, verification status, manager links, unread counts |
| `POST` | `/api/auth/password/forgot` | P | Request password reset link (identical response whether email exists) |
| `POST` | `/api/auth/password/reset` | P | Complete password reset with single-use 1h token |
| `POST` | `/api/auth/password/change` | Auth | Change password and revoke all other sessions |
| `POST` | `/api/auth/2fa/setup` | Auth | Generate TOTP secret & otpauth URI |
| `POST` | `/api/auth/2fa/enable` | Auth | Verify TOTP code and enable 2FA |
| `POST` | `/api/auth/2fa/disable` | Auth | Disable 2FA (forbidden for admins) |
| `GET` | `/api/auth/sessions` | Auth | List active sessions for current user |
| `DELETE` | `/api/auth/sessions/{id}` | Auth | Revoke a specific session family |
| `POST` | `/api/verifications/alternative-id` | T,L,M | Upload passport/residence permit; sets pending_document and opens admin case |
| `GET` | `/api/verifications/me` | Auth | Status of current user's alternative-ID verification case |
| `GET` | `/api/invites/{token}` | P | Inspect invitation token metadata |
| `POST` | `/api/invites/{token}/decline` | P | Decline invitation and notify inviter |
| `POST` | `/api/invites/{token}/accept` | M | Accept manager invitation for an existing manager account |
| `POST` | `/api/invites/admin/{token}/complete` | P | Complete admin invitation (no NIN) with password & TOTP 2FA setup |
| `GET` | `/api/fees/disclosure` | L | Current 3% fee disclosure text, version and example math |
| `POST` | `/api/fees/disclosure/accept` | L | Accept fee disclosure for current session id and fee version |
| `GET` | `/api/fees/acceptances` | L | List landlord's fee disclosure acceptance history |

## 6.3 Profile & Settings (Stage 1 · 17 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/profile` | Auth | Get own profile |
| `PATCH` | `/api/profile` | Auth | Update own editable profile fields (name is locked) |
| `POST` | `/api/profile/photo` | Auth | Upload profile photo (public avatar) |
| `GET` | `/api/profiles/{userId}/public` | Auth | Role-gated public profile, score and reviews |
| `PUT` | `/api/tenant/passport-details` | T | Update tenant occupation, employer, monthlyIncomeKobo and guarantor |
| `GET` | `/api/me/export` | Auth | Export own personal data (NDPA 2023) |
| `DELETE` | `/api/me` | Auth | Request account deletion / anonymization (blocked with active tenancy or lease) |
| `GET` | `/api/notifications/preferences` | Auth | Get notification matrix, quiet hours, chat digest, sound |
| `PUT` | `/api/notifications/preferences` | Auth | Update notification preferences |
| `GET` | `/api/landlord/rent-rules` | L | Get landlord rent due day, grace days and late fee rules |
| `PUT` | `/api/landlord/rent-rules` | L | Update landlord rent rules |
| `GET` | `/api/landlord/invoice-branding` | L | Get invoice logo, signature and footer text |
| `PUT` | `/api/landlord/invoice-branding` | L | Update invoice branding |
| `GET` | `/api/banks` | L | Cached Paystack Nigerian bank list |
| `POST` | `/api/payout-accounts/resolve` | L | Resolve Nigerian bank account number via Paystack |
| `GET` | `/api/payout-accounts` | L | View active landlord payout account (last4 only) |
| `POST` | `/api/payout-accounts` | L | Create/update payout account & Paystack subaccount (requires password re-confirmation) |

## 6.4 Properties, Units, Listings & Search (Stage 2 · 30 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/properties` | L,M | List properties in landlord/manager scope |
| `POST` | `/api/properties` | L,M | Create property (or draft) |
| `GET` | `/api/properties/{id}` | L,M | Get property detail with units, amenities and photos |
| `PATCH` | `/api/properties/{id}` | L,M | Update property (manager requires edit_property) |
| `PUT` | `/api/properties/{id}/draft` | L | Autosave property draft |
| `DELETE` | `/api/properties/{id}` | L | Archive (soft-delete) property; blocked with active tenancy |
| `POST` | `/api/properties/{id}/photos` | L,M | Upload/attach property photos |
| `PATCH` | `/api/properties/{id}/photos/order` | L,M | Reorder property photos and set cover |
| `DELETE` | `/api/properties/{id}/photos/{fileId}` | L,M | Remove property photo |
| `POST` | `/api/properties/{id}/units` | L,M | Add unit (paymentPlan required, annualRentKobo integer) |
| `PATCH` | `/api/units/{id}` | L,M | Update unit details |
| `POST` | `/api/units/{id}/duplicate` | L,M | Duplicate an existing unit |
| `DELETE` | `/api/units/{id}` | L,M | Remove vacant unit |
| `POST` | `/api/listings` | L,M | Submit unit listing; runs screening (live if approved, in_review if flagged) |
| `PATCH` | `/api/listings/{id}/status` | L,M | Pause or resume listing |
| `GET` | `/api/explore/listings` | P | Public live listings with full address and price |
| `GET` | `/api/listings` | T | Search live vacant listings (q, state, lga, propertyType, amenities, sort, cursor) |
| `GET` | `/api/listings/{id}` | P/Auth | Listing detail with gallery, units, address, map and landlord card |
| `GET` | `/api/listings/{id}/similar` | P/Auth | Similar live listings |
| `POST` | `/api/listings/{id}/report` | T | Report a listing |
| `GET` | `/api/favourites` | T | List saved homes |
| `POST` | `/api/favourites` | T | Save a listing with optional note & priceAlert |
| `PATCH` | `/api/favourites/{id}` | T | Update saved home note or priceAlert |
| `DELETE` | `/api/favourites/{id}` | T | Remove saved home |
| `GET` | `/api/saved-searches` | T | List tenant saved searches (max 10) |
| `POST` | `/api/saved-searches` | T | Create saved search (max 10 per tenant) |
| `PATCH` | `/api/saved-searches/{id}` | T | Update/pause/resume saved search |
| `DELETE` | `/api/saved-searches/{id}` | T | Delete saved search |
| `GET` | `/api/dashboard/landlord` | L,M | Landlord/manager home KPIs (gross & net), cash/earned chart series, needs-attention counts |
| `GET` | `/api/dashboard/tenant` | T | Tenant home balance, next due, lease progress, recent payments, next-step card |

## 6.5 Viewings & Applications (Stage 3 · 25 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `POST` | `/api/listings/{id}/viewings` | T | Propose up to 3 viewing slots |
| `GET` | `/api/viewings` | T,L,M | List viewings in scope |
| `PATCH` | `/api/viewings/{id}` | T,L,M | Confirm, reschedule, cancel, or mark viewing done |
| `POST` | `/api/applications` | T | Create application draft (verified tenant, no duplicate active app on unit) |
| `PATCH` | `/api/applications/{id}` | T | Autosave application draft |
| `POST` | `/api/applications/{id}/submit` | T | Submit application; opens chat thread and notifies landlord/managers |
| `GET` | `/api/applications` | T,L,M | Scoped list with status counts and filters |
| `GET` | `/api/applications/{id}` | T,L,M | Application detail (first landlord/manager open sets under_review once) |
| `GET` | `/api/applications/{id}/timeline` | T,L,M | Append-only application event timeline |
| `POST` | `/api/applications/{id}/withdraw` | T | Withdraw open application |
| `POST` | `/api/applications/{id}/info-request` | L,M | Request additional checklist information |
| `POST` | `/api/applications/{id}/info-response` | T | Respond to open info request |
| `POST` | `/api/applications/{id}/shortlist` | L,M | Shortlist application (silent to tenant) |
| `POST` | `/api/applications/{id}/notes` | L,M | Add internal landlord/manager note (never visible to tenant) |
| `POST` | `/api/applications/{id}/recommend` | M | Manager without approve permission recommends applicant |
| `POST` | `/api/applications/{id}/approve` | L,M | Approve application: creates 72h offer, schedules 48h/12h reminders & draft lease |
| `POST` | `/api/applications/{id}/reject` | L,M | Reject application with optional reason |
| `POST` | `/api/applications/{id}/offer/extend` | L | Extend offer once (+24 hours) |
| `POST` | `/api/applications/{id}/offer/withdraw` | L | Withdraw active offer |
| `POST` | `/api/applications/{id}/offer/accept` | T | Accept offer before expiry (auto-sends draft lease) |
| `POST` | `/api/applications/{id}/offer/decline` | T | Decline offer with reason |
| `GET` | `/api/applications/compare` | L,M | Compare up to 3 applications side-by-side |
| `POST` | `/api/applications/{id}/guarantor/request` | L,M | Create and send 5-day guarantor confirmation link |
| `GET` | `/api/guarantor/{token}` | P | Fetch guarantor confirmation details |
| `POST` | `/api/guarantor/{token}/confirm` | P | Guarantor confirms identity, consent and typed signature |

## 6.6 Tenancies, Leases & Documents (Stage 3 · 30 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `POST` | `/api/tenants/invite` | L,M | Invite a tenant to a vacant unit via 7-day single-use link (`propertyId`, `unitId`, `name`, `email`, `phone`, `leaseStartDate`, `leaseTermMonths`, `note`; `409 UNIT_NOT_VACANT` if occupied) |
| `GET` | `/api/tenants/invitations` | L,M | List tenant invitations with `invited`, `accepted`, `declined`, `expired`, `cancelled` status |
| `POST` | `/api/tenants/invitations/{id}/resend` | L,M | Rotate token and resend tenant invitation link |
| `POST` | `/api/tenants/invitations/{id}/cancel` | L,M | Cancel pending tenant invitation |
| `GET` | `/api/tenancies` | T,L,M | List tenancies in scope |
| `GET` | `/api/tenancies/{id}` | T,L,M | Get tenancy details, including `landlord` (verified, score) and `manager`; `phone`/`email` unlocked only once lease is fully signed (`contactsUnlocked: true`) |
| `POST` | `/api/tenancies/{id}/move-out-request` | T | Tenant requests move-out |
| `POST` | `/api/tenancies/{id}/end` | L,M | End tenancy (blocked if unpaid invoices exist unless waived with reason); sends `review_window_open` action notifications |
| `GET` | `/api/tenancies/{id}/checklist` | T,L,M | Get move-in checklist |
| `PUT` | `/api/tenancies/{id}/checklist` | T,L,M | Update move-in checklist items/photos/meters |
| `POST` | `/api/tenancies/{id}/checklist/confirm` | T,L,M | Confirm move-in checklist |
| `GET` | `/api/tenancies/{id}/inspections` | T,L,M | List move-in / move-out inspection reports |
| `POST` | `/api/tenancies/{id}/inspections` | T,L,M | Create inspection report |
| `POST` | `/api/tenancies/{id}/deposit-settlement` | L,M | Record deposit deductions and return amount (blocked `409 REVIEWS_REQUIRED` until both parties submit reviews) |
| `GET` | `/api/leases` | T,L,M | List leases in scope |
| `POST` | `/api/leases` | L,M | Create lease from template (clauses 1-15 & 4 schedules) |
| `GET` | `/api/leases/{id}` | T,L,M | Get lease with current version and signature trail |
| `GET` | `/api/leases/{id}/versions` | T,L,M | List all immutable lease versions |
| `GET` | `/api/leases/{id}/diff` | T,L,M | Diff two lease versions (from & to) |
| `POST` | `/api/leases/{id}/send` | L,M | Send draft lease to tenant |
| `POST` | `/api/leases/{id}/change-requests` | T | Request change on a specific clause |
| `POST` | `/api/leases/{id}/revise` | L,M | Create revised version N+1 (allowed editable fields only) |
| `POST` | `/api/leases/{id}/sign` | T,L,M | Sign lease (typed name, declaration, OTP; tenant first, landlord/permitted manager countersigns and locks) |
| `POST` | `/api/leases/{id}/addenda` | L,T | Propose post-lock addendum |
| `POST` | `/api/leases/{id}/addenda/{aid}/sign` | L,T | Sign proposed addendum |
| `POST` | `/api/leases/{id}/renew` | L,M | Initiate lease renewal |
| `POST` | `/api/leases/{id}/terminate` | L,M | Terminate lease with required reason |
| `GET` | `/api/leases/{id}/pdf` | T,L,M,A | Signed URL for draft (watermarked) or executed lease PDF |
| `GET` | `/api/documents` | T,L,M | List documents in scope |
| `POST` | `/api/documents` | T,L,M | Create/attach document record |
| `PATCH` | `/api/documents/{id}` | T,L,M | Update document metadata/sharing |
| `DELETE` | `/api/documents/{id}` | T,L,M | Soft-delete document (signed leases/receipts protected) |
| `GET` | `/api/documents/{id}/download` | T,L,M | Get signed download URL for document |

## 6.7 Billing, Payments, Receipts & Finance (Stage 4 · 19 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/invoices` | T,L,M | List invoices in scope (status, type, date range, cursor) |
| `POST` | `/api/invoices` | L,M | Create manual invoice with line items (kobo) |
| `GET` | `/api/invoices/{id}` | T,L,M | Get invoice with lines |
| `POST` | `/api/invoices/{id}/void` | L | Void unpaid invoice (reason required; paid invoices cannot be voided) |
| `POST` | `/api/invoices/{id}/dispute` | T | Dispute invoice with reason |
| `POST` | `/api/invoices/{id}/remind` | L,M | Send manual payment reminder |
| `POST` | `/api/payments/initialize` | T | Initialize Paystack transaction from DB amounts & frozen 3% fee |
| `GET` | `/api/payments/{reference}/status` | T | Verify pending payment with Paystack and apply idempotently |
| `GET` | `/api/payments` | T | Tenant payment attempt history |
| `POST` | `/api/webhooks/paystack` | P | Paystack webhook (raw body HMAC-SHA512, event-id idempotent) |
| `GET` | `/api/receipts` | T,L,M | List receipts (tenant omits fee; landlord shows gross, fee, net) |
| `GET` | `/api/receipts/{id}` | T,L,M | Get single receipt (tenant omits fee; ownership checked) |
| `GET` | `/api/receipts/{id}/pdf` | T,L,M | Signed URL for role-appropriate receipt PDF |
| `GET` | `/api/verify/receipt/{code}` | P | Public rate-limited receipt verification (no PII) |
| `GET` | `/api/verify/agreement/{code}` | P | Public rate-limited lease agreement verification (no PII) |
| `GET` | `/api/finance/performance` | L,M | Financial KPIs (gross, fees, net, collection rate, ageing, per-property) |
| `GET` | `/api/finance/export` | L | Export financial ledger CSV (audited) |
| `POST` | `/api/rent/record-payment` | None | Always 410 OFFLINE_PAYMENTS_DISABLED |
| `GET` | `/api/rent/virtual-account` | T | Paystack Dedicated Virtual Account when PAYSTACK_DVA_ENABLED=true |

## 6.8 Maintenance (Stage 5 · 14 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/maintenance` | T,L,M | List maintenance requests in scope |
| `POST` | `/api/maintenance` | T,L,M | Create maintenance request with Nigerian categories & media |
| `GET` | `/api/maintenance/{id}` | T,L,M | Get maintenance request with comments & media |
| `POST` | `/api/maintenance/{id}/acknowledge` | L,M | Acknowledge request (stops response SLA clock) |
| `POST` | `/api/maintenance/{id}/assign` | L,M | Assign assignee or vendor |
| `POST` | `/api/maintenance/{id}/cost` | L,M | Record cost (above manager costLimitKobo creates approval request) |
| `POST` | `/api/maintenance/{id}/status` | L,M | Transition maintenance status |
| `POST` | `/api/maintenance/{id}/comments` | T,L,M | Add tenant or internal comment |
| `POST` | `/api/maintenance/{id}/resolve` | L,M | Mark resolved (starts 7-day tenant confirm/auto-close window) |
| `POST` | `/api/maintenance/{id}/confirm` | T | Tenant confirms resolution -> closed |
| `POST` | `/api/maintenance/{id}/reopen` | T | Tenant reopens resolved request within 7 days |
| `GET` | `/api/maintenance/recurring` | L,M | List recurring property services |
| `POST` | `/api/maintenance/recurring` | L,M | Create recurring service schedule |
| `PATCH` | `/api/maintenance/recurring/{id}` | L,M | Update or pause recurring service |

## 6.9 Chat & Support (Stage 5 · 13 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/chat/threads` | Auth | List grouped chat threads with unread counts |
| `POST` | `/api/chat/threads` | Auth | Create context-linked chat thread (only between linked parties) |
| `GET` | `/api/chat/threads/{id}/messages` | Auth | Get thread messages (landlord blocked from private manager-tenant thread) |
| `POST` | `/api/chat/threads/{id}/messages` | Auth | Send message in thread |
| `POST` | `/api/chat/threads/{id}/attachments` | Auth | Attach uploaded file to thread |
| `PATCH` | `/api/chat/threads/{id}/mute` | Auth | Mute/unmute thread |
| `POST` | `/api/chat/threads/{id}/read` | Auth | Mark thread read |
| `POST` | `/api/chat/threads/{id}/report` | Auth | Report thread/message to admin |
| `POST` | `/api/chat/threads/{id}/add-landlord` | T | Tenant explicitly adds landlord to manager-tenant thread |
| `GET` | `/api/support/tickets` | Auth | List user's support tickets |
| `POST` | `/api/support/tickets` | Auth | Create support ticket |
| `GET` | `/api/support/tickets/{id}` | Auth | Get support ticket and non-internal messages |
| `POST` | `/api/support/tickets/{id}/messages` | Auth | Reply on support ticket |

## 6.10 Managers (Stage 5 · 13 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/managers` | L | List landlord's managers |
| `POST` | `/api/managers` | L | Invite property manager with properties, permissions, costLimitKobo & exclusive flag |
| `GET` | `/api/managers/{id}` | L | Get manager link detail |
| `PATCH` | `/api/managers/{id}/permissions` | L | Update manager permissions and cost limit (immediate effect) |
| `PATCH` | `/api/managers/{id}/properties` | L | Update assigned property scope |
| `PATCH` | `/api/managers/{id}/status` | L | Suspend or reactivate manager |
| `DELETE` | `/api/managers/{id}` | L | Remove manager (requires reassignTo when open maintenance exists) |
| `GET` | `/api/managers/{id}/activity` | L | Manager action log (never message text) |
| `GET` | `/api/managers/{id}/performance` | L | Manager performance metrics for this landlord only |
| `GET` | `/api/manager/landlords` | M | Manager's active landlord links |
| `GET` | `/api/approval-requests` | L,M | List pending/historical approval requests |
| `POST` | `/api/approval-requests` | M | Request one-time or permanent permission/cost approval |
| `POST` | `/api/approval-requests/{id}/respond` | L | Respond with approved_once, granted, or declined |

## 6.11 Reviews & Scores (Stage 5 · 5 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/reviews/eligible` | T,L,M | List ended tenancies eligible for review with `my_review`, `counterpart_submitted`, and `needs_review` |
| `GET` | `/api/reviews` | Auth | List visible reviews per visibility rules |
| `POST` | `/api/reviews` | T,L | Submit double-blind review for an ended tenancy (one per side, text max 500 chars; 409 if not ended or duplicate) |
| `POST` | `/api/reviews/{id}/reply` | Auth | Subject replies once to a published review |
| `POST` | `/api/reviews/{id}/flag` | Auth | Subject flags a review for admin moderation |
| `GET` | `/api/scores/{userId}` | Auth | Role-gated computed score (stars, summary, components) |

## 6.12 Notifications (Stage 1 · 9 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/notifications` | Auth | List notifications (category, unread, since, cursor) |
| `GET` | `/api/notifications/unread-counts` | Auth | Single source of truth unread & action counts per category |
| `POST` | `/api/notifications/{id}/read` | Auth | Mark single notification read |
| `POST` | `/api/notifications/read-all` | Auth | Mark all notifications read |
| `DELETE` | `/api/notifications/{id}` | Auth | Soft-delete notification |
| `POST` | `/api/notifications/seen` | Auth | Mark a page/category seen (stops pulse; resolves updates, keeps actions) |
| `GET` | `/api/notifications/snooze` | L,M | Get active Needs Attention snoozes |
| `POST` | `/api/notifications/snooze` | L,M | Snooze Needs Attention item |
| `POST` | `/api/notifications/test` | Auth | Send test notification across all enabled channels |

## 6.13 Admin (Stage 6 · 59 ops)

| Method | Path | Roles | Summary |
|---|---|---|---|
| `GET` | `/api/admin/overview` | A | Admin overview KPIs, needs-attention counts, sign-up series, service health |
| `GET` | `/api/admin/users` | A | Search/filter users (q, role, status, needsIdReview) |
| `GET` | `/api/admin/users/{id}` | A | User detail |
| `POST` | `/api/admin/users/{id}/suspend` | A | Suspend user with reason & duration (audited) |
| `POST` | `/api/admin/users/{id}/reactivate` | A | Reactivate user (audited) |
| `POST` | `/api/admin/users/{id}/password-reset` | A | Trigger password reset email (audited) |
| `POST` | `/api/admin/users/{id}/resend-verification` | A | Resend email verification (audited) |
| `DELETE` | `/api/admin/users/{id}` | A | Soft-delete user (blocked with active tenancy, self, or last senior admin) |
| `GET` | `/api/admin/verifications` | A | List alternative-ID verification queue |
| `GET` | `/api/admin/verifications/{id}/document` | A | Short-lived signed URL for alternative ID document (audited view) |
| `POST` | `/api/admin/verifications/{id}/approve` | A | Approve alternative ID verification (audited) |
| `POST` | `/api/admin/verifications/{id}/reject` | A | Reject alternative ID verification with reason (audited) |
| `GET` | `/api/admin/listings` | A | List All or Flagged listings |
| `GET` | `/api/admin/listings/{id}` | A | Inspect listing + screening record |
| `POST` | `/api/admin/listings/{id}/approve` | A | Approve listing -> live (audited) |
| `POST` | `/api/admin/listings/{id}/request-changes` | A | Request changes with reason (audited) |
| `POST` | `/api/admin/listings/{id}/reject` | A | Reject listing with reason (audited) |
| `POST` | `/api/admin/listings/{id}/pause` | A | Pause listing (audited) |
| `POST` | `/api/admin/listings/{id}/take-down` | A | Take down listing with reason (audited) |
| `POST` | `/api/admin/listings/{id}/feature` | A | Toggle featured status (audited) |
| `GET` | `/api/admin/listings/spot-check` | A | Random sample of auto-approved live listings |
| `GET` | `/api/admin/reviews` | A | List flagged/all reviews |
| `POST` | `/api/admin/reviews/{id}/moderate` | A | Moderate review (keep, hide, request_evidence, warn, escalate; never edits text) |
| `GET` | `/api/admin/support` | A | List support tickets |
| `GET` | `/api/admin/support/{id}` | A | Get support ticket including internal notes |
| `POST` | `/api/admin/support/{id}/reply` | A | Send user-visible admin reply |
| `POST` | `/api/admin/support/{id}/assign` | A | Assign ticket to admin |
| `POST` | `/api/admin/support/{id}/priority` | A | Update ticket priority |
| `POST` | `/api/admin/support/{id}/resolve` | A | Resolve support ticket |
| `POST` | `/api/admin/support/{id}/note` | A | Add internal admin note (never returned to user) |
| `GET` | `/api/admin/saved-replies` | A | List admin saved replies |
| `POST` | `/api/admin/saved-replies` | A | Create admin saved reply |
| `GET` | `/api/admin/payments/stats` | A | Platform income, gross volume, fee stats |
| `GET` | `/api/admin/payments` | A | List transactions with fee, net & feeBelowProcessingCost flag |
| `GET` | `/api/admin/payments/{id}` | A | Transaction detail (never card details) |
| `GET` | `/api/admin/payouts` | A | List landlord payouts |
| `GET` | `/api/admin/disputes` | A | List payment/invoice disputes |
| `POST` | `/api/admin/refunds` | A | Request refund (maker step) |
| `POST` | `/api/admin/refunds/{id}/approve` | A | Approve & execute refund (checker step: different admin; proportional fee reversal) |
| `POST` | `/api/admin/refunds/{id}/reject` | A | Reject refund request |
| `POST` | `/api/admin/payments/reconcile` | A | Trigger reconciliation against Paystack (audited) |
| `GET` | `/api/admin/payments/export` | A | Export transactions CSV (audited) |
| `GET` | `/api/admin/audit-log` | A senior | List append-only audit logs (reading is itself audited) |
| `GET` | `/api/admin/audit-log/{id}` | A senior | Get single audit log entry (audited) |
| `GET` | `/api/admin/audit-log/export` | A senior | Export audit logs CSV (audited) |
| `GET` | `/api/admin/settings/{key}` | A | Get active & pending platform settings for key |
| `PUT` | `/api/admin/settings/{key}` | A | Update platform settings (risky keys enter pending_approval) |
| `POST` | `/api/admin/settings/{key}/approve` | A senior | Second-admin approve risky settings change |
| `POST` | `/api/admin/settings/{key}/reject` | A senior | Reject pending settings change |
| `GET` | `/api/admin/settings/{key}/versions` | A | List version history for settings key |
| `POST` | `/api/admin/settings/{key}/rollback` | A senior | Rollback settings key to previous version |
| `GET` | `/api/admin/admins` | A senior | List admin users |
| `POST` | `/api/admin/admins/invite` | A senior | Invite new admin (no NIN; 7-day hashed token) |
| `PATCH` | `/api/admin/admins/{id}` | A senior | Change admin role (protects last senior admin) |
| `DELETE` | `/api/admin/admins/{id}` | A senior | Remove admin (protects last senior admin) |
| `GET` | `/api/admin/recycle-bin` | A | List soft-deleted items with 30-day countdown |
| `POST` | `/api/admin/recycle-bin/{type}/{id}/restore` | A | Restore soft-deleted item (audited) |
| `DELETE` | `/api/admin/recycle-bin/{type}/{id}` | A | Permanent delete with reason & typed confirmation (financial/signed records never purged) |
| `GET` | `/api/admin/health` | A | Detailed service health (DB, identity, Paystack, job runs) |

