function roleBase(role) {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return "/admin";
  if (r === "manager") return "/dashboard/manager";
  if (r === "tenant") return "/dashboard/tenant";
  return "/dashboard/landlord";
}

function linkObj(route, openId = null) {
  return { route, openId: openId ? String(openId) : null };
}

function appLink(role, p) {
  const base = roleBase(role);
  if (String(role).toLowerCase() === "tenant" && (p.eventKey === "offer_sent" || p.eventKey === "application_approved_offer" || p.eventKey === "offer_reminder_48h" || p.eventKey === "offer_reminder_12h")) {
    return linkObj(`/dashboard/tenant/applications/${encodeURIComponent(p.applicationId || "")}`, null);
  }
  return linkObj(`${base}/applications`, p.applicationId || p.viewingId);
}

function leaseLink(role, p) {
  return linkObj(`${roleBase(role)}/documents`, p.leaseId || p.applicationId);
}

function moneyLink(role, p) {
  const r = String(role).toLowerCase();
  const evKey = String(p?.eventKey || "").toLowerCase();
  const isReceiptEvent =
    Boolean(p?.receiptId) ||
    evKey.includes("receipt") ||
    evKey.includes("payment_succeeded") ||
    evKey.includes("payment_received") ||
    evKey.includes("offline_payment_confirmed");

  const typedOpenId = isReceiptEvent
    ? (p.receiptId || p.invoiceId ? `receipt:${p.receiptId || p.invoiceId}` : null)
    : (p.invoiceId ? `invoice:${p.invoiceId}` : p.transactionId ? `receipt:${p.transactionId}` : null);

  if (r === "tenant") return linkObj("/dashboard/tenant/receipts", typedOpenId);
  if (r === "admin") return linkObj("/admin/payments", p.transactionId || p.invoiceId || p.receiptId);
  return linkObj(`${roleBase(role)}/finance/receipts`, typedOpenId);
}

function maintLink(role, p) {
  return linkObj(`${roleBase(role)}/maintenance`, p.ticketId);
}

function chatLink(role, p) {
  if (String(role).toLowerCase() === "admin") return linkObj("/admin/support", p.threadId);
  return linkObj(`${roleBase(role)}/chat`, p.threadId);
}

function propLink(role, p) {
  if (String(role).toLowerCase() === "admin") return linkObj("/admin/listings", p.propertyId);
  if (String(role).toLowerCase() === "tenant") return linkObj("/dashboard/tenant/search", p.propertyId);
  return linkObj(`${roleBase(role)}/properties`, p.propertyId);
}

function ev(category, title, body, deepLink, opts = {}) {
  return {
    category,
    priority: opts.priority || "normal",
    channels: opts.channels || ["in_app", "email"],
    requiredPermission: opts.requiredPermission || null,
    dedupeWindowMs: opts.dedupeWindowMs ?? 60000,
    internalOnly: Boolean(opts.internalOnly),
    adminOnly: Boolean(opts.adminOnly),
    externalOnly: Boolean(opts.externalOnly),
    title,
    body,
    deepLink,
  };
}

