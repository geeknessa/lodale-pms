# Spec Questions & Implementation Decisions

1. **Invited Tenant Attachment State (L3 / §6.6):**
   - When an invited tenant completes sign-up via `/invite/:token` (or an existing user accepts), `acceptTenantInvitation` creates a `property_applications` row in `lease_in_progress`, a `tenancies` row in `pending` (`source = 'invite'`), and a `leases` row in `sent` status so the lease appears immediately in the tenant's **Documents** page for review and signature rather than remaining only in `draft`.
   - If a landlord prefers an offer acceptance step before generating the lease, this can be switched to `offer_sent`.

