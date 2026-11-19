import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export function getMaintenanceComments(requestId) {
  const list = getDemoStore().maintenanceComments?.[String(requestId)] || [];
  return list.map((c) => ({
    id: c.id,
    author: c.author || c.authorName || "User",
    text: c.text,
    at: c.at || c.createdAt,
  }));
}

export async function addMaintenanceComment(requestId, text) {
  const store = getDemoStore();
  const key = String(requestId);
  store.maintenanceComments = store.maintenanceComments || {};
  const entry = {
    id: `cmt-${Date.now()}`,
    author: "You",
    text,
    at: new Date().toISOString(),
  };
  store.maintenanceComments[key] = [...(store.maintenanceComments[key] || []), entry];
  saveDemoStore(store);
  return store.maintenanceComments[key];
}
