const STORAGE_KEY = "lodale_managers_v1";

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

export async function listManagers() {
  return readManagers();
}

export async function getManagerById(id) {
  return readManagers().find((m) => String(m.id) === String(id)) || null;
}

export async function inviteManager({ name, email, phone, propertyIds = [], permissions, exclusive = false }) {
  const manager = {
    id: `mgr-${Date.now()}`,
    name,
    email,
    phone,
    photo: "",
    propertyIds,
    permissions: { ...buildDefaultPermissionMap(), ...(permissions || {}), view_properties: true },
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
