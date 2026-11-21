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

export const DEFAULT_FEES_SETTING = {
  version: 1,
  platform_fee_bps: 300,
  fee_line_types: ["rent"],
  paystack_fee_bearer: "account",
  effective_from: "2026-11-01T00:00:00.000Z",
  disclosure_template:
    "Lodale charges a {fee}% service fee on every rent payment collected through Lodale. The fee is deducted automatically before your payout. Example: on rent of ₦1,000,000, the fee is {example_fee} and you receive {example_net}.\nAll rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.",
};

export function getPlatformSettings() {
  const store = getDemoStore();
  const ps = store.platformSettings || {};
  if (!ps.fees) {
    ps.fees = {
      current: { ...DEFAULT_FEES_SETTING },
      versions: [],
      pendingChange: null,
    };
    store.platformSettings = ps;
    saveDemoStore(store);
  }
  return ps;
}

export function savePlatformSetting(section, nextValue, reason = "", requiresSecondAdmin = false) {
  const store = getDemoStore();
  const all = getPlatformSettings();
  const prevSection = all[section] || { current: {}, versions: [], pendingChange: null };

  if (requiresSecondAdmin) {
    const pendingChange = {
      value: nextValue,
      requestedBy: currentAdminActor().who,
      requestedAt: new Date().toISOString(),
      reason,
    };
    store.platformSettings = {
      ...all,
      [section]: {
        ...prevSection,
        pendingChange,
      },
    };
    saveDemoStore(store);
    recordAuditLog({
      action: `Requested ${section} change (needs 2nd admin)`,
      target: `PlatformSettings.${section}`,
      reason,
      before: prevSection.current,
      after: nextValue,
    });
    return store.platformSettings;
  }

  const version = {
    id: `ver-${Date.now()}`,
    savedAt: new Date().toISOString(),
    data: prevSection.current,
    status: "applied",
  };
  store.platformSettings = {
    ...all,
    [section]: {
      current: nextValue,
      versions: [version, ...(prevSection.versions || [])].slice(0, 15),
      pendingChange: null,
    },
  };
  saveDemoStore(store);
  recordAuditLog({
    action: `Updated ${section}`,
    target: `PlatformSettings.${section}`,
    reason,
    before: prevSection.current,
    after: nextValue,
  });
  return store.platformSettings;
}

export function approvePendingPlatformSetting(section) {
  const store = getDemoStore();
  const all = getPlatformSettings();
  const sec = all[section];
  if (!sec || !sec.pendingChange) return all;

  const nextVal = { ...(sec.pendingChange.value || {}) };
  if (section === "fees") {
    nextVal.version = Number(sec.current?.version || 1) + 1;
    nextVal.effective_from = new Date().toISOString();
  }
  const version = {
    id: `ver-${Date.now()}`,
    savedAt: new Date().toISOString(),
    data: sec.current,
    status: "approved_by_2nd_admin",
  };
  store.platformSettings = {
    ...all,
    [section]: {
      current: nextVal,
      versions: [version, ...(sec.versions || [])].slice(0, 15),
      pendingChange: null,
    },
  };
  saveDemoStore(store);
  recordAuditLog({
    action: `Second admin approved ${section} change`,
    target: `PlatformSettings.${section}`,
    before: sec.current,
    after: nextVal,
  });
  return store.platformSettings;
}

export function rollbackPlatformSetting(section, versionId) {
  const all = getPlatformSettings();
  const sec = all[section];
  if (!sec) return all;
  const targetVer = (sec.versions || []).find((v) => v.id === versionId);
  if (!targetVer) return all;
  const restored = { ...(targetVer.data || {}) };
  if (section === "fees") {
    restored.version = Number(sec.current?.version || 1) + 1;
    restored.effective_from = new Date().toISOString();
  }
  return savePlatformSetting(section, restored, `Rollback to ${targetVer.savedAt}`, false);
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
