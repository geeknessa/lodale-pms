import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { pool } from "./db/db.js";
import { dispatchNotification } from "./services/notificationDispatcher.js";
import { getNow } from "./utils/clock.js";
import { logError, logInfo } from "./utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function withAdvisoryLock(jobName, fn) {
  const client = await pool.connect();
  let acquired = false;
  try {
    const { rows } = await client.query(`SELECT pg_try_advisory_lock(hashtext($1)) AS locked`, [jobName]);
    acquired = Boolean(rows[0]?.locked);
    if (!acquired) {
      return { skipped: true, reason: "lock_held" };
    }
    const { rows: runRows } = await client.query(
      `INSERT INTO job_runs (job_name, status) VALUES ($1, 'running') RETURNING id`,
      [jobName]
    );
    const runId = runRows[0].id;
    try {
      const processed = (await fn(client)) || 0;
      await client.query(
        `UPDATE job_runs SET status = 'completed', processed_count = $1, finished_at = NOW() WHERE id = $2`,
        [processed, runId]
      );
      return { ok: true, processed };
    } catch (err) {
      await client.query(
        `UPDATE job_runs SET status = 'failed', error_message = $1, finished_at = NOW() WHERE id = $2`,
        [err.message, runId]
      );
      throw err;
    }
  } finally {
    if (acquired) {
      await client.query(`SELECT pg_advisory_unlock(hashtext($1))`, [jobName]).catch(() => { });
    }
    client.release();
  }
}

export async function runSavedSearchAlerts() {
  return withAdvisoryLock("saved_search_alerts", async (client) => {
    const { rows: searches } = await client.query(
      `SELECT ss.*, u.email, u.phone_number
       FROM saved_searches ss
       JOIN users u ON u.id = ss.user_id
       WHERE ss.alerts_enabled = TRUE AND ss.paused_at IS NULL`
    );
    let sent = 0;
    for (const s of searches) {
      const filters = s.filters || {};
      const city = filters.city || filters.location || null;
      const sinceTs = s.last_digest_date ? new Date(s.last_digest_date) : new Date(Date.now() - 86400000);
      const { rows: matches } = await client.query(
        `SELECT id, title, city FROM properties
         WHERE deleted_at IS NULL
           AND (is_deleted IS FALSE OR is_deleted IS NULL)
           AND LOWER(COALESCE(status,'')) IN ('approved','active','live','active_vacant')
           AND COALESCE(approved_at, updated_at, created_at) >= $1
           AND ($2::text IS NULL OR LOWER(COALESCE(city,'')) LIKE '%' || LOWER($2) || '%')
         LIMIT 5`,
        [sinceTs, city]
      );
      if (matches.length > 0) {
        await dispatchNotification(
          {
            userId: s.user_id,
            email: s.email,
            phone: s.phone_number,
            channels: Array.isArray(s.channels) && s.channels.length ? s.channels : ["in_app", "email"],
            type: "saved_search_match",
            eventType: "saved_search_match",
            kind: "update",
            category: "search",
            title: `${matches.length} new listing(s) match "${s.name}"`,
            body: matches.map((m) => `${m.title} (${m.city})`).join(", "),
            link: "/dashboard/tenant/search",
            entityType: "saved_search",
            entityId: s.id,
          },
          client
        );
        await client.query(`UPDATE saved_searches SET last_digest_date = CURRENT_DATE WHERE id = $1`, [s.id]);
        sent++;
      }
    }
    return sent;
  });
}

