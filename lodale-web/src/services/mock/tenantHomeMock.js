import { getDemoStore, saveDemoStore } from "../../lib/demoStore";
import { safeGetItem } from "../../utils/safeStorage";

function currentUserId() {
  try {
    const raw = safeGetItem("session", "lodale_user");
    return raw ? JSON.parse(raw)?.id || "usr-tenant-babajide" : "usr-tenant-babajide";
  } catch {
    return "usr-tenant-babajide";
  }
}

export function getAutopayEnabled() {
  const uid = currentUserId();
  return Boolean(getDemoStore().autopayByUser?.[uid]);
}

export async function setAutopayEnabled(enabled) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.autopayByUser = store.autopayByUser || {};
  store.autopayByUser[uid] = Boolean(enabled);
  saveDemoStore(store);
  return { ok: true, enabled: Boolean(enabled), updatedAt: new Date().toISOString() };
}

export async function requestMoveOut({ leaseId, moveOutDate, reason }) {
  const store = getDemoStore();
  const uid = currentUserId();
  const lease = (store.leases || []).find((l) => l.id === leaseId);
  if (lease) {
    lease.move_out_requested = true;
    lease.move_out_date = moveOutDate;
  }
  store.notifications = [
    {
      id: `notif-${Date.now()}`,
      user_id: lease?.landlord_id || "usr-landlord-deji",
      title: "Move-Out Notice Submitted",
      message: `Move-out requested for ${moveOutDate}${reason ? `: ${reason}` : ""}`,
      type: "lease",
      is_read: false,
      created_at: new Date().toISOString(),
    },
    ...(store.notifications || []),
  ];
  saveDemoStore(store);
  return {
    ok: true,
    leaseId,
    userId: uid,
    moveOutDate,
    reason,
    submittedAt: new Date().toISOString(),
  };
}
