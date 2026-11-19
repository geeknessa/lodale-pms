const STORAGE_KEY = "lodale_receipt_registry_v1";

function readRegistry() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeRegistry(reg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reg));
  } catch {
    // ignore storage quota
  }
}

export function registerReceiptVerification({ code, receiptNumber, amount, date, propertyName }) {
  if (!code) return null;
  const reg = readRegistry();
  reg[String(code).toUpperCase()] = {
    code: String(code).toUpperCase(),
    receiptNumber,
    amount: Number(amount || 0),
    date,
    propertyName: propertyName || "Lodale Property",
  };
  writeRegistry(reg);
  return reg[String(code).toUpperCase()];
}

export async function verifyReceiptCode(code) {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return { found: false };
  const reg = readRegistry();
  if (reg[normalized]) {
    return { found: true, receipt: reg[normalized] };
  }
  return { found: false };
}

