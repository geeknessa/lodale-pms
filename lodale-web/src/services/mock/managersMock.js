const STORAGE_KEY = "lodale_managers_v1";
const APPROVALS_KEY = "lodale_manager_approvals_v1";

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

function readManagers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeManagers(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

function readApprovals() {
  try {
    const raw = localStorage.getItem(APPROVALS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeApprovals(list) {
  try {
    localStorage.setItem(APPROVALS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export async function listManagers() {
  return readManagers();
}

export async function getManagerById(id) {
  return readManagers().find((m) => String(m.id) === String(id)) || null;
}

export async function inviteManager({ name, email, phone, propertyIds = [], permissions, exclusive = false, landlordName = "Primary Landlord", landlordId = "ll-1", costLimitNgn = 100000 }) {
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
  const next = [manager, ...readManagers()];
  writeManagers(next);
  return manager;
}

export async function updateManager(id, patch) {
  const list = readManagers();
  const next = list.map((m) => {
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
  writeManagers(next);
  return next.find((m) => String(m.id) === String(id)) || null;
}

export async function removeManager(id) {
  const next = readManagers().filter((m) => String(m.id) !== String(id));
  writeManagers(next);
  return { ok: true, id };
}

export function canManagerAcceptNewInvite(email) {
  const list = readManagers();
  const hasExclusive = list.some(
    (m) =>
      (!email || String(m.email || "").toLowerCase() === String(email).toLowerCase()) &&
      m.exclusive &&
      String(m.status).toLowerCase() !== "suspended"
  );
  return !hasExclusive;
}

export function listLinkedLandlordsForManager() {
  const list = readManagers().filter((m) => String(m.status).toLowerCase() !== "suspended");
  if (list.length === 0) {
    return [
      {
        id: "mgr-default",
        landlordId: "ll-default",
        landlordName: "Adebayo Properties Ltd",
        propertyIds: [],
        permissions: buildDefaultPermissionMap(),
        costLimitNgn: 100000,
        exclusive: false,
      },
    ];
  }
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
  const all = readApprovals();
  if (!managerId) return all;
  return all.filter((r) => String(r.managerId) === String(managerId));
}

export function createApprovalRequest({ managerId, managerName = "Manager", permKey, target = "", note = "" }) {
  const req = {
    id: `apr-${Date.now()}`,
    managerId: managerId || "mgr-default",
    managerName,
    permKey,
    target,
    note,
    status: "pending", // "pending" | "approved_once" | "granted" | "declined"
    createdAt: new Date().toISOString(),
  };
  writeApprovals([req, ...readApprovals()]);
  if (managerId) {
    updateManager(managerId, {
      logAction: `Requested approval: ${permKey}`,
      logDetail: target || note,
    });
  }
  return req;
}

export function respondToApprovalRequest(reqId, decision) {
  const all = readApprovals();
  const target = all.find((r) => r.id === reqId);
  const next = all.map((r) =>
    r.id === reqId ? { ...r, status: decision, respondedAt: new Date().toISOString() } : r
  );
  writeApprovals(next);

  if (target && decision === "granted" && target.managerId && target.permKey) {
    const mgrs = readManagers();
    const mgr = mgrs.find((m) => String(m.id) === String(target.managerId));
    if (mgr) {
      updateManager(mgr.id, {
        permissions: { ...mgr.permissions, [target.permKey]: true },
        logAction: `Granted permanent permission: ${target.permKey}`,
        logDetail: target.target,
      });
    }
  }
  return next;
}
