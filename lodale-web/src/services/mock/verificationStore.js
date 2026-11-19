import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function listVerificationRequests() {
  return getDemoStore().verifications || [];
}

export async function submitVerificationRequest(entry) {
  const store = getDemoStore();
  const item = {
    id: `ver-${Date.now()}`,
    status: "pending",
    submittedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...entry,
  };
  store.verifications = [item, ...(store.verifications || [])];
  saveDemoStore(store);
  return item;
}

export async function updateVerificationRequestStatus(id, status, note = "") {
  const store = getDemoStore();
  store.verifications = (store.verifications || []).map((item) =>
    item.id === id ? { ...item, status, note, reviewedAt: new Date().toISOString() } : item
  );
  const updated = store.verifications.find((i) => i.id === id) || null;
  if (updated && status === "approved" && updated.userId) {
    const u = (store.users || []).find((usr) => usr.id === updated.userId);
    if (u) {
      u.nin_verified = true;
      u.id_verification_status = "verified";
      u.verification_status = "verified";
    }
  }
  saveDemoStore(store);
  return updated;
}