export async function runRentRemindersAndOverdue() {
  return withAdvisoryLock("rent_reminders_overdue", async (client) => {
    const now = getNow();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

    const { rows: invoices } = await client.query(
      `SELECT ri.*, u.email AS tenant_email, u.phone_number AS tenant_phone,
              p.title AS property_title, l.include_late_fee, l.late_fee_type
       FROM rent_invoices ri
       JOIN users u ON u.id = ri.tenant_id
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN leases l ON l.id = ri.lease_id
       WHERE LOWER(COALESCE(ri.status, '')) NOT IN ('paid', 'void', 'cancelled')
         AND ri.due_date IS NOT NULL`
    );

    let processed = 0;
    for (const inv of invoices) {
      const due = new Date(inv.due_date);
      if (Number.isNaN(due.getTime())) continue;
      const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
      const daysUntilDue = Math.round((dueUtc - todayUtc) / 86400000);
      const daysPastDue = -daysUntilDue;

      // Mark overdue when past due date
      if (daysPastDue > 0 && String(inv.status).toLowerCase() !== "overdue") {
        await client.query(
          `UPDATE rent_invoices SET status = 'overdue', updated_at = NOW() WHERE id = $1`,
          [inv.id]
        );
        processed++;
      }

      // Apply late fee once if >= 3 days overdue and lease includes late fee
      if (daysPastDue >= 3 && (inv.include_late_fee || (inv.late_fee_type && String(inv.late_fee_type) !== "NONE"))) {
        const { rows: lateCheck } = await client.query(
          `SELECT 1 FROM reminder_logs WHERE invoice_id = $1 AND reminder_stage = 'late_fee_applied'`,
          [inv.id]
        );
        if (lateCheck.length === 0) {
          const lateFeeKobo = Math.round(Number(inv.amount_kobo || 0) * 0.05);
          if (lateFeeKobo > 0) {
            await client.query(
              `INSERT INTO invoice_lines (id, invoice_id, type, line_type, description, amount_kobo, payee, sort_order, created_at)
               VALUES (gen_random_uuid(), $1, 'late_fee', 'late_fee', 'Overdue late fee (5%)', $2, 'landlord', 99, NOW())`,
              [inv.id, lateFeeKobo]
            );
            await client.query(
              `UPDATE rent_invoices
               SET amount_kobo = amount_kobo + $1,
                   amount = amount + ($1::numeric / 100),
                   grand_total = grand_total + ($1::numeric / 100),
                   updated_at = NOW()
               WHERE id = $2`,
              [lateFeeKobo, inv.id]
            );
            await client.query(
              `INSERT INTO reminder_logs (id, invoice_id, offset_days, reminder_stage, channel)
               VALUES (gen_random_uuid(), $1, $2, 'late_fee_applied', 'in_app')
               ON CONFLICT DO NOTHING`,
              [inv.id, daysPastDue]
            );
          }
        }
      }

      // Determine reminder schedule bucket: 7d, 1d, 0d, +3d, +7d
      let reminderKey = null;
      let offsetDays = 0;
      let reminderTitle = null;
      let reminderBody = null;
      if (daysUntilDue === 7) {
        reminderKey = "due_7d";
        offsetDays = -7;
        reminderTitle = "Rent due in 7 days";
        reminderBody = `Your rent invoice (${inv.invoice_number}) for ${inv.property_title || "your home"} is due in 7 days.`;
      } else if (daysUntilDue === 1) {
        reminderKey = "due_1d";
        offsetDays = -1;
        reminderTitle = "Rent due tomorrow";
        reminderBody = `Your rent invoice (${inv.invoice_number}) is due tomorrow.`;
      } else if (daysUntilDue === 0) {
        reminderKey = "due_0d";
        offsetDays = 0;
        reminderTitle = "Rent due today";
        reminderBody = `Your rent invoice (${inv.invoice_number}) is due today. Pay securely through Lodale.`;
      } else if (daysPastDue >= 3 && daysPastDue < 7) {
        reminderKey = "overdue_3d";
        offsetDays = 3;
        reminderTitle = "Rent invoice overdue";
        reminderBody = `Your rent invoice (${inv.invoice_number}) is ${daysPastDue} days overdue.`;
      } else if (daysPastDue >= 7) {
        reminderKey = "overdue_7d";
        offsetDays = 7;
        reminderTitle = "Urgent: Rent 7+ days overdue";
        reminderBody = `Your rent invoice (${inv.invoice_number}) is ${daysPastDue} days overdue.`;
      }

      if (reminderKey) {
        const { rows: existingRem } = await client.query(
          `SELECT id FROM reminder_logs WHERE invoice_id = $1 AND reminder_stage = $2 LIMIT 1`,
          [inv.id, reminderKey]
        );
        if (existingRem.length === 0) {
          await client.query(
            `INSERT INTO reminder_logs (id, invoice_id, offset_days, reminder_stage, channel)
             VALUES (gen_random_uuid(), $1, $2, $3, 'email')
             ON CONFLICT DO NOTHING`,
            [inv.id, offsetDays, reminderKey]
          );
          await dispatchNotification(
            {
              userId: inv.tenant_id,
              email: inv.tenant_email,
              phone: inv.tenant_phone,
              channels: ["in_app", "email"],
              type: `rent_reminder_${reminderKey}`,
              eventType: "rent_reminder",
              kind: "action",
              category: "finance",
              title: reminderTitle,
              body: reminderBody,
              link: "/dashboard/tenant/receipts",
              referenceType: "invoice",
              referenceId: inv.id,
              entityType: "invoice",
              entityId: inv.id,
            },
            client
          );
          if (daysPastDue >= 3 && inv.landlord_id) {
            await dispatchNotification(
              {
                userId: inv.landlord_id,
                landlordId: inv.landlord_id,
                channels: ["in_app"],
                type: `rent_overdue_${reminderKey}`,
                eventType: "rent_overdue",
                kind: "update",
                category: "finance",
                title: `Overdue rent invoice (${inv.invoice_number})`,
                body: `Invoice ${inv.invoice_number} for ${inv.property_title || "property"} is ${daysPastDue} days overdue.`,
                link: "/dashboard/landlord/finance/receipts",
                referenceType: "invoice",
                referenceId: inv.id,
                entityType: "invoice",
                entityId: inv.id,
              },
              client
            );
          }
          processed++;
        }
      }
    }
    return processed;
  });
}

