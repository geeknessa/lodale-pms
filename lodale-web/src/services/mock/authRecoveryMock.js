import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function requestPasswordReset(email) {
  const store = getDemoStore();
  const normalized = String(email || "").trim().toLowerCase();
  const exists = (store.users || []).some((u) => String(u.email || "").toLowerCase() === normalized);
  return {
    ok: true,
    email: normalized,
    found: exists,
    token: `demo-reset-${Date.now()}`,
    sentAt: new Date().toISOString(),
  };
}

export async function completePasswordReset({ email, newPassword }) {
  const store = getDemoStore();
  if (email && newPassword) {
    const normalized = String(email).trim().toLowerCase();
    const user = (store.users || []).find((u) => String(u.email || "").toLowerCase() === normalized);
    if (user) {
      user.password = newPassword;
      saveDemoStore(store);
    }
  }
  return { ok: true, updatedAt: new Date().toISOString() };
}
