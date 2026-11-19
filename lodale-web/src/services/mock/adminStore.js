import { safeGetItem } from "../../utils/safeStorage";

const AUDIT_KEY = "lodale_admin_audit_log_v1";
const REVIEWS_KEY = "lodale_admin_flagged_reviews_v1";
const TX_KEY = "lodale_admin_transactions_v1";
const SETTINGS_KEY = "lodale_admin_platform_settings_v1";
const AUTO_PAUSE_KEY = "lodale_admin_auto_approval_paused_v1";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

function currentAdminActor() {
  return {
    who: safeGetItem("session", "username") || safeGetItem("session", "lastLoggedInEmail") || "Admin",
    role: "admin",
    device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 60) : "Web",
  };
}

export function listAuditLogs() {
  return readJson(AUDIT_KEY, []);
}

export function recordAuditLog({ action, target = "System", reason = "", before = null, after = null }) {
  const actor = currentAdminActor();
  const entry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    time: new Date().toISOString(),
    who: actor.who,
    role: actor.role,
    action,
    target,
    reason,
    before,
    after,
    device: actor.device,
  };
  const next = [entry, ...listAuditLogs()];
  writeJson(AUDIT_KEY, next);
  return entry;
}

const DEFAULT_FLAGGED_REVIEWS = [
  {
    id: "rev-101",
    reporter: "Adebayo Properties Ltd",
    author: "Tunde Bakare",
    targetName: "Palm City Residence",
    leaseRef: "LSE-2026-004",
    rating: 2,
    text: "Generator schedule was inconsistent during the dry season.",
    reason: "Landlord claims schedule was posted in house rules.",
    severity: "medium",
    status: "pending",
    date: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: "rev-102",
    reporter: "Chinedu Okafor",
    author: "Ngozi Eze",
    targetName: "Lekki Phase 1 Annex",
    leaseRef: "LSE-2026-011",
    rating: 1,
    text: "Deposit refund took 21 days after move-out.",
    reason: "Disputed cleaning deduction.",
    severity: "high",
    status: "pending",
    date: new Date(Date.now() - 86400000).toISOString(),
  },
];

export function listFlaggedReviews() {
  const stored = readJson(REVIEWS_KEY, null);
  if (!stored) {
    writeJson(REVIEWS_KEY, DEFAULT_FLAGGED_REVIEWS);
    return DEFAULT_FLAGGED_REVIEWS;
  }
  return stored;
}

export function moderateFlaggedReview(id, decision, reason = "") {
  const list = listFlaggedReviews();
  const prev = list.find((r) => r.id === id);
  const next = list.map((r) => (r.id === id ? { ...r, status: decision, moderationNote: reason } : r));
  writeJson(REVIEWS_KEY, next);
  recordAuditLog({
    action: `Review ${decision}`,
    target: `Review ${id}`,
    reason,
    before: { status: prev?.status },
    after: { status: decision },
  });
  return next;
}

export function getPlatformHealth() {
  return {
    ninService: { status: "operational", latencyMs: 185 },
    paymentPartner: { status: "operational", name: "Paystack Nigeria" },
  };
}

const DEFAULT_TRANSACTIONS = [
  {
    id: "tx-1",
    reference: "PAY-2026-8841",
    payer: "Tunde Bakare",
    landlord: "Adebayo Properties Ltd",
    amount: 2500000,
    method: "Bank Transfer",
    status: "success",
    date: new Date(Date.now() - 86400000).toISOString(),
    partnerRef: "PSK_99201841",
    disputed: false,
    refundStatus: "none",
  },
  {
    id: "tx-2",
    reference: "PAY-2026-8842",
    payer: "Ngozi Eze",
    landlord: "Chinedu Okafor",
    amount: 1800000,
    method: "Card",
    status: "failed",
    date: new Date(Date.now() - 43200000).toISOString(),
    partnerRef: "PSK_99201842",
    disputed: false,
    refundStatus: "none",
  },
];

export function listPlatformTransactions() {
  const stored = readJson(TX_KEY, null);
  if (!stored) {
    writeJson(TX_KEY, DEFAULT_TRANSACTIONS);
    return DEFAULT_TRANSACTIONS;
  }
  return stored;
}

export function updatePlatformTransaction(id, patch, auditAction, reason = "") {
  const list = listPlatformTransactions();
  const prev = list.find((t) => t.id === id);
  const next = list.map((t) => (t.id === id ? { ...t, ...patch } : t));
  writeJson(TX_KEY, next);
  if (auditAction) {
    recordAuditLog({
      action: auditAction,
      target: prev?.reference || id,
      reason,
      before: prev,
      after: next.find((t) => t.id === id),
    });
  }
  return next;
}

const DEFAULT_PLATFORM_SETTINGS = {
  autoApproval: {
    current: { maxRentNgn: 15000000, requireVerifiedLandlord: true, requireOwnershipProof: true },
    versions: [],
  },
  verification: {
    current: { maxNinLookupsPerDay: 3, allowAlternativeId: true },
    versions: [],
  },
  paymentPartner: {
    current: { provider: "Paystack", settlementWindowHours: 24 },
    versions: [],
  },
  fees: {
    current: { platformFeePct: 0, note: "Revenue model not yet activated (₦0)." },
    versions: [],
  },
  notifications: {
    current: {
      emailFooter: "Lodale Nigeria · Verified Rentals",
      smsSenderId: "LODALE",
      whatsappEnabled: false,
    },
    versions: [],
  },
  legal: {
    current: { termsVersion: "v3.0", privacyVersion: "v3.0", noticeDaysDefault: 30 },
    versions: [],
  },
  adminRoles: {
    current: { requireDualApprovalForRiskyChanges: true, twoFactorRequired: true },
    versions: [],
  },
  siteNotices: {
    current: { bannerText: "", bannerActive: false },
    versions: [],
  },
};

export function getPlatformSettings() {
  return readJson(SETTINGS_KEY, DEFAULT_PLATFORM_SETTINGS);
}

export function savePlatformSetting(section, nextValue, reason = "", requiresSecondAdmin = false) {
  const all = getPlatformSettings();
  const prevSection = all[section] || { current: {}, versions: [] };
  const version = {
    id: `ver-${Date.now()}`,
    savedAt: new Date().toISOString(),
    data: prevSection.current,
    status: requiresSecondAdmin ? "pending_second_approval" : "applied",
  };
  const updated = {
    ...all,
    [section]: {
      current: nextValue,
      versions: [version, ...(prevSection.versions || [])].slice(0, 15),
    },
  };
  writeJson(SETTINGS_KEY, updated);
  recordAuditLog({
    action: requiresSecondAdmin ? `Requested ${section} change (needs 2nd admin)` : `Updated ${section}`,
    target: `PlatformSettings.${section}`,
    reason,
    before: prevSection.current,
    after: nextValue,
  });
  return updated;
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
  return readJson(AUTO_PAUSE_KEY, false);
}

export function setAutoApprovalPaused(paused) {
  writeJson(AUTO_PAUSE_KEY, Boolean(paused));
  recordAuditLog({
    action: paused ? "Paused auto-approval" : "Resumed auto-approval",
    target: "AutoApprovalQueue",
    after: { paused: Boolean(paused) },
  });
  return Boolean(paused);
}
