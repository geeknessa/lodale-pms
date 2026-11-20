function roleBase(role) {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return "/admin";
  if (r === "manager") return "/dashboard/manager";
  if (r === "tenant") return "/dashboard/tenant";
  return "/dashboard/landlord";
}

function appLink(role, id) {
  const r = String(role || "").toLowerCase();
  if (r === "tenant") return `/dashboard/tenant/applications${id ? `?open=${encodeURIComponent(id)}` : ""}`;
  return `${roleBase(role)}/applications${id ? `?open=${encodeURIComponent(id)}` : ""}`;
}

function leaseLink(role, id) {
  const r = String(role || "").toLowerCase();
  if (r === "tenant") return `/dashboard/tenant/documents${id ? `?open=${encodeURIComponent(id)}` : ""}`;
  return `${roleBase(role)}/documents${id ? `?open=${encodeURIComponent(id)}` : ""}`;
}

function receiptLink(role, id) {
  const r = String(role || "").toLowerCase();
  if (r === "tenant") return `/dashboard/tenant/receipts${id ? `?open=${encodeURIComponent(id)}` : ""}`;
  return `${roleBase(role)}/accounting${id ? `?open=${encodeURIComponent(id)}` : ""}`;
}

export const NOTIFICATION_CATALOG = {
  application_submitted: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "view_applications",
    title: (p) => `New application: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "An applicant"} submitted a rental application${p.unitName ? ` for ${p.unitName}` : ""}.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_info_requested: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "view_applications",
    title: (p) => `More info requested: ${p.propertyName || "Application"}`,
    message: (p) => p.note || "Please provide the requested documents or clarifications to continue your review.",
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_info_updated: {
    category: "applications",
    channels: ["in_app", "email"],
    requiredPermission: "view_applications",
    title: (p) => `Applicant responded: ${p.propertyName || "Application"}`,
    message: (p) => `${p.tenantName || "The applicant"} updated requested items and re-submitted for review.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_shortlisted: {
    category: "applications",
    channels: ["in_app", "email"],
    requiredPermission: "view_applications",
    title: (p) => `Application shortlisted: ${p.propertyName || "Property"}`,
    message: (p) => `Your application${p.unitName ? ` for ${p.unitName}` : ""} has been shortlisted.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_recommended: {
    category: "applications",
    channels: ["in_app", "email"],
    title: (p) => `Manager recommended applicant: ${p.propertyName || "Property"}`,
    message: (p) => `${p.actorName || "Your manager"} recommended ${p.tenantName || "an applicant"} for approval.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_approved_offer: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Offer sent: ${p.propertyName || "Property"}`,
    message: () => `Congratulations! Your application was approved. Review and accept your 72-hour offer.`,
    deepLink: (role, p) =>
      String(role).toLowerCase() === "tenant"
        ? `/dashboard/tenant/applications/${encodeURIComponent(p.applicationId || "")}`
        : appLink(role, p.applicationId),
  },
  application_declined: {
    category: "applications",
    channels: ["in_app", "email"],
    title: (p) => `Application update: ${p.propertyName || "Property"}`,
    message: (p) => p.reason ? `Your application was declined: ${p.reason}` : "Your application was not selected.",
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  application_withdrawn: {
    category: "applications",
    channels: ["in_app", "email"],
    requiredPermission: "view_applications",
    title: (p) => `Application withdrawn: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "The applicant"} withdrew their application.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  viewing_requested: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "view_applications",
    title: (p) => `Viewing requested: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "A prospect"} proposed viewing times${p.unitName ? ` for ${p.unitName}` : ""}.`,
    deepLink: (role, p) => appLink(role, p.applicationId || p.viewingId),
  },
  viewing_confirmed: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Viewing confirmed: ${p.propertyName || "Property"}`,
    message: (p) => `Your inspection slot (${p.slotLabel || "scheduled"}) has been confirmed.`,
    deepLink: (role, p) => appLink(role, p.applicationId || p.viewingId),
  },
  viewing_declined: {
    category: "applications",
    channels: ["in_app", "email"],
    title: (p) => `Viewing update: ${p.propertyName || "Property"}`,
    message: (p) => p.reason || "The proposed viewing slots were declined. Please propose new times.",
    deepLink: (role, p) => appLink(role, p.applicationId || p.viewingId),
  },
  viewing_reminder_24h: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Viewing tomorrow: ${p.propertyName || "Property"}`,
    message: (p) => `Reminder: inspection scheduled for ${p.slotLabel || "tomorrow"}.`,
    deepLink: (role, p) => appLink(role, p.applicationId || p.viewingId),
  },
  viewing_reminder_2h: {
    category: "applications",
    channels: ["in_app", "sms"],
    title: (p) => `Viewing in 2 hours: ${p.propertyName || "Property"}`,
    message: (p) => `Your inspection at ${p.propertyName || "the property"} starts soon (${p.slotLabel || ""}).`,
    deepLink: (role, p) => appLink(role, p.applicationId || p.viewingId),
  },
  guarantor_requested: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: () => `Guarantor verification requested`,
    message: (p) => `${p.tenantName || "An applicant"} nominated ${p.guarantorName || "a guarantor"} for ${p.propertyName || "an application"}.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  guarantor_signed: {
    category: "applications",
    channels: ["in_app", "email"],
    requiredPermission: "view_applications",
    title: (p) => `Guarantor signed: ${p.propertyName || "Application"}`,
    message: (p) => `${p.guarantorName || "The guarantor"} completed verification and signed for ${p.tenantName || "the applicant"}.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  guarantor_reminder_48h: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Guarantor reminder: ${p.propertyName || "Application"}`,
    message: (p) => `${p.guarantorName || "Your guarantor"} has not yet completed verification.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  guarantor_expired: {
    category: "applications",
    channels: ["in_app", "email"],
    title: () => `Guarantor link expired`,
    message: (p) => `The guarantor link for ${p.propertyName || "your application"} expired after 5 days.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  offer_accepted: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "view_applications",
    title: (p) => `Offer accepted: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "The applicant"} accepted the tenancy offer. Lease drafting is ready.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  offer_reminder_48h: {
    category: "applications",
    channels: ["in_app", "email"],
    title: (p) => `Offer reminder (48h left): ${p.propertyName || "Property"}`,
    message: () => "Your tenancy offer expires soon. Review and accept before the deadline.",
    deepLink: (role, p) =>
      String(role).toLowerCase() === "tenant"
        ? `/dashboard/tenant/applications/${encodeURIComponent(p.applicationId || "")}`
        : appLink(role, p.applicationId),
  },
  offer_reminder_12h: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: () => `Urgent: 12 hours left on offer`,
    message: (p) => `Your offer for ${p.propertyName || "this unit"} expires in under 12 hours.`,
    deepLink: (role, p) =>
      String(role).toLowerCase() === "tenant"
        ? `/dashboard/tenant/applications/${encodeURIComponent(p.applicationId || "")}`
        : appLink(role, p.applicationId),
  },
  offer_expired: {
    category: "applications",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Offer expired: ${p.propertyName || "Property"}`,
    message: (p) => `The 72-hour offer for ${p.propertyName || "this unit"} has expired.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  lease_sent: {
    category: "leases",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Lease ready for review: ${p.propertyName || "Property"}`,
    message: (p) => `Lease ${p.versionLabel || "v1"} is ready for your review and signature.`,
    deepLink: (role, p) => leaseLink(role, p.leaseId || p.applicationId),
  },
  lease_changes_requested: {
    category: "leases",
    channels: ["in_app", "email"],
    requiredPermission: "view_applications",
    title: (p) => `Lease changes requested: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "The tenant"} requested edits to ${p.clauseTitle || "a lease clause"}.`,
    deepLink: (role, p) => leaseLink(role, p.leaseId || p.applicationId),
  },
  lease_revised: {
    category: "leases",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Revised lease (${p.versionLabel || "updated"})`,
    message: (p) => `A revised lease agreement for ${p.propertyName || "your unit"} has been uploaded.`,
    deepLink: (role, p) => leaseLink(role, p.leaseId || p.applicationId),
  },
  lease_signed_by_tenant: {
    category: "leases",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "sign_leases",
    title: (p) => `Tenant signed lease: ${p.propertyName || "Property"}`,
    message: (p) => `${p.tenantName || "The tenant"} signed the agreement. Countersignature is required.`,
    deepLink: (role, p) => leaseLink(role, p.leaseId || p.applicationId),
  },
  lease_executed: {
    category: "leases",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Lease executed: ${p.propertyName || "Property"}`,
    message: () => "Both parties have signed. Proceed to move-in payment to unlock keys and handover.",
    deepLink: (role, p) => leaseLink(role, p.leaseId || p.applicationId),
  },
  move_in_invoice_issued: {
    category: "receipts",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Move-in invoice ready: ${p.propertyName || "Property"}`,
    message: (p) => `Your move-in invoice (${p.amountLabel || "due now"}) is ready for payment.`,
    deepLink: (role, p) => receiptLink(role, p.invoiceId),
  },
  move_in_payment_received: {
    category: "receipts",
    channels: ["in_app", "email", "sms"],
    title: () => `Move-in payment confirmed`,
    message: (p) => `${p.tenantName || "Tenant"} paid ${p.amountLabel || "the move-in invoice"} for ${p.propertyName || "the unit"}.`,
    deepLink: (role, p) => receiptLink(role, p.receiptId || p.invoiceId),
  },
  move_in_checklist_ready: {
    category: "leases",
    channels: ["in_app", "email"],
    title: () => `Move-in handover details ready`,
    message: (p) => `Key collection and meter readings for ${p.propertyName || "your unit"} are available.`,
    deepLink: (role, p) => appLink(role, p.applicationId),
  },
  tenancy_started: {
    category: "leases",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Welcome home to ${p.propertyName || "your new unit"}!`,
    message: (p) => `Your tenancy is now active${p.unitName ? ` (${p.unitName})` : ""}.`,
    deepLink: (role, p) => leaseLink(role, p.leaseId),
  },
  maintenance_created: {
    category: "maintenance",
    channels: ["in_app", "email", "sms"],
    requiredPermission: "manage_maintenance",
    title: (p) => `Maintenance request: ${p.title || "New issue"}`,
    message: (p) => `${p.tenantName || "A tenant"} logged an issue at ${p.propertyName || "your property"}.`,
    deepLink: (role, p) => `${roleBase(role)}/maintenance${p.ticketId ? `?open=${encodeURIComponent(p.ticketId)}` : ""}`,
  },
  maintenance_updated: {
    category: "maintenance",
    channels: ["in_app", "email"],
    title: (p) => `Maintenance update: ${p.title || "Ticket"}`,
    message: (p) => p.message || `Status updated to ${p.status || "in progress"}.`,
    deepLink: (role, p) => `${roleBase(role)}/maintenance${p.ticketId ? `?open=${encodeURIComponent(p.ticketId)}` : ""}`,
  },
  chat_message: {
    category: "chat",
    channels: ["in_app"],
    title: (p) => `New message from ${p.senderName || "Contact"}`,
    message: (p) => p.preview || "Sent you a message.",
    deepLink: (role, p) => `${roleBase(role)}/chat${p.threadId ? `?open=${encodeURIComponent(p.threadId)}` : ""}`,
  },
  invoice_overdue: {
    category: "receipts",
    channels: ["in_app", "email", "sms"],
    title: (p) => `Overdue invoice: ${p.propertyName || "Rent"}`,
    message: (p) => `Invoice ${p.invoiceNumber || ""} (${p.amountLabel || ""}) is now overdue.`,
    deepLink: (role, p) => receiptLink(role, p.invoiceId),
  },
};
