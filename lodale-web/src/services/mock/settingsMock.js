import { getDemoStore, saveDemoStore } from "../../lib/demoStore";
import { safeGetItem } from "../../utils/safeStorage";

function currentUserId() {
  try {
    const raw = safeGetItem("session", "lodale_user");
    return raw ? JSON.parse(raw)?.id || "usr-landlord-deji" : "usr-landlord-deji";
  } catch {
    return "usr-landlord-deji";
  }
}

export async function getLandlordSettingsExtras() {
  const uid = currentUserId();
  return getDemoStore().landlordSettings?.[uid] || {};
}

export async function saveLandlordSettingsSection(section, data) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.landlordSettings = store.landlordSettings || {};
  const prev = store.landlordSettings[uid] || {};
  store.landlordSettings[uid] = { ...prev, [section]: data, updatedAt: new Date().toISOString() };
  saveDemoStore(store);
  return { ok: true, section, data };
}

export async function requestNameCorrection({ currentName, requestedName, reason }) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.verifications = [
    {
      id: `ver-${Date.now()}`,
      userId: uid,
      userName: currentName,
      type: "name_correction",
      currentName,
      requestedName,
      reason,
      status: "pending",
      submittedAt: new Date().toISOString(),
    },
    ...(store.verifications || []),
  ];
  saveDemoStore(store);
  return {
    ok: true,
    currentName,
    requestedName,
    reason,
    submittedAt: new Date().toISOString(),
  };
}
