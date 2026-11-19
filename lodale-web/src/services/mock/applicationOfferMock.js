const DRAFTS_KEY = "lodale_tenant_app_drafts_v1";

export function listApplicationDrafts() {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveApplicationDraft(draft) {
  const list = listApplicationDrafts();
  const id = draft.id || `draft-${Date.now()}`;
  const item = { ...draft, id, updatedAt: new Date().toISOString() };
  const idx = list.findIndex((d) => d.id === id);
  const next = idx >= 0 ? list.map((d) => (d.id === id ? item : d)) : [item, ...list];
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return item;
}

export function removeApplicationDraft(id) {
  const next = listApplicationDrafts().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function getOfferCountdownLabel(app) {
  const base = app?.approved_at || app?.updated_at || app?.created_at;
  if (!base) return "72h left to accept";
  const deadline = new Date(base).getTime() + 72 * 3600000;
  const leftHrs = Math.max(0, Math.floor((deadline - Date.now()) / 3600000));
  return leftHrs > 0 ? `${leftHrs}h left to accept` : "Offer window expired";
}
