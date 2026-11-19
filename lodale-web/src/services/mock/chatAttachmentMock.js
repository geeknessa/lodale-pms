import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function uploadChatAttachment(file) {
  return {
    id: `att-${Date.now()}`,
    name: file?.name || "attachment",
    url: URL.createObjectURL(file),
    type: file?.type || "application/octet-stream",
    size: file?.size || 0,
  };
}

export async function reportConversation({ partnerId, reason }) {
  const store = getDemoStore();
  store.auditLogs = [
    {
      id: `aud-${Date.now()}`,
      time: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      who: "User Report",
      role: "user",
      action: "CHAT_REPORTED",
      target: `Partner ${partnerId}`,
      reason: reason || "Reported in chat",
      device: "Web",
    },
    ...(store.auditLogs || []),
  ];
  saveDemoStore(store);
  return { ok: true, partnerId, reason, reportedAt: new Date().toISOString() };
}
