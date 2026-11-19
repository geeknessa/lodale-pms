export async function uploadChatAttachment(file) {
  return {
    id: `att-${Date.now()}`,
    name: file.name,
    type: file.type?.startsWith("image/") ? "image" : "pdf",
    size: file.size || 0,
    uploadedAt: new Date().toISOString(),
  };
}

export async function reportConversation({ partnerId, reason }) {
  return {
    ok: true,
    partnerId,
    reason,
    reportedAt: new Date().toISOString(),
  };
}

