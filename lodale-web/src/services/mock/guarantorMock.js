import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function requestGuarantorConfirmation({ applicationId, guarantorName, guarantorEmail, guarantorPhone }) {
  const store = getDemoStore();
  const app = (store.applications || []).find((a) => a.id === applicationId);
  if (app) {
    app.guarantor_status = "confirmation_sent";
    app.guarantor_name = guarantorName || app.guarantor_name;
    app.guarantor_email = guarantorEmail || app.guarantor_email;
    app.guarantor_phone = guarantorPhone || app.guarantor_phone;
    saveDemoStore(store);
  }
  return {
    ok: true,
    applicationId,
    guarantorName,
    status: "sent",
    sentAt: new Date().toISOString(),
  };
}
