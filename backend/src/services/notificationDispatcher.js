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
    title,
    body,
    link = "",
    referenceType = null,
    referenceId = null,
    channels = ["in_app"],
    email = null,
    phone = null,
    metadata = {},
  },
  dbClient = null
) {
  const runner = dbClient || pool;
  const results = {};

  if (channels.includes("in_app") && userId) {
    const { rows } = await runner.query(
      `INSERT INTO notifications (
         user_id, landlord_id, type, event_type, title, body, message, link, reference_type, reference_id, channel, is_read
       )
       VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8, $9, 'in_app', false)
       RETURNING id`,
      [userId, landlordId, type, eventType, title, body, link, referenceType, referenceId]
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

