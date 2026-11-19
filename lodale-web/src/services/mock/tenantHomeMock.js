const AUTOPAY_KEY = "lodale_tenant_autopay_v1";

export function getAutopayEnabled() {
  try {
    return localStorage.getItem(AUTOPAY_KEY) === "true";
  } catch {
    return false;
  }
}

export async function setAutopayEnabled(enabled) {
  try {
    localStorage.setItem(AUTOPAY_KEY, String(Boolean(enabled)));
  } catch {
    // ignore
  }
  return { ok: true, enabled: Boolean(enabled), updatedAt: new Date().toISOString() };
}

export async function requestMoveOut({ leaseId, moveOutDate, reason }) {
  return {
    ok: true,
    leaseId,
    moveOutDate,
    reason,
    submittedAt: new Date().toISOString(),
  };
}
