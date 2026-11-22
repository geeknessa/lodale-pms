import { amountInWords } from "./amountInWords";

export function buildReceiptDocumentModel(receipt, invoice = null) {
  if (!receipt) return null;
  const amount =
    receipt.amount_kobo != null
      ? Number(receipt.amount_kobo) / 100
      : Number(receipt.amount ?? invoice?.paid_amount ?? 0);
  const code = receipt.verification_code || receipt.code || receipt.receipt_number || receipt.receiptNumber || receipt.id;
  const payerName =
    receipt.tenantName ||
    receipt.tenant_name ||
    [receipt.tenant_first_name, receipt.tenant_last_name].filter(Boolean).join(" ").trim() ||
    invoice?.tenant_name ||
    "Tenant";
  const payeeName =
    receipt.landlordName ||
    receipt.landlord_name ||
    [receipt.landlord_first_name, receipt.landlord_last_name].filter(Boolean).join(" ").trim() ||
    "Landlord";
  const branding = receipt.landlord_branding || receipt.landlordBranding || {};
  return {
    id: receipt.id,
    receiptNumber: receipt.receipt_number || receipt.receiptNumber || `RCP-${String(receipt.id || "").toUpperCase()}`,
    verificationCode: code,
    verifyPath: `/verify/${encodeURIComponent(code)}`,
    date: receipt.paid_at || receipt.date || receipt.created_at,
    payerName,
    payeeName,
    logoUrl: branding.logoUrl || "",
    signatureName: branding.signatureName || payeeName,
    footerText: branding.footerText || "",
    propertyName: receipt.property_title || receipt.propertyName || receipt.property_name || invoice?.property_name || "Property",
    description: receipt.invoice_notes || invoice?.description || "Rent & Tenancy Payment",
    method: receipt.payment_method || receipt.method || "Paystack",
    reference: receipt.reference || receipt.payment_reference || receipt.transaction_id || "—",
    amount,
    amountWords: amountInWords(amount),
    lodaleFee:
      receipt.platform_fee_kobo != null
        ? Number(receipt.platform_fee_kobo) / 100
        : invoice?.lodaleFee != null
          ? Number(invoice.lodaleFee)
          : null,
  };
}

