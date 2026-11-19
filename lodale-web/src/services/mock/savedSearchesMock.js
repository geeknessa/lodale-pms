const SEARCHES_KEY = "lodale_saved_searches_v1";
const SAVED_NOTES_KEY = "lodale_saved_property_notes_v1";

function readSearches() {
  try {
    const raw = localStorage.getItem(SEARCHES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeSearches(list) {
  try {
    localStorage.setItem(SEARCHES_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export async function listSavedSearches() {
  const now = Date.now();
  return readSearches().map((s) => {
    const lastActivity = new Date(s.lastActivityAt || s.createdAt || now).getTime();
    const inactiveDays = (now - lastActivity) / 86400000;
    if (inactiveDays >= 60 && !s.paused) {
      return { ...s, paused: true, autoPausedReason: "Paused after 60 days of inactivity." };
    }
    return s;
  });
}

export async function saveSearchConfig(payload) {
  const current = readSearches();
  if (!payload.id && current.length >= 10) {
    throw new Error("You can save up to 10 searches. Delete an old search first.");
  }
  if (payload.id) {
    const next = current.map((s) =>
      s.id === payload.id ? { ...s, ...payload, lastActivityAt: new Date().toISOString() } : s
    );
    writeSearches(next);
    return next.find((s) => s.id === payload.id);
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
  writeSearches([item, ...current]);
  return item;
}

export async function deleteSavedSearch(id) {
  writeSearches(readSearches().filter((s) => s.id !== id));
  return { ok: true, id };
}

export function getSavedPropertyMeta() {
  try {
    const raw = localStorage.getItem(SAVED_NOTES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setSavedPropertyMeta(propertyId, patch) {
  const prev = getSavedPropertyMeta();
  const next = { ...prev, [propertyId]: { ...(prev[propertyId] || {}), ...patch } };
  try {
    localStorage.setItem(SAVED_NOTES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
