// §7.1 Applications State Machine (authoritative allowed transitions)

export const ALLOWED_APPLICATION_TRANSITIONS = {
  draft: ["submitted", "withdrawn"],
  submitted: ["under_review", "shortlisted", "offer_sent", "rejected", "withdrawn", "closed_unit_let"],
  pending: ["under_review", "shortlisted", "offer_sent", "rejected", "withdrawn", "closed_unit_let"],
  under_review: ["info_requested", "shortlisted", "offer_sent", "rejected", "withdrawn", "closed_unit_let"],
  info_requested: ["under_review", "rejected", "withdrawn", "closed_unit_let"],
  shortlisted: ["offer_sent", "rejected", "withdrawn", "closed_unit_let"],
  offer_sent: ["offer_accepted", "offer_declined", "offer_expired", "offer_withdrawn", "closed_unit_let"],
  approved: ["offer_accepted", "offer_declined", "offer_expired", "offer_withdrawn", "closed_unit_let"],
  offer_accepted: ["lease_in_progress", "awaiting_move_in_payment", "closed_unit_let"],
  lease_in_progress: ["awaiting_move_in_payment", "closed_unit_let"],
  awaiting_move_in_payment: ["ready_for_move_in", "closed_unit_let"],
  ready_for_move_in: ["active", "closed_unit_let"],
  active: [],
  rejected: [],
  offer_declined: [],
  offer_expired: [],
  offer_withdrawn: [],
  withdrawn: [],
  closed_unit_let: [],
};

export function normalizeAppStatus(status) {
  const s = String(status || "").toLowerCase();
  if (s === "pending") return "submitted";
  if (s === "approved") return "offer_sent";
  if (s === "declined") return "offer_declined";
  return s;
}

export function canTransitionApplication(fromStatus, toStatus) {
  const from = String(fromStatus || "").toLowerCase();
  const to = String(toStatus || "").toLowerCase();
  const allowed = ALLOWED_APPLICATION_TRANSITIONS[from] || ALLOWED_APPLICATION_TRANSITIONS[normalizeAppStatus(from)] || [];
  return allowed.includes(to);
}

export function assertApplicationTransition(fromStatus, toStatus) {
  if (!canTransitionApplication(fromStatus, toStatus)) {
    const err = new Error(`Invalid application state transition from '${fromStatus}' to '${toStatus}'.`);
    err.statusCode = 409;
    err.code = "INVALID_STATE";
    throw err;
  }
}

export async function recordApplicationEvent(tx, applicationId, actorId, type, data = {}) {
  await tx.query(
    `INSERT INTO application_events (application_id, actor_id, type, data)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [applicationId, actorId || null, type, JSON.stringify(data || {})]
  );
}

export async function enqueueScheduledJob(tx, { type, entityType, entityId, dueAt, payload = {} }) {
  await tx.query(
    `INSERT INTO scheduled_jobs (type, entity_type, entity_id, due_at, status, payload)
     VALUES ($1, $2, $3, $4, 'pending', $5::jsonb)`,
    [type, entityType, String(entityId), dueAt, JSON.stringify(payload)]
  );
}
