import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/db.js";
import { logInfo } from "../utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const OUTBOX_DIR = path.resolve(__dirname, "../../.data/outbox");

function writeOutbox(channel, payload) {
  fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  const filename = `${Date.now()}-${channel}-${Math.random().toString(36).slice(2, 8)}.json`;
  fs.writeFileSync(
    path.join(OUTBOX_DIR, filename),
    JSON.stringify({ channel, ts: new Date().toISOString(), ...payload }, null, 2),
    "utf8"
  );
  return filename;
}

export function inferCategoryFromType(type = "", link = "") {
  const t = String(type || "").toLowerCase();
  const l = String(link || "").toLowerCase();
  if (l.includes("/applications") || t.includes("application") || t.includes("offer") || t.includes("recommend")) return "applications";
  if (l.includes("/maintenance") || t.includes("maintenance") || t.includes("repair")) return "maintenance";
  if (l.includes("/documents") || t.includes("lease")) return "documents";
  if (l.includes("/receipts") || l.includes("/finance") || l.includes("/payments") || t.includes("payment") || t.includes("invoice") || t.includes("rent") || t.includes("refund")) return "finance";
  if (l.includes("/chat") || t.includes("chat") || t.includes("message")) return "chat";
  if (l.includes("/managers") || t.includes("manager") || t.includes("approval")) return "managers";
  if (l.includes("/listings") || t.includes("listing") || t.includes("property")) return "listings";
  if (l.includes("/reviews") || t.includes("review") || t.includes("rating")) return "reviews";
  if (l.includes("/users") || t.includes("verification")) return "users";
  if (l.includes("/support") || t.includes("support")) return "support";
  if (l.includes("/search") || t.includes("saved_search")) return "search";
  return "general";
}

/**
 * Resolves all open notifications tied to an entity across ALL users (cross-user clearing).
 */
export async function resolveNotificationsForEntity(dbClient, entityType, entityId, { userId = null } = {}) {
  const runner = dbClient || pool;
  if (!entityType || !entityId) return 0;
  const params = [String(entityType), String(entityId)];
  let sql = `UPDATE notifications
             SET resolved_at = COALESCE(resolved_at, NOW()),
                 is_read = TRUE
             WHERE resolved_at IS NULL
               AND (
                 (entity_type = $1 AND entity_id = $2)
                 OR (reference_type = $1 AND reference_id::text = $2)
               )`;
  if (userId) {
    params.push(userId);
    sql += ` AND user_id = $3`;
  }
  const res = await runner.query(sql, params);
  return res.rowCount || 0;
}

/**
 * Dispatches a notification across requested channels (in_app, email, sms, whatsapp).
 * In dev/test, external channels write to backend/.data/outbox/ and never return secrets to callers.
 */
export async function dispatchNotification(
  {
    userId,
    landlordId = null,
    type = "general",
    eventType = "general",
    kind = "update",
    category = null,
    title,
    body,
    link = "",
    referenceType = null,
    referenceId = null,
    entityType = null,
    entityId = null,
    channels = ["in_app"],
    email = null,
    phone = null,
    metadata = {},
  },
  dbClient = null
) {
  const runner = dbClient || pool;
  const results = {};
  const finalKind = kind === "action" ? "action" : "update";
  const finalCategory = category || inferCategoryFromType(type || eventType, link);
  const finalEntityType = entityType || referenceType || null;
  const finalEntityId = entityId || (referenceId ? String(referenceId) : null);

  if (channels.includes("in_app") && userId) {
    const { rows } = await runner.query(
      `INSERT INTO notifications (
         user_id, landlord_id, type, event_type, kind, category, title, body, message,
         link, reference_type, reference_id, entity_type, entity_id, channel, is_read
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, $11, $12, $13, 'in_app', false)
       RETURNING id`,
      [
        userId,
        landlordId,
        type,
        eventType,
        finalKind,
        finalCategory,
        title,
        body,
        link,
        referenceType,
        referenceId,
        finalEntityType,
        finalEntityId,
      ]
    );
    results.in_app = { ok: true, id: rows[0]?.id };
  }

  for (const ch of ["email", "sms", "whatsapp"]) {
    if (!channels.includes(ch)) continue;
    const providerEnv =
      ch === "email"
        ? process.env.EMAIL_PROVIDER
        : ch === "sms"
          ? process.env.SMS_PROVIDER
          : process.env.WHATSAPP_PROVIDER;

    if (!providerEnv || providerEnv === "outbox" || process.env.NODE_ENV !== "production") {
      const file = writeOutbox(ch, { to: ch === "email" ? email : phone, userId, type, title, body, link, metadata });
      results[ch] = { ok: true, adapter: "outbox", file };
    } else {
      logInfo("notification.stub", { channel: ch, provider: providerEnv, userId, type });
      results[ch] = { ok: true, adapter: `${providerEnv}-stub` };
    }
  }

  return results;
}
