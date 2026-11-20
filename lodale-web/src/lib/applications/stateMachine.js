export const APPLICATION_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "info_requested",
  "shortlisted",
  "approved",
  "offer_sent",
  "offer_accepted",
  "lease_in_progress",
  "awaiting_move_in_payment",
  "ready_for_move_in",
  "active",
  "declined",
  "withdrawn",
  "offer_expired",
  "closed_unit_let",
];

// Normalize legacy statuses to canonical state machine keys
export function normalizeAppStatus(status) {
  const s = String(status || "submitted").toLowerCase();
  if (s === "pending" || s === "screening" || s === "inspection_scheduled") return "submitted";
  if (s === "rejected") return "declined";
  if (s === "leased") return "active";
  return s;
}

export const ALLOWED_TRANSITIONS = {
  draft: ["submitted", "withdrawn"],
  submitted: ["under_review", "info_requested", "shortlisted", "approved", "offer_sent", "declined", "withdrawn", "closed_unit_let"],
  under_review: ["info_requested", "shortlisted", "approved", "offer_sent", "declined", "withdrawn", "closed_unit_let"],
  info_requested: ["under_review", "submitted", "declined", "withdrawn", "closed_unit_let"],
  shortlisted: ["under_review", "info_requested", "approved", "offer_sent", "declined", "withdrawn", "closed_unit_let"],
  approved: ["offer_sent", "offer_accepted", "declined", "withdrawn", "offer_expired", "lease_in_progress"],
  offer_sent: ["offer_accepted", "declined", "withdrawn", "offer_expired", "lease_in_progress"],
  offer_accepted: ["lease_in_progress", "withdrawn"],
  lease_in_progress: ["awaiting_move_in_payment", "withdrawn"],
  awaiting_move_in_payment: ["ready_for_move_in", "withdrawn"],
  ready_for_move_in: ["active", "withdrawn"],
  active: [],
  declined: [],
  withdrawn: [],
  offer_expired: ["submitted"],
  closed_unit_let: [],
};

export function canTransitionApplication(fromStatus, toStatus) {
  const from = normalizeAppStatus(fromStatus);
  const to = normalizeAppStatus(toStatus);
  if (from === to) return true;
  const allowed = ALLOWED_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

export function getStatusLabel(status) {
  const s = normalizeAppStatus(status);
  const map = {
    draft: "Draft",
    submitted: "Submitted",
    under_review: "Under Review",
    info_requested: "Info Requested",
    shortlisted: "Shortlisted",
    approved: "Offer Sent",
    offer_sent: "Offer Sent",
    offer_accepted: "Offer Accepted",
    lease_in_progress: "Lease in Progress",
    awaiting_move_in_payment: "Awaiting Move-In Payment",
    ready_for_move_in: "Ready for Move-In",
    active: "Active Tenancy",
    declined: "Declined",
    withdrawn: "Withdrawn",
    offer_expired: "Offer Expired",
    closed_unit_let: "Unit Let",
  };
  return map[s] || String(status || "Submitted");
}

