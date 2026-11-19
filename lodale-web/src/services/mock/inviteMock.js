import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function lookupInviteToken(token) {
  const t = String(token || "").trim();
  if (!t || t.toLowerCase() === "invalid") {
    return { valid: false };
  }
  const store = getDemoStore();
  const found = (store.invites || []).find((inv) => String(inv.token).toLowerCase() === t.toLowerCase());
  if (found) {
    return {
      valid: true,
      token: found.token,
      role: found.role,
      landlordName: found.landlordName,
      properties: (found.properties || []).map((p) => p.name || p),
    };
  }
  const isManager = t.toLowerCase().startsWith("mgr") || t.toLowerCase().includes("manager");
  return {
    valid: true,
    token: t,
    role: isManager ? "manager" : "tenant",
    landlordName: "Deji Adeyemi",
    properties: isManager ? ["Palm City, Kuje", "Katampe Heights, Katampe"] : ["Palm City, Kuje · Unit A3"],
  };
}

export async function respondToInvite(token, decision) {
  const store = getDemoStore();
  const inv = (store.invites || []).find((i) => String(i.token).toLowerCase() === String(token || "").toLowerCase());
  if (inv) {
    inv.status = decision;
    if (inv.role === "manager" && decision === "accepted") {
      const mgr = (store.managers || []).find((m) => m.inviteToken === inv.token);
      if (mgr) {
        mgr.status = "Active";
        mgr.acceptedAt = new Date().toISOString();
      }
    }
    saveDemoStore(store);
  }
  return { ok: true, token, decision, respondedAt: new Date().toISOString() };
}
