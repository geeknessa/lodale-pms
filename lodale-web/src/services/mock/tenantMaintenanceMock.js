const COMMENTS_KEY = "lodale_tenant_maint_comments_v1";

function readMap() {
  try {
    const raw = localStorage.getItem(COMMENTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getMaintenanceComments(requestId) {
  return readMap()[String(requestId)] || [];
}

export async function addMaintenanceComment(requestId, text) {
  const map = readMap();
  const key = String(requestId);
  const entry = {
    id: `cmt-${Date.now()}`,
    author: "You",
    text,
    at: new Date().toISOString(),
  };
  map[key] = [...(map[key] || []), entry];
  try {
    localStorage.setItem(COMMENTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  return map[key];
}
