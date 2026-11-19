import { getDemoStore, saveDemoStore } from "../../lib/demoStore";
import { safeGetItem } from "../../utils/safeStorage";

function currentUserId() {
  try {
    const raw = safeGetItem("session", "lodale_user");
    return raw ? JSON.parse(raw)?.id || "usr-tenant-tunde" : "usr-tenant-tunde";
  } catch {
    return "usr-tenant-tunde";
  }
}

export async function listTenantUploads() {
  const uid = currentUserId();
  return getDemoStore().tenantUploads?.[uid] || [];
}

export async function addTenantUpload({ name, docType, reuseInApplications = true }) {
  const store = getDemoStore();
  const uid = currentUserId();
  const item = {
    id: `tu-${Date.now()}`,
    name,
    docType,
    category: docType,
    reuseInApplications,
    uploadedAt: new Date().toISOString(),
  };
  store.tenantUploads = store.tenantUploads || {};
  store.tenantUploads[uid] = [item, ...(store.tenantUploads[uid] || [])];
  saveDemoStore(store);
  return item;
}

export async function toggleTenantUploadReuse(id, reuseInApplications) {
  const store = getDemoStore();
  const uid = currentUserId();
  store.tenantUploads = store.tenantUploads || {};
  store.tenantUploads[uid] = (store.tenantUploads[uid] || []).map((u) =>
    u.id === id ? { ...u, reuseInApplications } : u
  );
  saveDemoStore(store);
  return store.tenantUploads[uid].find((u) => u.id === id) || null;
}
