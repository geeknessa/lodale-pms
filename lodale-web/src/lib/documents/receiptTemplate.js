import { amountInWords } from "./amountInWords";

export function buildReceiptDocumentModel(receipt, invoice = null) {
  if (!receipt) return null;
  const amount = Number(receipt.amount || invoice?.paid_amount || 0);
  const code = receipt.code || receipt.receiptNumber || receipt.id;
  return {
    id: receipt.id,
    receiptNumber: receipt.receiptNumber || `RCP-${String(receipt.id || "").toUpperCase()}`,
    verificationCode: code,
    verifyPath: `/verify/${encodeURIComponent(code)}`,
    date: receipt.date || receipt.created_at,
    payerName: receipt.tenantName || receipt.tenant_name || invoice?.tenant_name || "Tenant",
    payeeName: receipt.landlordName || "Deji Adeyemi",
    propertyName: receipt.propertyName || receipt.property_name || invoice?.property_name || "Property",
    description: invoice?.description || "Rent & Tenancy Payment",
    method: receipt.method || "Paystack",
    reference: receipt.reference || receipt.payment_reference || "REF-DEMO",
    amount,
    amountWords: amountInWords(amount),
    lodaleFee: Number(invoice?.lodaleFee || Math.round(amount * 0.015)),
  };
}

