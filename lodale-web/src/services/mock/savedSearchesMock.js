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

export async function listSavedSearches() {
  const uid = currentUserId();
  const list = getDemoStore().savedSearchesByUser?.[uid] || [];
  const now = Date.now();
  return list.map((s) => {
    const lastActivity = new Date(s.lastActivityAt || s.createdAt || now).getTime();
    const inactiveDays = (now - lastActivity) / 86400000;
    if (inactiveDays >= 60 && !s.paused) {
      return { ...s, paused: true, autoPausedReason: "Paused after 60 days of inactivity." };
    }
    return s;
  });
}

export async function saveSearchConfig(payload) {
  const store = getDemoStore();
  const uid = currentUserId();
  const current = store.savedSearchesByUser?.[uid] || [];
  if (!payload.id && current.length >= 10) {
    throw new Error("You can save up to 10 searches. Delete an old search first.");
  }
  store.savedSearchesByUser = store.savedSearchesByUser || {};
  if (payload.id) {
    store.savedSearchesByUser[uid] = current.map((s) =>
      s.id === payload.id ? { ...s, ...payload, lastActivityAt: new Date().toISOString() } : s
    );
    saveDemoStore(store);
    return store.savedSearchesByUser[uid].find((s) => s.id === payload.id);
  }
  const item = {
    id: `srch-${Date.now()}`,
    ...payload,
    alertsEnabled: payload.alertsEnabled ?? true,
    paused: false,
    newMatchCount: payload.newMatchCount ?? 0,
    createdAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
  };
  store.savedSearchesByUser[uid] = [item, ...current];
  saveDemoStore(store);
  return item;
}

export async function deleteSavedSearch(id) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.savedSearchesByUser = store.savedSearchesByUser || {};
  store.savedSearchesByUser[uid] = (store.savedSearchesByUser[uid] || []).filter((s) => s.id !== id);
  saveDemoStore(store);
  return { ok: true, id };
}

export function getSavedPropertyMeta() {
  return getDemoStore().savedPropertyMeta || {};
}

export function setSavedPropertyMeta(propertyId, patch) {
  const store = getDemoStore();
  const prev = store.savedPropertyMeta || {};
  store.savedPropertyMeta = { ...prev, [propertyId]: { ...(prev[propertyId] || {}), ...patch } };
  saveDemoStore(store);
  return store.savedPropertyMeta;
}
