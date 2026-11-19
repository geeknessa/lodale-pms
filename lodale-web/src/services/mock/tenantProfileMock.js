const PASSPORT_KEY = "lodale_tenant_passport_extras_v1";

function readExtras() {
  try {
    const raw = localStorage.getItem(PASSPORT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getTenantPassportExtras() {
  return readExtras();
}

export async function saveTenantPassportExtras(patch) {
  const next = { ...readExtras(), ...patch, updatedAt: new Date().toISOString() };
  try {
    localStorage.setItem(PASSPORT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}
