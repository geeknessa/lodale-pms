import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function requestTenantPaymentConfirmation({ leaseId, invoiceId, amount, method, reference, note }) {
  const store = getDemoStore();
  const inv = (store.invoices || []).find((i) => i.id === invoiceId);
  if (inv) {
    inv.confirmation_status = "pending_tenant_confirmation";
    store.notifications = [
      {
        id: `notif-${Date.now()}`,
        user_id: inv.tenant_id,
        title: "Confirm Rent Payment",
        message: `Please confirm payment of ₦${Number(amount || inv.amount).toLocaleString()} (${reference || "Bank Transfer"}).`,
        type: "rent",
        is_read: false,
        created_at: new Date().toISOString(),
      },
      ...(store.notifications || []),
    ];
    saveDemoStore(store);
  }
  return {
    ok: true,
    leaseId,
    invoiceId,
    amount,
    method,
    confirmationStatus: "pending_tenant_confirmation",
    reference,
    note,
    requestedAt: new Date().toISOString(),
  };
}
