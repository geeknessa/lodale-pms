import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function listOtherDocuments() {
  return getDemoStore().otherDocuments || [];
}

export async function uploadOtherDocument({ name, category = "Other", size = 0, sharedWithTenant = false }) {
  const store = getDemoStore();
  const doc = {
    id: `doc-${Date.now()}`,
    name,
    category,
    size,
    sharedWithTenant,
    deleted: false,
    uploadedAt: new Date().toISOString(),
  };
  store.otherDocuments = [doc, ...(store.otherDocuments || [])];
  saveDemoStore(store);
  return doc;
}

export async function updateOtherDocument(id, patch) {
  const store = getDemoStore();
  store.otherDocuments = (store.otherDocuments || []).map((d) => (d.id === id ? { ...d, ...patch } : d));
  saveDemoStore(store);
  return store.otherDocuments.find((d) => d.id === id) || null;
}
