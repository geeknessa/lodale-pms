export async function requestGuarantorConfirmation({ applicationId, guarantorName, guarantorEmail, guarantorPhone }) {
  return {
    ok: true,
    applicationId,
    guarantorName: guarantorName || "Guarantor",
    guarantorEmail: guarantorEmail || "",
    guarantorPhone: guarantorPhone || "",
    status: "sent",
    sentAt: new Date().toISOString(),
  };
}

