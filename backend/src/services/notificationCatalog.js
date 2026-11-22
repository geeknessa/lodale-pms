// Authoritative Section 9 Notification Catalog (All Events)
// Every event specifies: key, category, kind (action|update), priority (normal|high|urgent),
// channels, dedupeWindowMinutes, link, titleTemplate (<=60 chars), bodyTemplate (<=140 chars).

export const NOTIFICATION_CATALOG = {
  // --- Viewings ---
  viewing_requested: {
    category: "applications", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Viewing requested for {{property}}",
    bodyTemplate: "{{actor}} requested a viewing at {{property}}.",
  },
  viewing_changed: {
    category: "applications", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Viewing time updated for {{property}}",
    bodyTemplate: "{{actor}} updated the viewing schedule for {{property}}.",
  },
  viewing_confirmed: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Viewing confirmed for {{property}}",
    bodyTemplate: "Your viewing at {{property}} is confirmed for {{slot}}.",
  },
  viewing_reminder: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Upcoming viewing at {{property}}",
    bodyTemplate: "Reminder: viewing at {{property}} starts in {{when}}.",
  },

  // --- Applications ---
  application_submitted: {
    category: "applications", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/applications",
    titleTemplate: "New application for {{property}}",
    bodyTemplate: "{{actor}} applied for {{unit}} at {{property}}.",
  },
  application_under_review: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Application under review",
    bodyTemplate: "Your application for {{property}} is now being reviewed.",
  },
  info_requested: {
    category: "applications", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/applications",
    titleTemplate: "More info requested for {{property}}",
    bodyTemplate: "{{actor}} requested additional details for your {{property}} application.",
  },
  info_provided: {
    category: "applications", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Applicant responded for {{property}}",
    bodyTemplate: "{{actor}} provided the requested information for {{property}}.",
  },
  recommendation_made: {
    category: "applications", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Manager recommended an applicant",
    bodyTemplate: "{{actor}} recommended {{tenant}} for {{unit}} at {{property}}.",
  },
  recommendation_decided: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 10,
    link: "/dashboard/manager/applications",
    titleTemplate: "Recommendation {{decision}}",
    bodyTemplate: "{{actor}} {{decision}} your recommendation for {{property}}.",
  },
  offer_sent: {
    category: "applications", kind: "action", priority: "high", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 5,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Rental offer for {{property}}",
    bodyTemplate: "You received a 72-hour rental offer for {{unit}} at {{property}}.",
  },
  offer_reminder: {
    category: "applications", kind: "action", priority: "high", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Offer expires in {{hoursLeft}}h",
    bodyTemplate: "Respond to your rental offer for {{property}} before it expires.",
  },
  offer_extended: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Offer extended by 24 hours",
    bodyTemplate: "{{actor}} extended your offer window for {{property}}.",
  },
  offer_withdrawn: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Offer withdrawn for {{property}}",
    bodyTemplate: "The rental offer for {{property}} was withdrawn.",
  },
  application_rejected: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Application update for {{property}}",
    bodyTemplate: "Your application for {{property}} was not selected.",
  },
  offer_accepted: {
    category: "applications", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Offer accepted for {{property}}",
    bodyTemplate: "{{actor}} accepted your offer for {{unit}} at {{property}}.",
  },
  offer_declined: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Offer declined for {{property}}",
    bodyTemplate: "{{actor}} declined the offer for {{unit}} at {{property}}.",
  },
  application_withdrawn: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Application withdrawn",
    bodyTemplate: "{{actor}} withdrew their application for {{property}}.",
  },
  offer_expired: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Rental offer expired",
    bodyTemplate: "The offer for {{unit}} at {{property}} expired.",
  },
  unit_no_longer_available: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Unit no longer available",
    bodyTemplate: "{{unit}} at {{property}} has been let to another applicant.",
  },

  // --- Guarantor ---
  guarantor_invited: {
    category: "applications", kind: "update", priority: "normal", channels: ["email", "sms"], dedupeWindowMinutes: 60,
    link: "/guarantor",
    titleTemplate: "Guarantor request from {{tenant}}",
    bodyTemplate: "{{tenant}} listed you as guarantor for {{property}} on Lodale.",
  },
  guarantor_reminder: {
    category: "applications", kind: "update", priority: "normal", channels: ["email", "sms"], dedupeWindowMinutes: 60,
    link: "/guarantor",
    titleTemplate: "Reminder: Guarantor confirmation",
    bodyTemplate: "Please confirm your guarantor details for {{tenant}} at {{property}}.",
  },
  guarantor_confirmed: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/applications",
    titleTemplate: "Guarantor confirmed for {{property}}",
    bodyTemplate: "{{guarantor}} confirmed guarantor status for {{tenant}}.",
  },
  guarantor_expired: {
    category: "applications", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/applications",
    titleTemplate: "Guarantor link expired",
    bodyTemplate: "The guarantor confirmation link for {{property}} expired.",
  },

  // --- Leases ---
  lease_sent: {
    category: "documents", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Tenancy agreement ready to review",
    bodyTemplate: "Review and sign your tenancy agreement for {{property}}.",
  },
  lease_revised: {
    category: "documents", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Agreement revised for {{property}}",
    bodyTemplate: "{{actor}} uploaded a revised agreement for {{property}}.",
  },
  lease_changes_requested: {
    category: "documents", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/documents",
    titleTemplate: "Lease changes requested",
    bodyTemplate: "{{actor}} requested changes on the agreement for {{property}}.",
  },
  lease_signed_by_tenant: {
    category: "documents", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/documents",
    titleTemplate: "Lease signed — countersign needed",
    bodyTemplate: "{{actor}} signed the lease for {{property}}. Countersign to lock.",
  },
  lease_fully_signed: {
    category: "documents", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease fully executed for {{property}}",
    bodyTemplate: "Both parties signed the tenancy agreement for {{property}}.",
  },
  addendum_proposed: {
    category: "documents", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease addendum proposed",
    bodyTemplate: "{{actor}} proposed an addendum for {{property}}.",
  },
  addendum_executed: {
    category: "documents", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease addendum executed",
    bodyTemplate: "The lease addendum for {{property}} is now fully signed.",
  },
  lease_expiring_90d: {
    category: "documents", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease ends in 90 days",
    bodyTemplate: "Your lease for {{property}} ends on {{endDate}}.",
  },
  lease_expiring_30d: {
    category: "documents", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease ends in 30 days",
    bodyTemplate: "Your lease for {{property}} ends on {{endDate}}.",
  },
  lease_terminated: {
    category: "documents", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Lease terminated for {{property}}",
    bodyTemplate: "The lease for {{property}} has been terminated.",
  },
  lease_renewal_requested: {
    category: "documents", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/landlord/documents",
    titleTemplate: "Lease renewal requested",
    bodyTemplate: "{{actor}} requested a lease renewal for {{property}}.",
  },

  // --- Tenancy ---
  move_in_checklist_ready: {
    category: "documents", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 30,
    link: "/dashboard/tenant/documents",
    titleTemplate: "Move-in checklist ready",
    bodyTemplate: "Review and confirm the move-in checklist for {{property}}.",
  },
  move_in_checklist_confirmed: {
    category: "documents", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 30,
    link: "/dashboard/landlord/documents",
    titleTemplate: "Move-in checklist confirmed",
    bodyTemplate: "{{actor}} confirmed the move-in checklist for {{property}}.",
  },
  tenancy_starting_soon: {
    category: "documents", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/home",
    titleTemplate: "Tenancy starts soon at {{property}}",
    bodyTemplate: "Your tenancy at {{property}} begins on {{startDate}}.",
  },
  tenancy_started: {
    category: "documents", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/home",
    titleTemplate: "Welcome home to {{property}}",
    bodyTemplate: "Your tenancy for {{unit}} at {{property}} is now active.",
  },
  move_out_requested: {
    category: "tenants", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 30,
    link: "/dashboard/landlord/tenants",
    titleTemplate: "Move-out requested at {{property}}",
    bodyTemplate: "{{actor}} requested move-out for {{unit}} at {{property}}.",
  },
  deposit_return_ready: {
    category: "finance", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 30,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Caution deposit settlement ready",
    bodyTemplate: "Deposit settlement for {{property}} is ready to review.",
  },

  // --- Money / Billing / Payments ---
  invoice_issued: {
    category: "payments", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "New invoice {{invoiceNumber}}",
    bodyTemplate: "Invoice {{invoiceNumber}} ({{amount}}) for {{property}} is ready to pay.",
  },
  invoice_due_7d: {
    category: "payments", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Rent due in 7 days",
    bodyTemplate: "Invoice {{invoiceNumber}} for {{property}} is due in 7 days.",
  },
  invoice_due_1d: {
    category: "payments", kind: "action", priority: "high", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Rent due tomorrow",
    bodyTemplate: "Invoice {{invoiceNumber}} for {{property}} is due tomorrow.",
  },
  invoice_due_today: {
    category: "payments", kind: "action", priority: "high", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Rent due today",
    bodyTemplate: "Invoice {{invoiceNumber}} for {{property}} is due today.",
  },
  invoice_overdue: {
    category: "payments", kind: "action", priority: "urgent", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Overdue invoice {{invoiceNumber}}",
    bodyTemplate: "Invoice {{invoiceNumber}} for {{property}} is overdue.",
  },
  late_fee_added: {
    category: "payments", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Late fee added to {{invoiceNumber}}",
    bodyTemplate: "A late fee of {{amount}} was added to {{invoiceNumber}}.",
  },
  invoice_voided: {
    category: "payments", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Invoice {{invoiceNumber}} voided",
    bodyTemplate: "Invoice {{invoiceNumber}} for {{property}} was voided.",
  },
  receipt_issued: {
    category: "payments", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Receipt {{receiptNumber}} issued",
    bodyTemplate: "Payment of {{amount}} confirmed for {{property}}.",
  },
  payment_failed: {
    category: "payments", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Payment failed for {{property}}",
    bodyTemplate: "Your payment attempt did not succeed. Please try again.",
  },
  payment_succeeded: {
    category: "payments", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/finance/receipts",
    titleTemplate: "Payment received for {{property}}",
    bodyTemplate: "{{summary}}",
  },
  payment_needs_review: {
    category: "payments", kind: "action", priority: "urgent", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/payments",
    titleTemplate: "Payment flagged for review",
    bodyTemplate: "Payment {{reference}} needs admin review: {{reason}}.",
  },
  refund_requested: {
    category: "payments", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/payments",
    titleTemplate: "Refund awaiting 2nd-admin approval",
    bodyTemplate: "{{actor}} requested a refund of {{amount}} on {{reference}}.",
  },
  invoice_disputed: {
    category: "payments", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/finance/receipts",
    titleTemplate: "Invoice {{invoiceNumber}} disputed",
    bodyTemplate: "{{actor}} disputed invoice {{invoiceNumber}} for {{property}}.",
  },
  dispute_resolved: {
    category: "payments", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Dispute resolved",
    bodyTemplate: "The billing dispute for {{property}} has been resolved.",
  },
  refund_processed: {
    category: "payments", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/receipts",
    titleTemplate: "Refund processed ({{amount}})",
    bodyTemplate: "A refund of {{amount}} has been processed for {{property}}.",
  },
  payout_account_changed: {
    category: "security", kind: "update", priority: "urgent", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/settings",
    titleTemplate: "Payout bank account updated",
    bodyTemplate: "Your payout account ending in {{last4}} was updated.",
  },

  // --- Maintenance ---
  request_created: {
    category: "maintenance", kind: "action", priority: "high", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 5,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "New repair: {{title}}",
    bodyTemplate: "{{actor}} reported {{title}} at {{property}}.",
  },
  request_reopened: {
    category: "maintenance", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "Repair reopened: {{title}}",
    bodyTemplate: "{{actor}} reopened {{title}} at {{property}}.",
  },
  cost_approval_needed: {
    category: "maintenance", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "Repair cost approval needed",
    bodyTemplate: "{{actor}} requested approval of {{amount}} for {{title}} at {{property}}.",
  },
  recurring_service_due: {
    category: "maintenance", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "Recurring service due: {{service}}",
    bodyTemplate: "{{service}} maintenance is due at {{property}}.",
  },
  request_acknowledged: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/maintenance",
    titleTemplate: "Repair acknowledged: {{title}}",
    bodyTemplate: "{{actor}} acknowledged your request at {{property}}.",
  },
  request_assigned: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/maintenance",
    titleTemplate: "Technician assigned: {{title}}",
    bodyTemplate: "{{vendor}} was assigned to {{title}} at {{property}}.",
  },
  request_status_changed: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/maintenance",
    titleTemplate: "Repair updated: {{status}}",
    bodyTemplate: "{{title}} at {{property}} is now {{status}}.",
  },
  request_comment: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 5,
    link: "/dashboard/tenant/maintenance",
    titleTemplate: "New comment on {{title}}",
    bodyTemplate: "{{actor}} commented on {{title}} at {{property}}.",
  },
  request_resolved: {
    category: "maintenance", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/maintenance",
    titleTemplate: "Confirm repair: {{title}}",
    bodyTemplate: "{{actor}} marked {{title}} resolved. Confirm or reopen within 7 days.",
  },
  request_confirmed: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "Repair confirmed: {{title}}",
    bodyTemplate: "{{actor}} confirmed {{title}} at {{property}} is fixed.",
  },
  request_auto_closed: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 60,
    link: "/dashboard/landlord/maintenance",
    titleTemplate: "Repair auto-closed: {{title}}",
    bodyTemplate: "{{title}} at {{property}} closed after 7 days.",
  },
  cost_approval_decided: {
    category: "maintenance", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/manager/maintenance",
    titleTemplate: "Repair cost {{decision}}",
    bodyTemplate: "{{actor}} {{decision}} the cost request for {{title}}.",
  },

  // --- Chat ---
  message_received: {
    category: "chat", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/chat",
    titleTemplate: "New message from {{actor}}",
    bodyTemplate: "{{actor}} sent you a message about {{property}}.",
  },
  landlord_added_to_thread: {
    category: "chat", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/chat",
    titleTemplate: "Added to chat for {{property}}",
    bodyTemplate: "{{actor}} added you to a conversation about {{property}}.",
  },
  thread_reported: {
    category: "support", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/support",
    titleTemplate: "Chat message reported",
    bodyTemplate: "{{actor}} reported a chat thread for admin review.",
  },

  // --- Managers ---
  manager_invited: {
    category: "managers", kind: "update", priority: "normal", channels: ["email", "sms"], dedupeWindowMinutes: 60,
    link: "/invite",
    titleTemplate: "Property manager invitation",
    bodyTemplate: "{{actor}} invited you to manage properties on Lodale.",
  },
  manager_accepted: {
    category: "managers", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/managers",
    titleTemplate: "Manager invitation accepted",
    bodyTemplate: "{{actor}} accepted your property manager invitation.",
  },
  manager_declined: {
    category: "managers", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/managers",
    titleTemplate: "Manager invitation declined",
    bodyTemplate: "{{actor}} declined your property manager invitation.",
  },
  approval_requested: {
    category: "managers", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/managers",
    titleTemplate: "Manager approval requested",
    bodyTemplate: "{{actor}} requested permission ({{permKey}}) for {{property}}.",
  },
  approval_decided: {
    category: "managers", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/manager/home",
    titleTemplate: "Approval request {{decision}}",
    bodyTemplate: "{{actor}} {{decision}} your {{permKey}} request.",
  },
  permission_changed: {
    category: "managers", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/manager/home",
    titleTemplate: "Manager permissions updated",
    bodyTemplate: "{{actor}} updated your property management permissions.",
  },
  manager_suspended: {
    category: "managers", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/manager/home",
    titleTemplate: "Manager access suspended",
    bodyTemplate: "{{actor}} suspended your manager access.",
  },
  manager_removed: {
    category: "managers", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/manager/home",
    titleTemplate: "Manager access removed",
    bodyTemplate: "{{actor}} removed your manager link.",
  },

  // --- Reviews ---
  review_window_open: {
    category: "reviews", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/profile",
    titleTemplate: "Leave a review for {{property}}",
    bodyTemplate: "Your tenancy at {{property}} ended. Share your review.",
  },
  review_published: {
    category: "reviews", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/landlord/profile",
    titleTemplate: "Tenancy review published",
    bodyTemplate: "A review for your tenancy at {{property}} is now visible.",
  },
  review_reply: {
    category: "reviews", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 30,
    link: "/dashboard/tenant/profile",
    titleTemplate: "Reply to your review",
    bodyTemplate: "{{actor}} replied to your review for {{property}}.",
  },
  review_hidden: {
    category: "reviews", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 30,
    link: "/dashboard/landlord/profile",
    titleTemplate: "Review moderated",
    bodyTemplate: "A review for {{property}} was hidden following moderation.",
  },
  score_updated: {
    category: "reviews", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/profile",
    titleTemplate: "Your Lodale score updated",
    bodyTemplate: "Your trust score was recalculated based on recent activity.",
  },
  review_flagged: {
    category: "reviews", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/reviews",
    titleTemplate: "Review flagged for moderation",
    bodyTemplate: "{{actor}} flagged a review for {{property}}.",
  },

  // --- Search ---
  saved_search_match: {
    category: "search", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/search",
    titleTemplate: "New match for {{searchName}}",
    bodyTemplate: "{{property}} matches your saved search {{searchName}}.",
  },
  saved_home_price_changed: {
    category: "search", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/search",
    titleTemplate: "Price changed on {{property}}",
    bodyTemplate: "{{property}} updated its rent to {{amount}}.",
  },
  saved_home_unavailable: {
    category: "search", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 60,
    link: "/dashboard/tenant/search",
    titleTemplate: "Saved home no longer available",
    bodyTemplate: "{{property}} is no longer available to rent.",
  },
  saved_search_paused: {
    category: "search", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/search",
    titleTemplate: "Saved search paused",
    bodyTemplate: "Your saved search {{searchName}} was paused after 60 days.",
  },

  // --- Listings ---
  listing_submitted: {
    category: "listings", kind: "update", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing submitted: {{property}}",
    bodyTemplate: "{{property}} was submitted for automatic screening.",
  },
  listing_auto_approved: {
    category: "listings", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing is live: {{property}}",
    bodyTemplate: "{{property}} passed screening and is now live.",
  },
  listing_flagged: {
    category: "listings", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/listings",
    titleTemplate: "Listing in review: {{property}}",
    bodyTemplate: "{{property}} requires review before going live.",
  },
  listing_approved: {
    category: "listings", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing approved: {{property}}",
    bodyTemplate: "{{property}} was approved and is now live.",
  },
  listing_changes_requested: {
    category: "listings", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Changes needed: {{property}}",
    bodyTemplate: "Admin requested updates on {{property}}: {{reason}}.",
  },
  listing_rejected: {
    category: "listings", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing rejected: {{property}}",
    bodyTemplate: "{{property}} was rejected: {{reason}}.",
  },
  listing_paused: {
    category: "listings", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing paused: {{property}}",
    bodyTemplate: "{{property}} has been paused.",
  },
  listing_taken_down: {
    category: "listings", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/landlord/properties",
    titleTemplate: "Listing taken down: {{property}}",
    bodyTemplate: "{{property}} was taken down: {{reason}}.",
  },

  // --- Account & Security ---
  welcome: {
    category: "system", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 1440,
    link: "/dashboard/tenant/home",
    titleTemplate: "Welcome to Lodale",
    bodyTemplate: "Your verified Lodale account is ready.",
  },
  id_document_submitted: {
    category: "users", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/users",
    titleTemplate: "Alternative ID awaiting review",
    bodyTemplate: "{{actor}} submitted an alternative ID document for review.",
  },
  id_document_approved: {
    category: "security", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/home",
    titleTemplate: "Identity verified",
    bodyTemplate: "Your identity document was approved. All features are unlocked.",
  },
  id_document_rejected: {
    category: "security", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/settings",
    titleTemplate: "Identity document rejected",
    bodyTemplate: "Your document could not be approved: {{reason}}.",
  },
  account_suspended: {
    category: "security", kind: "update", priority: "urgent", channels: ["email"], dedupeWindowMinutes: 15,
    link: "/login",
    titleTemplate: "Account suspended",
    bodyTemplate: "Your Lodale account has been suspended: {{reason}}.",
  },
  account_reactivated: {
    category: "security", kind: "update", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/login",
    titleTemplate: "Account reactivated",
    bodyTemplate: "Your Lodale account is active again.",
  },
  password_changed: {
    category: "security", kind: "update", priority: "urgent", channels: ["in_app", "email"], dedupeWindowMinutes: 5,
    link: "/dashboard/tenant/settings",
    titleTemplate: "Password changed",
    bodyTemplate: "Your Lodale password was updated and other sessions signed out.",
  },
  new_login: {
    category: "security", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/dashboard/tenant/settings",
    titleTemplate: "New sign-in to your account",
    bodyTemplate: "A new sign-in was recorded on your Lodale account.",
  },

  // --- Admin ---
  support_ticket_new: {
    category: "support", kind: "action", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/admin/support",
    titleTemplate: "New support ticket from {{actor}}",
    bodyTemplate: "{{subject}}",
  },
  support_ticket_urgent: {
    category: "support", kind: "action", priority: "urgent", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 5,
    link: "/admin/support",
    titleTemplate: "Urgent support ticket",
    bodyTemplate: "{{actor}} opened an urgent ticket: {{subject}}.",
  },
  support_reply_from_user: {
    category: "support", kind: "action", priority: "normal", channels: ["in_app"], dedupeWindowMinutes: 10,
    link: "/admin/support",
    titleTemplate: "Support reply from {{actor}}",
    bodyTemplate: "{{actor}} replied on ticket {{subject}}.",
  },
  support_reply_from_admin: {
    category: "support", kind: "update", priority: "normal", channels: ["in_app", "email"], dedupeWindowMinutes: 10,
    link: "/dashboard/tenant/chat",
    titleTemplate: "Lodale Support replied",
    bodyTemplate: "Support replied to your ticket: {{subject}}.",
  },
  setting_change_needs_approval: {
    category: "system", kind: "action", priority: "high", channels: ["in_app", "email"], dedupeWindowMinutes: 15,
    link: "/admin/settings",
    titleTemplate: "Setting change needs 2nd admin",
    bodyTemplate: "{{actor}} proposed updating {{settingKey}}. Approve or reject.",
  },
  platform_service_down: {
    category: "system", kind: "action", priority: "urgent", channels: ["in_app", "email", "sms"], dedupeWindowMinutes: 30,
    link: "/admin/overview",
    titleTemplate: "Platform service degraded",
    bodyTemplate: "{{service}} health check failed.",
  },
};

