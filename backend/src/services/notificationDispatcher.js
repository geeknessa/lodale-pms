import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/db.js";
import { logInfo } from "../utils/logger.js";
import { getNow } from "../utils/clock.js";
import { isLagosQuietHours, renderCatalogEvent } from "./notificationCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const OUTBOX_DIR = path.resolve(__dirname, "../../.data/outbox");

export function writeOutbox(channel, payload) {
  fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  const filename = `${Date.now()}-${channel}-${Math.random().toString(36).slice(2, 8)}.json`;
  fs.writeFileSync(
    path.join(OUTBOX_DIR, filename),
    JSON.stringify({ channel, ts: getNow().toISOString(), ...payload }, null, 2),
    "utf8"
  );
  return filename;
}

export function readOutboxMessages(limit = 50) {
  if (!fs.existsSync(OUTBOX_DIR)) return [];
  return fs
    .readdirSync(OUTBOX_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse()
    .slice(0, limit)
    .map((f) => {
      try {
        return { file: f, ...JSON.parse(fs.readFileSync(path.join(OUTBOX_DIR, f), "utf8")) };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function inferCategoryFromType(type = "", link = "") {
  const t = String(type || "").toLowerCase();
  const l = String(link || "").toLowerCase();
  if (l.includes("/applications") || t.includes("application") || t.includes("offer") || t.includes("recommend") || t.includes("viewing")) return "applications";
  if (l.includes("/maintenance") || t.includes("maintenance") || t.includes("repair")) return "maintenance";
  if (l.includes("/documents") || t.includes("lease") || t.includes("addendum") || t.includes("checklist")) return "documents";
  if (l.includes("/receipts") || l.includes("/finance") || l.includes("/payments") || t.includes("payment") || t.includes("invoice") || t.includes("rent") || t.includes("refund") || t.includes("receipt")) return "finance";
  if (l.includes("/chat") || t.includes("chat") || t.includes("message")) return "chat";
  if (l.includes("/managers") || t.includes("manager") || t.includes("approval")) return "managers";
  if (l.includes("/listings") || t.includes("listing") || t.includes("property")) return "listings";
  if (l.includes("/reviews") || t.includes("review") || t.includes("rating") || t.includes("score")) return "reviews";
  if (l.includes("/users") || t.includes("verification") || t.includes("id_document")) return "users";
  if (l.includes("/support") || t.includes("support")) return "support";
  if (l.includes("/search") || t.includes("saved_search") || t.includes("saved_home")) return "search";
  if (t.includes("password") || t.includes("login") || t.includes("payout_account") || t.includes("account_")) return "security";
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
                 is_read = TRUE,
                 read_at = COALESCE(read_at, NOW())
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

const LOCKED_IN_APP_CATEGORIES = new Set(["payments", "finance", "security"]);

/**
 * Dispatches a notification across requested channels (in_app, email, sms, whatsapp).
 * Honors user status (skips suspended/deleted users), actor exclusion, preferences,
 * Lagos quiet hours (21:00–07:00), hourly outbound cap (20/hr), dedupe window, and writes
 * `notification_deliveries` rows alongside dev/test outbox files.
 */
export async function dispatchNotification(
  {
    userId = null,
    actorId = null,
    landlordId = null,
    type = "general",
    eventType = "general",
    eventKey = null,
    kind = "update",
    category = null,
    priority = "normal",
    title,
    body,
    link = "",
    referenceType = null,
    referenceId = null,
    entityType = null,
    entityId = null,
    dedupeKey = null,
    dedupeWindowMinutes = 0,
    channels = ["in_app"],
    email = null,
    phone = null,
    metadata = {},
    allowSelf = false,
  },
  dbClient = null
) {
  const runner = dbClient || pool;
  const results = {};

  // Rule §9: The actor is never notified unless explicitly testing own channels
  if (userId && actorId && !allowSelf && String(userId) === String(actorId)) {
    return { skipped: "actor_excluded" };
  }

  let userRow = null;
  let prefs = null;
  if (userId) {
    const { rows: uRows } = await runner.query(
      `SELECT id, email, phone_number, phone, role, primary_role, account_status, deleted_at
       FROM users WHERE id = $1`,
      [userId]
    );
    if (uRows.length === 0) return { skipped: "user_not_found" };
    userRow = uRows[0];
    // Rule §9: Deleted or suspended users receive nothing (except explicit account_suspended email)
    if (
      (userRow.deleted_at || String(userRow.account_status || "active").toLowerCase() === "suspended") &&
      type !== "account_suspended" &&
      eventKey !== "account_suspended"
    ) {
      return { skipped: "user_inactive" };
    }
    const { rows: pRows } = await runner.query(
      `SELECT channels, events, quiet_hours_start, quiet_hours_end, chat_digest, sound
       FROM notification_preferences WHERE user_id = $1`,
      [userId]
    ).catch(() => ({ rows: [] }));
    prefs = pRows[0] || null;
  }

  const recipientRole = String(userRow?.primary_role || userRow?.role || "").toLowerCase();
  let normalizedLink = link || "";
  if (normalizedLink.startsWith("/dashboard/landlord/")) {
    if (recipientRole === "manager") {
      normalizedLink = normalizedLink.replace(/^\/dashboard\/landlord\//, "/dashboard/manager/");
    } else if (recipientRole === "tenant") {
      if (normalizedLink.includes("/finance/receipts")) {
        normalizedLink = normalizedLink.replace("/dashboard/landlord/finance/receipts", "/dashboard/tenant/receipts");
      } else if (normalizedLink.includes("/tenants")) {
        normalizedLink = "/dashboard/tenant/documents";
      } else {
        normalizedLink = normalizedLink.replace(/^\/dashboard\/landlord\//, "/dashboard/tenant/");
      }
    }
  }

  const finalKind = kind === "action" ? "action" : "update";
  const finalCategory = category || inferCategoryFromType(eventKey || type || eventType, normalizedLink);
  const finalEntityType = entityType || referenceType || null;
  const finalEntityId = entityId || (referenceId ? String(referenceId) : null);
  const finalPriority = ["normal", "high", "urgent"].includes(priority) ? priority : "normal";
  const finalEmail = email || userRow?.email || null;
  const finalPhone = phone || userRow?.phone_number || userRow?.phone || null;

  // Dedupe check inside dedupe window
  if (userId && dedupeKey && dedupeWindowMinutes > 0) {
    const { rows: dup } = await runner.query(
      `SELECT id FROM notifications
       WHERE user_id = $1 AND dedupe_key = $2
         AND created_at > NOW() - ($3 || ' minutes')::interval
       LIMIT 1`,
      [userId, dedupeKey, String(dedupeWindowMinutes)]
    );
    if (dup.length > 0) {
      return { skipped: "deduped", existingId: dup[0].id };
    }
  }

  let notificationId = null;
  const inAppAllowed =
    LOCKED_IN_APP_CATEGORIES.has(finalCategory) ||
    prefs?.channels?.in_app !== false;

  if (channels.includes("in_app") && userId && inAppAllowed) {
    const { rows } = await runner.query(
      `INSERT INTO notifications (
         user_id, landlord_id, type, event_type, event_key, kind, category, priority,
         title, body, message, link, reference_type, reference_id, entity_type, entity_id,
         dedupe_key, channel, is_read
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12, $13, $14, $15, $16, 'in_app', false)
       RETURNING id`,
      [
        userId,
        landlordId,
        type,
        eventType || eventKey || type,
        eventKey || eventType || type,
        finalKind,
        finalCategory,
        finalPriority,
        String(title || "Lodale update").slice(0, 60),
        String(body || "").slice(0, 140),
        normalizedLink,
        referenceType,
        referenceId,
        finalEntityType,
        finalEntityId,
        dedupeKey,
      ]
    );
    notificationId = rows[0]?.id || null;
    results.in_app = { ok: true, id: notificationId };
  }

  // Hourly outbound cap (20 outbound messages per user per hour)
  let hourlyOutboundCount = 0;
  if (userId && channels.some((c) => c !== "in_app")) {
    const { rows: cntRows } = await runner
      .query(
        `SELECT COUNT(*)::int AS n FROM notification_deliveries
         WHERE user_id = $1 AND channel <> 'in_app' AND status = 'sent'
           AND created_at > NOW() - INTERVAL '1 hour'`,
        [userId]
      )
      .catch(() => ({ rows: [{ n: 0 }] }));
    hourlyOutboundCount = cntRows[0]?.n || 0;
  }

  const quietStart = prefs?.quiet_hours_start || "21:00";
  const quietEnd = prefs?.quiet_hours_end || "07:00";
  const inQuiet = isLagosQuietHours(getNow(), quietStart, quietEnd);

  for (const ch of ["email", "sms", "whatsapp"]) {
    if (!channels.includes(ch)) continue;
    const contact = ch === "email" ? finalEmail : finalPhone;
    const prefEnabled = !userId || prefs?.channels?.[ch] !== false;

    if (!prefEnabled) {
      await runner
        .query(
          `INSERT INTO notification_deliveries (notification_id, user_id, channel, recipient_contact, subject, body, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'skipped_by_preference')`,
          [notificationId, userId, ch, contact, title, body]
        )
        .catch(() => { });
      results[ch] = { ok: true, status: "skipped_by_preference" };
      continue;
    }

    if (userId && hourlyOutboundCount >= 20 && finalPriority !== "urgent") {
      await runner
        .query(
          `INSERT INTO notification_deliveries (notification_id, user_id, channel, recipient_contact, subject, body, status, next_retry_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'queued', NOW() + INTERVAL '15 minutes')`,
          [notificationId, userId, ch, contact, title, body]
        )
        .catch(() => { });
      results[ch] = { ok: true, status: "queued_rate_limited" };
      continue;
    }

    // Quiet hours: 21:00–07:00 Lagos holds non-urgent SMS and WhatsApp; urgent bypasses
    if ((ch === "sms" || ch === "whatsapp") && inQuiet && finalPriority !== "urgent") {
      await runner
        .query(
          `INSERT INTO notification_deliveries (notification_id, user_id, channel, recipient_contact, subject, body, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'held_quiet_hours')`,
          [notificationId, userId, ch, contact, title, body]
        )
        .catch(() => { });
      results[ch] = { ok: true, status: "held_quiet_hours" };
      continue;
    }

    const providerEnv =
      ch === "email"
        ? process.env.EMAIL_PROVIDER
        : ch === "sms"
          ? process.env.SMS_PROVIDER
          : process.env.WHATSAPP_PROVIDER;

    let providerId = null;
    if (!providerEnv || providerEnv === "outbox" || process.env.NODE_ENV !== "production") {
      const file = writeOutbox(ch, { to: contact, userId, type: eventKey || type, title, body, link, metadata });
      providerId = `outbox:${file}`;
      results[ch] = { ok: true, adapter: "outbox", file };
    } else {
      logInfo("notification.provider_send", { channel: ch, provider: providerEnv, userId, type: eventKey || type });
      providerId = `${providerEnv}-sent`;
      results[ch] = { ok: true, adapter: `${providerEnv}-stub` };
    }
    hourlyOutboundCount++;

    await runner
      .query(
        `INSERT INTO notification_deliveries (notification_id, user_id, channel, recipient_contact, subject, body, status, sent_at, provider_id, attempts)
         VALUES ($1, $2, $3, $4, $5, $6, 'sent', NOW(), $7, 1)`,
        [notificationId, userId, ch, contact, title, body, providerId]
      )
      .catch(() => { });
  }

  return results;
}

/**
 * Canonical Section 9 transactional notify() helper.
 * Looks up eventKey in NOTIFICATION_CATALOG, renders title/body safely, and delivers to each recipient.
 */
export async function notify(
  eventKey,
  {
    actorId = null,
    recipients = [],
    vars = {},
    landlordId = null,
    entityType = null,
    entityId = null,
    link = null,
    dedupeKey = null,
    priority = null,
    channels = null,
    metadata = {},
    allowSelf = false,
  } = {},
  dbClient = null
) {
  const rendered = renderCatalogEvent(eventKey, vars, { strict: false });
  if (!rendered) {
    return { skipped: "unknown_event_key", eventKey };
  }
  const outcomes = [];
  for (const r of recipients) {
    const rec = typeof r === "string" ? { userId: r } : r || {};
    const out = await dispatchNotification(
      {
        userId: rec.userId || null,
        email: rec.email || null,
        phone: rec.phone || null,
        actorId,
        landlordId,
        type: eventKey,
        eventType: eventKey,
        eventKey,
        kind: rec.kind || rendered.kind,
        category: rec.category || rendered.category,
        priority: priority || rendered.priority,
        title: rec.title || rendered.title,
        body: rec.body || rendered.body,
        link: rec.link || link || rendered.link,
        entityType,
        entityId,
        dedupeKey: dedupeKey || (entityId ? `${eventKey}:${entityId}` : null),
        dedupeWindowMinutes: rendered.dedupeWindowMinutes || 0,
        channels: rec.channels || channels || rendered.channels,
        metadata,
        allowSelf,
      },
      dbClient
    );
    outcomes.push({ recipient: rec.userId || rec.email || rec.phone, outcome: out });
  }
  return outcomes;
}
