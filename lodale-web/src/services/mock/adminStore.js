import { safeGetItem } from "../../utils/safeStorage";
import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

function currentAdminActor() {
  return {
    who: safeGetItem("session", "username") || safeGetItem("session", "lastLoggedInEmail") || "System Admin",
    role: "admin",
    device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 60) : "Web",
  };
}

export function listAuditLogs() {
  return getDemoStore().auditLogs || [];
}

export function recordAuditLog({ action, target = "System", reason = "", before = null, after = null }) {
  const store = getDemoStore();
  const actor = currentAdminActor();
  const entry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    time: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    who: actor.who,
    actorName: actor.who,
    role: actor.role,
    action,
    target,
    reason,
    before,
    after,
    device: actor.device,
  };
  store.auditLogs = [entry, ...(store.auditLogs || [])];
  saveDemoStore(store);
  return entry;
}

export function listFlaggedReviews() {
  return getDemoStore().flaggedReviews || [];
}

export function moderateFlaggedReview(id, decision, reason = "") {
  const store = getDemoStore();
  const list = store.flaggedReviews || [];
  const prev = list.find((r) => r.id === id);
  store.flaggedReviews = list.map((r) => (r.id === id ? { ...r, status: decision, moderationNote: reason } : r));
  saveDemoStore(store);
  recordAuditLog({
    action: `Review ${decision}`,
    target: `Review ${id}`,
    reason,
    before: { status: prev?.status },
    after: { status: decision },
  });
  return store.flaggedReviews;
}

export function getPlatformHealth() {
  return {
    ninService: { status: "operational", latencyMs: 185 },
    paymentPartner: { status: "operational", name: "Paystack Nigeria" },
  };
}

export function listPlatformTransactions() {
  return getDemoStore().transactions || [];
}

export function updatePlatformTransaction(id, patch, auditAction, reason = "") {
  const store = getDemoStore();
  const list = store.transactions || [];
  const prev = list.find((t) => t.id === id);
  store.transactions = list.map((t) => (t.id === id ? { ...t, ...patch } : t));
  saveDemoStore(store);
  if (auditAction) {
    recordAuditLog({
      action: auditAction,
      target: prev?.reference || id,
      reason,
      before: prev,
      after: store.transactions.find((t) => t.id === id),
    });
  }
  return store.transactions;
}

export function getPlatformSettings() {
  return getDemoStore().platformSettings || {};
}

export function savePlatformSetting(section, nextValue, reason = "", requiresSecondAdmin = false) {
  const store = getDemoStore();
  const all = store.platformSettings || {};
  const prevSection = all[section] || { current: {}, versions: [] };
  const version = {
    id: `ver-${Date.now()}`,
    savedAt: new Date().toISOString(),
    data: prevSection.current,
    status: requiresSecondAdmin ? "pending_second_approval" : "applied",
  };
  store.platformSettings = {
    ...all,
    [section]: {
      current: nextValue,
      versions: [version, ...(prevSection.versions || [])].slice(0, 15),
    },
  };
  saveDemoStore(store);
  recordAuditLog({
    action: requiresSecondAdmin ? `Requested ${section} change (needs 2nd admin)` : `Updated ${section}`,
    target: `PlatformSettings.${section}`,
    reason,
    before: prevSection.current,
    after: nextValue,
  });
  return store.platformSettings;
}

export function rollbackPlatformSetting(section, versionId) {
  const all = getPlatformSettings();
  const sec = all[section];
  if (!sec) return all;
  const targetVer = (sec.versions || []).find((v) => v.id === versionId);
  if (!targetVer) return all;
  return savePlatformSetting(section, targetVer.data, `Rollback to ${targetVer.savedAt}`);
}

export function getAutoApprovalPaused() {
  return Boolean(getDemoStore().autoApprovalPaused);
}

export function setAutoApprovalPaused(paused) {
  const store = getDemoStore();
  store.autoApprovalPaused = Boolean(paused);
  saveDemoStore(store);
  recordAuditLog({
    action: paused ? "Paused auto-approval" : "Resumed auto-approval",
    target: "AutoApprovalQueue",
    after: { paused: Boolean(paused) },
  });
  return Boolean(paused);
}
