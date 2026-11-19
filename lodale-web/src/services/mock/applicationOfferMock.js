import { getDemoStore, saveDemoStore } from "../../lib/demoStore";
import { safeGetItem } from "../../utils/safeStorage";

function currentUserId() {
  try {
    const raw = safeGetItem("session", "lodale_user");
    return raw ? JSON.parse(raw)?.id || "usr-tenant-tunde" : "usr-tenant-tunde";
  } catch {
    return "usr-tenant-tunde";
  }
}

export function listApplicationDrafts() {
  const uid = currentUserId();
  return (getDemoStore().applicationDrafts || []).filter((d) => !d.tenant_id || d.tenant_id === uid);
}

export function saveApplicationDraft(draft) {
  const store = getDemoStore();
  const uid = currentUserId();
  const list = store.applicationDrafts || [];
  const id = draft.id || `draft-${Date.now()}`;
  const item = { ...draft, id, tenant_id: draft.tenant_id || uid, updatedAt: new Date().toISOString() };
  const idx = list.findIndex((d) => d.id === id);
  store.applicationDrafts = idx >= 0 ? list.map((d) => (d.id === id ? item : d)) : [item, ...list];
  saveDemoStore(store);
  return item;
}

export function removeApplicationDraft(id) {
  const store = getDemoStore();
  store.applicationDrafts = (store.applicationDrafts || []).filter((d) => d.id !== id);
  saveDemoStore(store);
}

export function getOfferCountdownLabel(app) {
  const base = app?.approved_at || app?.updated_at || app?.created_at;
  if (!base) return "72h left to accept";
  const deadline = new Date(base).getTime() + 72 * 3600000;
  const leftHrs = Math.max(0, Math.floor((deadline - Date.now()) / 3600000));
  return leftHrs > 0 ? `${leftHrs}h left to accept` : "Offer window expired";
}
