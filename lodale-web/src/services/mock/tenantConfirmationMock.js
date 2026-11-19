export async function requestTenantPaymentConfirmation({ leaseId, invoiceId, amount, method, reference, note }) {
  return {
    ok: true,
    confirmationStatus: "pending_tenant_confirmation",
    leaseId,
    invoiceId: invoiceId || null,
    amount: Number(amount || 0),
    method,
    reference: reference || `MANUAL-${Date.now()}`,
    note: note || "",
    requestedAt: new Date().toISOString(),
  };
}
