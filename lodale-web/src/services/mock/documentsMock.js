const DOCS_KEY = "lodale_other_docs_v1";

function readDocs() {
  try {
    const raw = localStorage.getItem(DOCS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeDocs(list) {
  try {
    localStorage.setItem(DOCS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export async function listOtherDocuments() {
  return readDocs();
}

export async function uploadOtherDocument({ name, category = "Other", size = 0, sharedWithTenant = false }) {
  const doc = {
    id: `doc-${Date.now()}`,
    name,
    category,
    size,
    sharedWithTenant,
    deleted: false,
    uploadedAt: new Date().toISOString(),
  };
  const next = [doc, ...readDocs()];
  writeDocs(next);
  return doc;
}

export async function updateOtherDocument(id, patch) {
  const next = readDocs().map((d) => (d.id === id ? { ...d, ...patch } : d));
  writeDocs(next);
  return next.find((d) => d.id === id) || null;
}