export const NOTIFICATION_CATALOG = {
  // ---------------- APPLICATION & VIEWING ----------------
  viewing_requested: ev("applications", "Viewing requested: {{propertyName}}", "{{tenantName}} proposed viewing times for {{propertyName}}.", appLink, { channels: ["in_app", "email", "sms"], requiredPermission: "view_applications" }),
  viewing_confirmed: ev("applications", "Viewing confirmed: {{propertyName}}", "Inspection at {{propertyName}} confirmed for {{slotLabel}}.", appLink, { channels: ["in_app", "email", "sms"] }),
  viewing_changed: ev("applications", "Viewing rescheduled: {{propertyName}}", "{{actorName}} updated viewing time for {{propertyName}} to {{slotLabel}}.", appLink, { channels: ["in_app", "email", "sms"] }),
  viewing_declined: ev("applications", "Viewing declined: {{propertyName}}", "Proposed viewing slots for {{propertyName}} were declined.", appLink),
  viewing_reminder_24h: ev("applications", "Viewing tomorrow: {{propertyName}}", "Reminder: inspection at {{propertyName}} on {{slotLabel}}.", appLink, { channels: ["in_app", "email", "sms"] }),
  viewing_reminder_2h: ev("applications", "Viewing in 2h: {{propertyName}}", "Your inspection at {{propertyName}} starts soon ({{slotLabel}}).", appLink, { channels: ["in_app", "sms"], priority: "high" }),

  application_submitted: ev("applications", "New application: {{propertyName}}", "{{tenantName}} applied for {{propertyName}}, {{unitName}}.", appLink, { channels: ["in_app", "email", "sms"], requiredPermission: "view_applications" }),
  application_draft_reminder: ev("applications", "Finish application: {{propertyName}}", "Your draft application for {{propertyName}} is waiting.", appLink),
  guarantor_invited: ev("applications", "Guarantor request: {{tenantName}}", "{{tenantName}} nominated you as guarantor for {{propertyName}}.", () => linkObj("/guarantor", null), { channels: ["email", "sms"], externalOnly: true }),
  guarantor_requested: ev("applications", "Guarantor invited: {{guarantorName}}", "Verification link sent to {{guarantorName}} for {{propertyName}}.", appLink),
  guarantor_reminder: ev("applications", "Guarantor reminder: {{propertyName}}", "{{guarantorName}} has not completed verification for {{propertyName}}.", appLink, { channels: ["in_app", "email", "sms"] }),
  guarantor_reminder_48h: ev("applications", "Guarantor reminder: {{propertyName}}", "{{guarantorName}} has not completed verification for {{propertyName}}.", appLink, { channels: ["in_app", "email", "sms"] }),
  guarantor_confirmed: ev("applications", "Guarantor signed: {{propertyName}}", "{{guarantorName}} verified & signed for {{tenantName}} at {{propertyName}}.", appLink, { requiredPermission: "view_applications" }),
  guarantor_signed: ev("applications", "Guarantor signed: {{propertyName}}", "{{guarantorName}} verified & signed for {{tenantName}} at {{propertyName}}.", appLink, { requiredPermission: "view_applications" }),
  guarantor_expired: ev("applications", "Guarantor link expired", "The guarantor link for {{propertyName}} expired after 5 days.", appLink),

  application_under_review: ev("applications", "Application under review", "{{propertyName}} team started reviewing your application.", appLink, { dedupeWindowMs: 86400000 }),
  info_requested: ev("applications", "More info requested: {{propertyName}}", "{{actorName}} requested updates for {{propertyName}}: {{note}}.", appLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  application_info_requested: ev("applications", "More info requested: {{propertyName}}", "{{actorName}} requested updates for {{propertyName}}: {{note}}.", appLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  info_provided: ev("applications", "Info submitted: {{propertyName}}", "{{tenantName}} provided requested details for {{propertyName}}.", appLink, { requiredPermission: "view_applications" }),
  application_info_updated: ev("applications", "Info submitted: {{propertyName}}", "{{tenantName}} provided requested details for {{propertyName}}.", appLink, { requiredPermission: "view_applications" }),
  application_shortlisted: ev("applications", "Shortlisted: {{tenantName}}", "{{tenantName}} shortlisted for {{propertyName}}, {{unitName}}.", appLink, { internalOnly: true, requiredPermission: "view_applications" }),
  recommendation_made: ev("applications", "Manager recommended: {{tenantName}}", "{{actorName}} recommended {{tenantName}} for {{propertyName}}.", appLink),
  application_recommended: ev("applications", "Manager recommended: {{tenantName}}", "{{actorName}} recommended {{tenantName}} for {{propertyName}}.", appLink),
  decision_made: ev("applications", "Application decision: {{propertyName}}", "Decision recorded for {{tenantName}} at {{propertyName}}.", appLink),

  offer_sent: ev("applications", "Offer sent: {{propertyName}}", "Approved for {{propertyName}}, {{unitName}}. Accept within 72 hours.", appLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  application_approved_offer: ev("applications", "Offer sent: {{propertyName}}", "Approved for {{propertyName}}, {{unitName}}. Accept within 72 hours.", appLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  offer_reminder_48h: ev("applications", "48h left on offer: {{propertyName}}", "Your tenancy offer for {{propertyName}} expires in 48 hours.", appLink),
  offer_reminder_12h: ev("applications", "12h left on offer: {{propertyName}}", "Urgent: your offer for {{propertyName}} expires in 12 hours.", appLink, { channels: ["in_app", "email", "sms"], priority: "urgent" }),
  offer_extended: ev("applications", "Offer extended: {{propertyName}}", "Landlord extended your offer deadline for {{propertyName}}.", appLink),
  offer_accepted: ev("applications", "Offer accepted: {{propertyName}}", "{{tenantName}} accepted the offer for {{propertyName}}, {{unitName}}.", appLink, { channels: ["in_app", "email", "sms"], requiredPermission: "view_applications" }),
  offer_declined: ev("applications", "Offer declined: {{propertyName}}", "{{tenantName}} declined the offer for {{propertyName}}.", appLink),
  offer_expired: ev("applications", "Offer expired: {{propertyName}}", "The 72-hour offer for {{propertyName}} has expired.", appLink, { channels: ["in_app", "email", "sms"] }),
  offer_withdrawn: ev("applications", "Offer withdrawn: {{propertyName}}", "The offer for {{propertyName}} was withdrawn.", appLink),
  application_rejected: ev("applications", "Application declined: {{propertyName}}", "Application for {{propertyName}} was declined. {{reason}}", appLink),
  application_declined: ev("applications", "Application declined: {{propertyName}}", "Application for {{propertyName}} was declined. {{reason}}", appLink),
  application_withdrawn: ev("applications", "Application withdrawn: {{propertyName}}", "{{tenantName}} withdrew their application for {{propertyName}}.", appLink, { requiredPermission: "view_applications" }),
  unit_no_longer_available: ev("applications", "Unit let: {{propertyName}}", "{{propertyName}}, {{unitName}} is no longer available.", appLink),

  // ---------------- LEASE ----------------
  lease_draft_ready: ev("leases", "Lease ready: {{propertyName}}", "Lease {{versionLabel}} for {{propertyName}} is ready for review.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  lease_sent: ev("leases", "Lease ready: {{propertyName}}", "Lease {{versionLabel}} for {{propertyName}} is ready for signature.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  lease_changes_requested: ev("leases", "Lease edits requested: {{propertyName}}", "{{tenantName}} requested edits to {{clauseTitle}} at {{propertyName}}.", leaseLink, { requiredPermission: "view_applications" }),
  lease_revised: ev("leases", "Lease revised ({{versionLabel}})", "Updated lease for {{propertyName}} is ready for review.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  lease_signature_needed: ev("leases", "Signature needed: {{propertyName}}", "Please sign the lease for {{propertyName}} to proceed.", leaseLink, { priority: "high" }),
  lease_signed_by_tenant: ev("leases", "Tenant signed: {{propertyName}}", "{{tenantName}} signed the lease for {{propertyName}}. Countersign now.", leaseLink, { channels: ["in_app", "email", "sms"], requiredPermission: "sign_leases", priority: "high" }),
  lease_fully_signed: ev("leases", "Lease executed: {{propertyName}}", "Both parties signed for {{propertyName}}. Complete move-in payment.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  lease_executed: ev("leases", "Lease executed: {{propertyName}}", "Both parties signed for {{propertyName}}. Complete move-in payment.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  addendum_proposed: ev("leases", "Addendum proposed: {{propertyName}}", "A lease addendum for {{propertyName}} awaits your review.", leaseLink),
  addendum_signed: ev("leases", "Addendum signed: {{propertyName}}", "The lease addendum for {{propertyName}} has been executed.", leaseLink),
  lease_expiring_90d: ev("leases", "Lease expiring in 90d: {{propertyName}}", "Tenancy for {{propertyName}} ends in 90 days.", leaseLink),
  lease_expiring_30d: ev("leases", "Lease expiring in 30d: {{propertyName}}", "Tenancy for {{propertyName}} ends in 30 days. Plan renewal.", leaseLink, { priority: "high" }),
  lease_renewal_requested: ev("leases", "Renewal requested: {{propertyName}}", "{{tenantName}} requested lease renewal for {{propertyName}}.", leaseLink),
  lease_terminated: ev("leases", "Lease terminated: {{propertyName}}", "Lease for {{propertyName}}, {{unitName}} has been terminated.", leaseLink, { priority: "high" }),
  tenancy_starting_soon: ev("leases", "Move-in soon: {{propertyName}}", "Your tenancy at {{propertyName}} starts on {{startDate}}.", leaseLink),
  tenancy_started: ev("leases", "Welcome home: {{propertyName}}", "Your tenancy at {{propertyName}}, {{unitName}} is now active.", leaseLink, { channels: ["in_app", "email", "sms"] }),
  move_in_checklist_ready: ev("leases", "Handover ready: {{propertyName}}", "Keys & meter readings for {{propertyName}} are ready.", appLink),
  move_in_checklist_confirmed: ev("leases", "Handover confirmed: {{propertyName}}", "{{tenantName}} confirmed move-in checklist at {{propertyName}}.", leaseLink),
  move_out_requested: ev("leases", "Move-out notice: {{propertyName}}", "{{tenantName}} submitted a move-out notice for {{propertyName}}.", leaseLink),
  move_out_inspection_scheduled: ev("leases", "Move-out inspection: {{propertyName}}", "Move-out walkthrough at {{propertyName}} set for {{slotLabel}}.", leaseLink),
  deposit_return_ready: ev("leases", "Deposit return ready: {{propertyName}}", "Caution deposit refund statement for {{propertyName}} is ready.", moneyLink),

  // ---------------- MONEY / PAYMENTS ----------------
  invoice_issued: ev("receipts", "New invoice: {{propertyName}}", "Invoice {{invoiceNumber}} ({{amountLabel}}) issued for {{propertyName}}.", moneyLink, { channels: ["in_app", "email", "sms"] }),
  move_in_invoice_issued: ev("receipts", "Move-in invoice: {{propertyName}}", "Move-in invoice ({{amountLabel}}) for {{propertyName}} is ready.", moneyLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  invoice_due_7d: ev("receipts", "Rent due in 7 days: {{propertyName}}", "Invoice {{invoiceNumber}} ({{amountLabel}}) is due in 7 days.", moneyLink),
  invoice_due_1d: ev("receipts", "Rent due tomorrow: {{propertyName}}", "Invoice {{invoiceNumber}} ({{amountLabel}}) is due tomorrow.", moneyLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  invoice_due_today: ev("receipts", "Rent due today: {{propertyName}}", "Invoice {{invoiceNumber}} ({{amountLabel}}) is due today.", moneyLink, { channels: ["in_app", "email", "sms"], priority: "high" }),
  invoice_overdue: ev("receipts", "Overdue invoice: {{propertyName}}", "Invoice {{invoiceNumber}} ({{amountLabel}}) for {{propertyName}} is overdue.", moneyLink, { channels: ["in_app", "email", "sms"], priority: "urgent" }),
  late_fee_added: ev("receipts", "Late fee added: {{propertyName}}", "Late fee applied to invoice {{invoiceNumber}} at {{propertyName}}.", moneyLink, { priority: "high" }),
  payment_started: ev("receipts", "Payment started: {{propertyName}}", "Payment of {{amountLabel}} initiated for {{propertyName}}.", moneyLink, { channels: ["in_app"] }),
  payment_succeeded: ev("receipts", "Payment received: {{propertyName}}", "{{tenantName}} paid {{amountLabel}} for {{propertyName}}.", moneyLink, { channels: ["in_app", "email", "sms"] }),
  move_in_payment_received: ev("receipts", "Move-in paid: {{propertyName}}", "{{tenantName}} paid {{amountLabel}} for {{propertyName}}.", moneyLink, { channels: ["in_app", "email", "sms"] }),
  payment_failed: ev("receipts", "Payment failed: {{propertyName}}", "Payment of {{amountLabel}} failed: {{reason}}.", moneyLink, { priority: "high" }),
  payment_pending_confirmation: ev("receipts", "Payment pending: {{propertyName}}", "Payment of {{amountLabel}} for {{propertyName}} awaits confirmation.", moneyLink),
  offline_payment_recorded: ev("receipts", "Confirm offline payment", "{{actorName}} recorded {{amountLabel}} offline payment for {{propertyName}}.", moneyLink, { priority: "high" }),
  offline_payment_confirmed: ev("receipts", "Offline payment confirmed", "{{tenantName}} confirmed {{amountLabel}} offline payment for {{propertyName}}.", moneyLink),
  offline_payment_disputed: ev("receipts", "Offline payment disputed", "{{tenantName}} disputed {{amountLabel}} payment record at {{propertyName}}.", moneyLink, { priority: "urgent" }),
  receipt_issued: ev("receipts", "Receipt issued: {{receiptNumber}}", "Official receipt {{receiptNumber}} ({{amountLabel}}) is ready.", moneyLink),
  partial_payment_received: ev("receipts", "Partial payment: {{propertyName}}", "{{tenantName}} paid {{amountLabel}} toward {{invoiceNumber}}.", moneyLink),
  invoice_voided: ev("receipts", "Invoice voided: {{invoiceNumber}}", "Invoice {{invoiceNumber}} for {{propertyName}} has been voided.", moneyLink),
  invoice_disputed: ev("receipts", "Invoice disputed: {{invoiceNumber}}", "{{tenantName}} disputed invoice {{invoiceNumber}} at {{propertyName}}.", moneyLink, { priority: "high" }),
  payout_account_changed: ev("security", "Security: Payout account changed", "Your bank payout account was updated. Contact support if unexpected.", () => linkObj("/dashboard/landlord/settings", null), { channels: ["in_app", "email", "sms"], priority: "urgent" }),
  refund_requested: ev("payments", "Refund requested: {{propertyName}}", "Refund of {{amountLabel}} requested for {{propertyName}}.", moneyLink, { priority: "high" }),
  refund_approved: ev("payments", "Refund approved: {{propertyName}}", "Refund of {{amountLabel}} for {{propertyName}} was approved.", moneyLink),

  // ---------------- MAINTENANCE ----------------
  request_created: ev("maintenance", "Maintenance: {{title}}", "{{tenantName}} reported {{title}} at {{propertyName}}.", maintLink, { channels: ["in_app", "email", "sms"], requiredPermission: "handle_maintenance", priority: "urgent" }),
  maintenance_created: ev("maintenance", "Maintenance: {{title}}", "{{tenantName}} reported {{title}} at {{propertyName}}.", maintLink, { channels: ["in_app", "email", "sms"], requiredPermission: "handle_maintenance", priority: "urgent" }),
  request_acknowledged: ev("maintenance", "Ticket acknowledged: {{title}}", "{{actorName}} acknowledged {{title}} at {{propertyName}}.", maintLink),
  request_assigned: ev("maintenance", "Technician assigned: {{title}}", "{{assigneeName}} assigned to {{title}} at {{propertyName}}.", maintLink),
  request_status_changed: ev("maintenance", "Ticket {{status}}: {{title}}", "{{title}} at {{propertyName}} moved to {{status}}.", maintLink),
  maintenance_updated: ev("maintenance", "Ticket {{status}}: {{title}}", "{{title}} at {{propertyName}} moved to {{status}}.", maintLink),
  request_comment_added: ev("maintenance", "Comment on {{title}}", "{{actorName}} commented on {{title}} at {{propertyName}}.", maintLink),
  cost_approval_needed: ev("managers", "Approval needed: {{amountLabel}}", "{{actorName}} requested {{amountLabel}} approval for {{title}}.", () => linkObj("/dashboard/landlord/managers", null), { channels: ["in_app", "email", "sms"], priority: "high" }),
  request_resolved: ev("maintenance", "Ticket resolved: {{title}}", "Please confirm {{title}} at {{propertyName}} is fixed.", maintLink, { channels: ["in_app", "email", "sms"] }),
  request_reopened: ev("maintenance", "Ticket reopened: {{title}}", "{{tenantName}} reopened {{title}} at {{propertyName}}.", maintLink, { priority: "high" }),
  request_auto_closed: ev("maintenance", "Ticket closed: {{title}}", "{{title}} at {{propertyName}} auto-closed after 7 days.", maintLink),
  recurring_service_due: ev("maintenance", "Scheduled service: {{title}}", "Recurring service {{title}} is due at {{propertyName}}.", maintLink),

  // ---------------- CHAT ----------------
  message_received: ev("chat", "Message from {{senderName}}", "{{preview}}", chatLink, { channels: ["in_app", "email", "sms"] }),
  chat_message: ev("chat", "Message from {{senderName}}", "{{preview}}", chatLink, { channels: ["in_app", "email", "sms"] }),
  landlord_added_to_thread: ev("chat", "Added to conversation", "{{actorName}} added you to a thread for {{propertyName}}.", chatLink),
  thread_reported: ev("support", "Thread reported by {{actorName}}", "Conversation {{threadId}} was flagged for admin review.", chatLink, { adminOnly: true, priority: "urgent" }),

  // ---------------- MANAGERS ----------------
  manager_invited: ev("managers", "Manager invite: {{landlordName}}", "{{landlordName}} invited you to manage properties on Lodale.", () => linkObj("/invite", null), { channels: ["email", "sms"], externalOnly: true }),
  manager_accepted: ev("managers", "Manager joined: {{managerName}}", "{{managerName}} accepted your property manager invitation.", () => linkObj("/dashboard/landlord/managers", null)),
  manager_declined: ev("managers", "Invite declined: {{managerName}}", "{{managerName}} declined your manager invitation.", () => linkObj("/dashboard/landlord/managers", null)),
  manager_suspended: ev("managers", "Manager access suspended", "Your manager access for {{landlordName}} was suspended.", () => linkObj("/dashboard/manager/home", null), { priority: "high" }),
  manager_removed: ev("managers", "Manager access removed", "Your manager assignment for {{landlordName}} was removed.", () => linkObj("/dashboard/manager/home", null), { priority: "high" }),
  permission_changed: ev("managers", "Permissions updated", "{{landlordName}} updated your manager permissions.", () => linkObj("/dashboard/manager/settings", null)),
  approval_requested: ev("managers", "Approval requested: {{target}}", "{{actorName}} requested approval for {{target}}.", () => linkObj("/dashboard/landlord/managers", null), { priority: "high" }),
  approval_granted: ev("managers", "Approval granted: {{target}}", "{{landlordName}} approved your request for {{target}}.", () => linkObj("/dashboard/manager/home", null)),
  approval_declined: ev("managers", "Approval declined: {{target}}", "{{landlordName}} declined your request for {{target}}.", () => linkObj("/dashboard/manager/home", null)),
  exclusive_conflict: ev("managers", "Exclusive manager conflict", "{{managerName}} has an exclusive agreement conflict.", () => linkObj("/dashboard/landlord/managers", null), { priority: "high" }),

  // ---------------- REVIEWS & SCORES ----------------
  review_window_open: ev("reviews", "Leave a review: {{propertyName}}", "Share your experience for {{propertyName}}.", () => linkObj("/dashboard/tenant/home", null)),
  review_received: ev("reviews", "New review published", "A verified review for {{propertyName}} is now visible.", () => linkObj("/dashboard/landlord/home", null)),
  review_reply: ev("reviews", "Reply to your review", "{{actorName}} replied to your review on {{propertyName}}.", () => linkObj("/dashboard/tenant/home", null)),
  review_flagged: ev("reviews", "Flagged review: {{propertyName}}", "A review for {{propertyName}} was flagged for moderation.", () => linkObj("/admin/reviews", null), { adminOnly: true, priority: "high" }),
  review_hidden: ev("reviews", "Review hidden by admin", "A flagged review on {{propertyName}} was hidden.", () => linkObj("/admin/reviews", null)),
  score_updated: ev("system", "Trust score updated", "Your Lodale verification & trust score was updated.", () => linkObj("/dashboard/tenant/profile", null)),

  // ---------------- SAVED SEARCH ----------------
  saved_search_match: ev("properties", "New match: {{propertyName}}", "{{propertyName}} matches your saved search {{searchName}}.", propLink),
  saved_home_price_changed: ev("properties", "Price updated: {{propertyName}}", "Rent for {{propertyName}} updated to {{amountLabel}}.", propLink),
  saved_home_unavailable: ev("properties", "Home unavailable: {{propertyName}}", "Saved listing {{propertyName}} is no longer available.", propLink),
  saved_search_paused: ev("properties", "Saved search paused", "Saved search {{searchName}} was paused.", () => linkObj("/dashboard/tenant/search", null)),

  // ---------------- LISTINGS & PROPERTIES ----------------
  listing_submitted: ev("properties", "Listing submitted: {{propertyName}}", "{{propertyName}} submitted for verification.", propLink),
  listing_auto_approved: ev("properties", "Listing live: {{propertyName}}", "{{propertyName}} passed auto-checks and is now live.", propLink),
  listing_flagged: ev("properties", "Listing in review: {{propertyName}}", "{{propertyName}} flagged for admin review: {{reason}}.", propLink, { priority: "high" }),
  listing_approved: ev("properties", "Listing approved: {{propertyName}}", "{{propertyName}} has been approved and is now live.", propLink, { channels: ["in_app", "email", "sms"] }),
  listing_changes_requested: ev("properties", "Listing edits needed: {{propertyName}}", "Admin requested updates to {{propertyName}}: {{reason}}.", propLink, { priority: "high" }),
  listing_rejected: ev("properties", "Listing rejected: {{propertyName}}", "{{propertyName}} was rejected: {{reason}}.", propLink, { priority: "high" }),
  listing_paused: ev("properties", "Listing paused: {{propertyName}}", "{{propertyName}} was paused and hidden from search.", propLink),
  listing_taken_down: ev("properties", "Listing taken down: {{propertyName}}", "{{propertyName}} removed by admin: {{reason}}.", propLink, { priority: "urgent" }),
  property_archived: ev("properties", "Property archived: {{propertyName}}", "{{propertyName}} has been archived.", propLink),

  // ---------------- ACCOUNT & SECURITY ----------------
  welcome: ev("system", "Welcome to Lodale, {{userName}}", "Your account is ready. Complete verification to unlock all features.", (role) => linkObj(`${roleBase(role)}/home`, null)),
  email_verified: ev("security", "Email verified", "Your email address is now verified on Lodale.", (role) => linkObj(`${roleBase(role)}/profile`, null)),
  phone_verified: ev("security", "Phone verified", "Your phone number is now verified on Lodale.", (role) => linkObj(`${roleBase(role)}/profile`, null)),
  id_verified: ev("security", "Identity verified", "Your NIN identity verification is complete.", (role) => linkObj(`${roleBase(role)}/profile`, null)),
  id_document_submitted: ev("users", "ID document submitted: {{userName}}", "{{userName}} uploaded an ID document for verification.", () => linkObj("/admin/users?tab=verifications", null), { adminOnly: true }),
  id_document_approved: ev("security", "ID document approved", "Your submitted identity document was approved.", (role) => linkObj(`${roleBase(role)}/profile`, null)),
  id_document_rejected: ev("security", "ID document rejected", "Your ID document was rejected: {{reason}}.", (role) => linkObj(`${roleBase(role)}/profile`, null), { priority: "high" }),
  password_changed: ev("security", "Security: Password changed", "Your Lodale password was changed. Reset immediately if not you.", (role) => linkObj(`${roleBase(role)}/settings`, null), { channels: ["in_app", "email", "sms"], priority: "urgent" }),
  new_login: ev("security", "Security: New login detected", "New sign-in to your Lodale account from {{device}}.", (role) => linkObj(`${roleBase(role)}/settings`, null), { channels: ["in_app", "email"], priority: "high" }),
  account_suspended: ev("security", "Account suspended", "Your Lodale account has been suspended. Contact support.", () => linkObj("/login", null), { priority: "urgent" }),
  account_reactivated: ev("security", "Account reactivated", "Your Lodale account is active again.", (role) => linkObj(`${roleBase(role)}/home`, null)),
  name_mismatch_help: ev("users", "Name mismatch review: {{userName}}", "{{userName}} requested manual ID name match help.", () => linkObj("/admin/users?tab=verifications", null), { adminOnly: true }),

  // ---------------- ADMIN ----------------
  id_document_review_needed: ev("users", "ID review needed: {{userName}}", "{{userName}} submitted an alternative ID for review.", () => linkObj("/admin/users?tab=verifications", null), { adminOnly: true }),
  listing_flagged_queue: ev("listings", "Flagged listing: {{propertyName}}", "{{propertyName}} needs manual admin review: {{reason}}.", propLink, { adminOnly: true, priority: "high" }),
  review_flagged_queue: ev("reviews", "Flagged review: {{propertyName}}", "A review on {{propertyName}} was reported for moderation.", () => linkObj("/admin/reviews", null), { adminOnly: true, priority: "high" }),
  support_ticket_new: ev("support", "New support ticket: {{userName}}", "{{userName}} opened a support ticket: {{preview}}", chatLink, { adminOnly: true }),
  support_ticket_urgent: ev("support", "Urgent support: {{userName}}", "Urgent ticket from {{userName}}: {{preview}}", chatLink, { adminOnly: true, priority: "urgent" }),
  support_reply: ev("support", "Support reply", "Lodale Support replied to your ticket: {{preview}}", chatLink, { priority: "high" }),
  refund_needs_second_admin: ev("payments", "Refund needs 2nd admin", "Refund {{amountLabel}} for {{propertyName}} needs second approval.", () => linkObj("/admin/payments", null), { adminOnly: true, priority: "high" }),
  setting_change_needs_approval: ev("system", "Setting change needs approval", "{{actorName}} proposed a platform setting change.", () => linkObj("/admin/settings", null), { adminOnly: true, priority: "high" }),
  platform_service_down: ev("system", "Service alert: {{serviceName}}", "{{serviceName}} integration reported an outage.", () => linkObj("/admin/overview", null), { adminOnly: true, priority: "urgent" }),
};
