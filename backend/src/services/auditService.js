import crypto from "node:crypto";
import { recordAudit } from "../utils/audit.js";

export async function recordAuditLog(
  clientOrPool,
  {
    actorId = null,
    actorName = null,
    actorType = "user",
    action,
    targetType = null,
    targetId = null,
    reason = null,
    before = null,
    after = null,
    req = null,
    metadata = null,
  }
) {
  const ip = req?.ip || null;
  const ua = req?.headers?.["user-agent"] || null;
  const userAgentHash = ua ? crypto.createHash("sha256").update(String(ua)).digest("hex") : null;
  return recordAudit(clientOrPool, {
    actorId: actorId || req?.user?.id || null,
    actorName: actorName || req?.user?.name || req?.user?.email || "System",
    actorRole: req?.user?.role || actorType,
    action,
    target: targetType ? `${targetType}:${targetId || ""}` : "",
    entity: targetType,
    entityId: targetId ? String(targetId) : null,
    reason,
    beforeState: before,
    afterState: after,
    ip,
    userAgent: userAgentHash,
    metadata,
  });
}

export { recordAudit };
