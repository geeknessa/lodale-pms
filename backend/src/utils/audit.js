import { pool } from "../db/db.js";
import { redactSensitive } from "./logger.js";

/**
 * Append-only audit log writer. Pass a transaction client (`tx`) when inside a DB transaction.
 */
export async function recordAudit(clientOrPool, entry) {
  const runner = clientOrPool || pool;
  const {
    actorId = null,
    actorName = "System",
    actorRole = "system",
    action,
    target = "",
    entity = null,
    entityId = null,
    reason = null,
    beforeState = null,
    afterState = null,
    ip = null,
    userAgent = null,
    onBehalfOfId = null,
    managerAccessId = null,
    metadata = null,
  } = entry;

  const safeBefore = beforeState ? redactSensitive(beforeState) : null;
  const safeAfter = afterState ? redactSensitive(afterState) : null;
  const safeMeta = metadata ? redactSensitive(metadata) : null;

  const { rows } = await runner.query(
    `INSERT INTO audit_logs (
       actor_id, actor_name, actor_role, action, target, entity, entity_id,
       reason, before_state, after_state, ip, user_agent, on_behalf_of_id, manager_access_id, metadata
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING id, created_at`,
    [
      actorId,
      actorName,
      actorRole,
      action,
      target,
      entity,
      entityId,
      reason,
      safeBefore ? JSON.stringify(safeBefore) : null,
      safeAfter ? JSON.stringify(safeAfter) : null,
      ip,
      userAgent,
      onBehalfOfId,
      managerAccessId,
      safeMeta ? JSON.stringify(safeMeta) : null,
    ]
  );
  return rows[0];
}

export const audit = { record: recordAudit };
export default audit;

