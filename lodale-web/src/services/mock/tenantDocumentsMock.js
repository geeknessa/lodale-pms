const UPLOADS_KEY = "lodale_tenant_doc_uploads_v1";

function readUploads() {
  try {
    const raw = localStorage.getItem(UPLOADS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeUploads(list) {
  try {
    localStorage.setItem(UPLOADS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export async function listTenantUploads() {
  return readUploads();
}

export async function addTenantUpload({ name, docType, reuseInApplications = true }) {
  const item = {
    id: `tu-${Date.now()}`,
    name,
    docType,
    reuseInApplications,
    uploadedAt: new Date().toISOString(),
  };
  writeUploads([item, ...readUploads()]);
  return item;
}

export async function toggleTenantUploadReuse(id, reuseInApplications) {
  const next = readUploads().map((u) => (u.id === id ? { ...u, reuseInApplications } : u));
  writeUploads(next);
  return next.find((u) => u.id === id) || null;
}
