import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export function registerReceiptVerification({ code, receiptNumber, amount, date, propertyName }) {
  if (!code) return null;
  const store = getDemoStore();
  const normalized = String(code).toUpperCase();
  const existing = (store.receipts || []).find((r) => String(r.code).toUpperCase() === normalized);
  if (!existing) {
    store.receipts = [
      {
        id: `rcp-${Date.now()}`,
        code: normalized,
        receiptNumber,
        amount: Number(amount || 0),
        date,
        propertyName: propertyName || "Lodale Property",
      },
      ...(store.receipts || []),
    ];
    saveDemoStore(store);
  }
  return { code: normalized, receiptNumber, amount: Number(amount || 0), date, propertyName: propertyName || "Lodale Property" };
}

export async function verifyReceiptCode(code) {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return { found: false };
  const match = (getDemoStore().receipts || []).find((r) => String(r.code || "").toUpperCase() === normalized);
  if (match) {
    return {
      found: true,
      receipt: {
        code: match.code,
        receiptNumber: match.receiptNumber,
        amount: Number(match.amount || 0),
        date: match.date,
        propertyName: match.propertyName || "Lodale Property",
      },
    };
  }
  return { found: false };
}
