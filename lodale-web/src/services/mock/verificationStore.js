const STORE_KEY = "lodale_verification_store_v1";

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeStore(items) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota
  }
}

export async function listVerificationRequests() {
  return readStore();
}

export async function submitVerificationRequest(entry) {
  const item = {
    id: `ver-${Date.now()}`,
    status: "pending",
    createdAt: new Date().toISOString(),
    ...entry,
  };
  writeStore([item, ...readStore()]);
  return item;
}

export async function updateVerificationRequestStatus(id, status, note = "") {
  const next = readStore().map((item) =>
    item.id === id ? { ...item, status, note, reviewedAt: new Date().toISOString() } : item
  );
  writeStore(next);
  return next.find((i) => i.id === id) || null;
}
