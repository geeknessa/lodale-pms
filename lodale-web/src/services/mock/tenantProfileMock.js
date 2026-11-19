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

export function getTenantPassportExtras() {
  const uid = currentUserId();
  return getDemoStore().tenantPassportExtras?.[uid] || {};
}

export async function saveTenantPassportExtras(patch) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.tenantPassportExtras = store.tenantPassportExtras || {};
  const next = { ...(store.tenantPassportExtras[uid] || {}), ...patch, updatedAt: new Date().toISOString() };
  store.tenantPassportExtras[uid] = next;
  saveDemoStore(store);
  return next;
}
