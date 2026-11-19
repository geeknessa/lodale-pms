export async function lookupInviteToken(token) {
  const t = String(token || "").trim();
  if (!t || t.toLowerCase() === "invalid") {
    return { valid: false };
  }
  const isManager = t.toLowerCase().startsWith("mgr") || t.toLowerCase().includes("manager");
  return {
    valid: true,
    token: t,
    role: isManager ? "manager" : "tenant",
    landlordName: "Adebayo Properties Ltd",
    properties: isManager ? ["Palm City Residence", "Lekki Phase 1 Annex"] : ["Palm City Residence · Unit 2B"],
  };
}

export async function respondToInvite(token, decision) {
  return { ok: true, token, decision, respondedAt: new Date().toISOString() };
}