export async function runMaintenanceAutoClose() {
  return withAdvisoryLock("maintenance_auto_close", async (client) => {
    const now = getNow();
    const { rowCount } = await client.query(
      `UPDATE maintenance_requests
       SET status = 'closed', updated_at = NOW()
       WHERE status = 'resolved' AND auto_close_at IS NOT NULL AND auto_close_at <= $1`,
      [now]
    );
    return rowCount || 0;
  });
}

export async function runAutoPauseSearches() {
  return withAdvisoryLock("auto_pause_searches", async (client) => {
    const now = getNow();
    const { rowCount } = await client.query(
      `UPDATE saved_searches
       SET paused_at = $1, pause_reason = 'inactive_60_days', alerts_enabled = FALSE
       WHERE paused_at IS NULL AND last_active_at < ($1::timestamptz - INTERVAL '60 days')`,
      [now]
    );
    return rowCount;
  });
}

export async function runOfferExpiry() {
  return withAdvisoryLock("offer_expiry", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `UPDATE property_applications
       SET status = 'withdrawn', rejection_reason = COALESCE(rejection_reason, 'Offer expired after 72 hours')
       WHERE status = 'approved' AND offer_expires_at IS NOT NULL AND offer_expires_at < $1
       RETURNING id, tenant_id`,
      [now]
    );
    for (const row of rows) {
      await dispatchNotification(
        {
          userId: row.tenant_id,
          type: "offer_expired",
          eventType: "offer_expiring",
          kind: "update",
          category: "applications",
          title: "Rental offer expired",
          body: "Your 72-hour acceptance window has elapsed.",
          link: "/dashboard/tenant/applications",
          entityType: "application",
          entityId: row.id,
        },
        client
      );
    }
    return rows.length;
  });
}

export async function runLeaseExpiryAlerts() {
  return withAdvisoryLock("lease_expiry_alerts", async (client) => {
    const now = getNow();
    const todayStr = now.toISOString().slice(0, 10);
    const { rows } = await client.query(
      `SELECT l.id, l.tenant_id, l.landlord_id, l.end_date, p.title,
              (l.end_date - $1::date) AS days_left
       FROM leases l
       JOIN properties p ON p.id = l.property_id
       WHERE l.deleted_at IS NULL AND l.status IN ('active', 'fully_signed', 'signed')
         AND l.end_date IS NOT NULL
         AND (l.end_date - $1::date) IN (90, 30)`,
      [todayStr]
    );
    for (const l of rows) {
      for (const uid of [l.tenant_id, l.landlord_id]) {
        await dispatchNotification(
          {
            userId: uid,
            type: "lease_expiring",
            eventType: "lease_expiring",
            kind: "update",
            category: "documents",
            title: `Lease ending in ${l.days_left} days`,
            body: `The lease for ${l.title} ends on ${l.end_date}.`,
            link: "/dashboard/tenant/documents",
            entityType: "lease",
            entityId: l.id,
          },
          client
        );
      }
    }
    return rows.length;
  });
}

export async function runAllJobs() {
  const results = {};
  results.saved_search_alerts = await runSavedSearchAlerts();
  results.rent_reminders_overdue = await runRentRemindersAndOverdue();
  results.maintenance_auto_close = await runMaintenanceAutoClose();
  results.auto_pause_searches = await runAutoPauseSearches();
  results.offer_expiry = await runOfferExpiry();
  results.lease_expiry_alerts = await runLeaseExpiryAlerts();
  logInfo("worker.tick", results);
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const runOnce = process.argv.includes("--once");
  if (runOnce) {
    runAllJobs()
      .then(() => pool.end())
      .catch((err) => {
        logError("worker.fatal", { error: err.message });
        process.exit(1);
      });
  } else {
    logInfo("worker.started", { intervalMs: 60000 });
    runAllJobs().catch((err) => logError("worker.tick.error", { error: err.message }));
    setInterval(() => {
      runAllJobs().catch((err) => logError("worker.tick.error", { error: err.message }));
    }, 60000);
  }
}