export function renderNotificationTemplate(template, vars = {}, { strict = false, maxLen = 140, fallback = "Account update on Lodale." } = {}) {
  const src = String(template || "");
  let missing = false;
  const rendered = src.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key];
    if (val === undefined || val === null || String(val).trim() === "") {
      missing = true;
      if (strict) throw new Error(`Missing template variable: {{${key}}}`);
      return "";
    }
    return String(val);
  });
  let cleaned = rendered.replace(/\s{2,}/g, " ").replace(/\s+([.,:])/g, "$1").trim();
  if ((missing && !strict && (!cleaned || cleaned.includes("undefined"))) || cleaned.includes("{{")) {
    cleaned = fallback;
  }
  if (cleaned.length > maxLen) {
    cleaned = `${cleaned.slice(0, maxLen - 1)}…`;
  }
  return cleaned;
}

export function renderCatalogEvent(eventKey, vars = {}, { strict = false } = {}) {
  const def = NOTIFICATION_CATALOG[eventKey];
  if (!def) {
    if (strict) throw new Error(`Unknown notification eventKey: ${eventKey}`);
    return null;
  }
  return {
    ...def,
    eventKey,
    title: renderNotificationTemplate(def.titleTemplate, vars, { strict, maxLen: 60, fallback: "Lodale update" }),
    body: renderNotificationTemplate(def.bodyTemplate, vars, { strict, maxLen: 140, fallback: "You have a new update on Lodale." }),
  };
}

export function isLagosQuietHours(nowDate = new Date(), startHHMM = "21:00", endHHMM = "07:00") {
  // Africa/Lagos is UTC+1 year-round (no DST)
  const lagosMs = nowDate.getTime() + 60 * 60 * 1000;
  const d = new Date(lagosMs);
  const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
  const [sh, sm] = String(startHHMM || "21:00").split(":").map(Number);
  const [eh, em] = String(endHHMM || "07:00").split(":").map(Number);
  const startM = sh * 60 + (sm || 0);
  const endM = eh * 60 + (em || 0);
  if (startM > endM) return mins >= startM || mins < endM;
  return mins >= startM && mins < endM;
}
