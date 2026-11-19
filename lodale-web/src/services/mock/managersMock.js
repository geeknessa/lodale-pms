import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export const DEFAULT_MANAGER_PERMISSIONS = [
  { key: "view_properties", label: "View assigned properties", defaultOn: true, locked: true },
  { key: "edit_properties", label: "Edit property and unit details", defaultOn: true, locked: false },
  { key: "publish_listings", label: "Create and publish listings", defaultOn: false, locked: false },
  { key: "review_applications", label: "Review and shortlist applications", defaultOn: true, locked: false },
  { key: "decide_applications", label: "Approve or reject applications", defaultOn: false, locked: false },
  { key: "handle_maintenance", label: "Handle maintenance and assign vendors", defaultOn: true, locked: false },
  { key: "manage_invoices", label: "Generate invoices and record payments", defaultOn: true, locked: false },
  { key: "view_financials", label: "See income totals and Performance Overview", defaultOn: false, locked: false },
  { key: "create_leases", label: "Create and send leases", defaultOn: true, locked: false },
  { key: "sign_leases", label: "Sign leases on the landlord's behalf", defaultOn: false, locked: false },
  { key: "manage_tenancies", label: "Start or end tenancies", defaultOn: false, locked: false },
];

export function buildDefaultPermissionMap() {
  return Object.fromEntries(DEFAULT_MANAGER_PERMISSIONS.map((p) => [p.key, p.defaultOn]));
}

export async function listManagers() {
  return getDemoStore().managers || [];
}

export async function getManagerById(id) {
  return (getDemoStore().managers || []).find((m) => String(m.id) === String(id)) || null;
}

export async function inviteManager({ name, email, phone, propertyIds = [], permissions, exclusive = false, landlordName = "Deji Adeyemi", landlordId = "usr-landlord-deji", costLimitNgn = 100000 }) {
  const store = getDemoStore();
  const manager = {
    id: `mgr-${Date.now()}`,
    landlordId,
    landlordName,
    name,
    email,
    phone,
    photo: "",
    propertyIds,
    permissions: { ...buildDefaultPermissionMap(), ...(permissions || {}), view_properties: true },
    costLimitNgn: Number(costLimitNgn || 100000),
    exclusive: Boolean(exclusive),
    status: "Invited",
    lastActive: new Date().toISOString(),
    activityLog: [
      {
        id: `act-${Date.now()}`,
        action: "Invitation sent",
        detail: `Assigned ${propertyIds.length} ${propertyIds.length === 1 ? "property" : "properties"}${exclusive ? " (Exclusive)" : ""}`,
        at: new Date().toISOString(),
      },
    ],
    performance: {
      responseTimeHours: 2.4,
      resolutionTimeHours: 18,
      collectionRate: 94,
    },
  };
  store.managers = [manager, ...(store.managers || [])];
  saveDemoStore(store);
  return manager;
}

export async function updateManager(id, patch) {
  const store = getDemoStore();
  store.managers = (store.managers || []).map((m) => {
    if (String(m.id) !== String(id)) return m;
    const mergedPerms = patch.permissions
      ? { ...m.permissions, ...patch.permissions, view_properties: true }
      : m.permissions;
    return {
      ...m,
      ...patch,
      permissions: mergedPerms,
      activityLog: patch.logAction
        ? [{ id: `act-${Date.now()}`, action: patch.logAction, detail: patch.logDetail || "", at: new Date().toISOString() }, ...(m.activityLog || [])]
        : m.activityLog,
    };
  });
  saveDemoStore(store);
  return store.managers.find((m) => String(m.id) === String(id)) || null;
}

export async function removeManager(id) {
  const store = getDemoStore();
  store.managers = (store.managers || []).filter((m) => String(m.id) !== String(id));
  saveDemoStore(store);
  return { ok: true, id };
}

export function canManagerAcceptNewInvite(email) {
  const list = getDemoStore().managers || [];
  const hasExclusive = list.some(
    (m) =>
      (!email || String(m.email || "").toLowerCase() === String(email).toLowerCase()) &&
      m.exclusive &&
      String(m.status).toLowerCase() !== "suspended"
  );
  return !hasExclusive;
}

export function listLinkedLandlordsForManager() {
  const list = (getDemoStore().managers || []).filter(
    (m) => ["active", "accepted"].includes(String(m.status || "").toLowerCase())
  );
  return list.map((m) => ({
    id: m.id,
    landlordId: m.landlordId || m.id,
    landlordName: m.landlordName || "Landlord Portfolio",
    propertyIds: m.propertyIds || [],
    permissions: m.permissions || buildDefaultPermissionMap(),
    costLimitNgn: Number(m.costLimitNgn ?? 100000),
    exclusive: Boolean(m.exclusive),
  }));
}

export function listApprovalRequests({ managerId = null } = {}) {
  const all = getDemoStore().managerApprovals || [];
  if (!managerId) return all;
  return all.filter((r) => String(r.managerId) === String(managerId));
}

export function createApprovalRequest({ managerId, managerName = "Manager", permKey, target = "", note = "" }) {
  const store = getDemoStore();
  const req = {
    id: `apr-${Date.now()}`,
    managerId: managerId || "mgr-chinedu",
    managerName,
    permKey,
    target,
    note,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  store.managerApprovals = [req, ...(store.managerApprovals || [])];
  if (managerId) {
    const mgr = (store.managers || []).find((m) => String(m.id) === String(managerId));
    if (mgr) {
      mgr.activityLog = [
        { id: `act-${Date.now()}`, action: `Requested approval: ${permKey}`, detail: target || note, at: new Date().toISOString() },
        ...(mgr.activityLog || []),
      ];
    }
  }
  saveDemoStore(store);
  return req;
}

export function respondToApprovalRequest(reqId, decision) {
  const store = getDemoStore();
  const all = store.managerApprovals || [];
  const target = all.find((r) => r.id === reqId);
  store.managerApprovals = all.map((r) =>
    r.id === reqId ? { ...r, status: decision, respondedAt: new Date().toISOString() } : r
  );

  if (target && decision === "granted" && target.managerId && target.permKey) {
    const mgr = (store.managers || []).find((m) => String(m.id) === String(target.managerId) || String(m.userId) === String(target.managerId));
    if (mgr) {
      mgr.permissions = { ...mgr.permissions, [target.permKey]: true };
      mgr.activityLog = [
        { id: `act-${Date.now()}`, action: `Granted permanent permission: ${target.permKey}`, detail: target.target, at: new Date().toISOString() },
        ...(mgr.activityLog || []),
      ];
    }
  }
  saveDemoStore(store);
  return store.managerApprovals;
}
