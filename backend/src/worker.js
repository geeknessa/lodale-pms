import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { pool } from "./db/db.js";
import { dispatchNotification, writeOutbox } from "./services/notificationDispatcher.js";
import { deleteStoredFile } from "./services/storageService.js";
import { isLagosQuietHours } from "./services/notificationCatalog.js";
import { getNow } from "./utils/clock.js";
import { logError, logInfo } from "./utils/logger.js";
import { generateInvoicesForLease } from "./services/billingService.js";
import { verifyTransaction } from "./services/paystackClient.js";
import { applyPaymentSettlement } from "./services/paymentSettlementService.js";
import { ensureTenantReceiptPdf } from "./documents/receiptPdf.js";
import { recomputeUserScore } from "./services/scoresService.js";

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
       SET status = 'offer_expired', closed_reason = COALESCE(closed_reason, 'Offer expired after acceptance window'), updated_at = NOW()
       WHERE LOWER(status) IN ('approved', 'offer_sent') AND offer_expires_at IS NOT NULL AND offer_expires_at < $1
       RETURNING id, tenant_id, landlord_id`,
      [now]
    );
    for (const row of rows) {
      await client.query(
        `INSERT INTO application_events (application_id, type, data) VALUES ($1, 'offer_expired', '{}'::jsonb)`,
        [row.id]
      ).catch(() => { });
      for (const uid of [row.tenant_id, row.landlord_id].filter(Boolean)) {
        await dispatchNotification(
          {
            userId: uid,
            type: "offer_expired",
            eventKey: "offer_expired",
            eventType: "offer_expired",
            kind: "update",
            category: "applications",
            title: "Rental offer expired",
            body: "The rental offer acceptance window has elapsed.",
            link: "/dashboard/tenant/applications",
            entityType: "application",
            entityId: row.id,
          },
          client
        );
      }
    }
    return rows.length;
  });
}

export async function runGuarantorExpiry() {
  return withAdvisoryLock("guarantor_expiry", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `UPDATE guarantor_requests
       SET status = 'expired'
       WHERE status = 'sent' AND expires_at < $1
       RETURNING id, application_id, name`,
      [now]
    );
    for (const row of rows) {
      const { rows: appRows } = await client.query(
        `SELECT pa.tenant_id, p.landlord_id, p.title FROM property_applications pa JOIN properties p ON p.id = pa.property_id WHERE pa.id = $1`,
        [row.application_id]
      );
      if (appRows[0]) {
        for (const uid of [appRows[0].tenant_id, appRows[0].landlord_id]) {
          await dispatchNotification(
            {
              userId: uid,
              type: "guarantor_expired",
              eventKey: "guarantor_expired",
              kind: "update",
              category: "applications",
              title: "Guarantor link expired",
              body: `Guarantor confirmation link for ${row.name} (${appRows[0].title}) expired after 5 days.`,
              entityType: "application",
              entityId: row.application_id,
            },
            client
          );
        }
      }
    }
    return rows.length;
  });
}

export async function runTenancyStart() {
  return withAdvisoryLock("tenancy_start", async (client) => {
    const now = getNow();
    const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
    // Activate ready (or signed+paid pending) tenancies whose start_date <= today AND move-in payment is confirmed
    const { rows: readyList } = await client.query(
      `SELECT t.*, p.title AS property_title
       FROM tenancies t
       LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id)
       WHERE (
         LOWER(t.status) = 'ready'
         OR (
           LOWER(t.status) = 'pending'
           AND EXISTS (
             SELECT 1 FROM leases l
             WHERE l.tenancy_id = t.id
               AND LOWER(COALESCE(l.status, '')) IN ('ready_for_move_in', 'fully_signed', 'signed', 'executed')
           )
         )
       )
         AND t.start_date IS NOT NULL
         AND t.start_date <= $1::date
         AND EXISTS (
           SELECT 1 FROM rent_invoices ri
           WHERE (ri.lease_id IN (SELECT id FROM leases WHERE tenancy_id = t.id) OR ri.tenancy_id = t.id)
             AND LOWER(COALESCE(ri.status, '')) = 'paid'
         )
         AND NOT EXISTS (
           SELECT 1 FROM rent_invoices ri
           WHERE (ri.lease_id IN (SELECT id FROM leases WHERE tenancy_id = t.id) OR ri.tenancy_id = t.id)
             AND LOWER(COALESCE(ri.invoice_type, '')) = 'move_in'
             AND LOWER(COALESCE(ri.status, '')) <> 'paid'
         )`,
      [todayStr]
    );
    let activated = 0;
    for (const t of readyList) {
      await client.query(`UPDATE tenancies SET status = 'active', activated_at = NOW(), updated_at = NOW() WHERE id = $1`, [t.id]);
      await client.query(`UPDATE leases SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW() WHERE tenancy_id = $1`, [t.id]);
      if (t.unit_id) {
        await client.query(`UPDATE property_units SET status = 'occupied', occupancy = 'occupied' WHERE id = $1`, [t.unit_id]);
      }
      if (t.application_id) {
        await client.query(`UPDATE property_applications SET status = 'active', updated_at = NOW() WHERE id = $1`, [t.application_id]);
      }
      // Close competing open applications on the same unit
      if (t.unit_id) {
        const { rows: competing } = await client.query(
          `UPDATE property_applications
           SET status = 'closed_unit_let', closed_reason = 'Unit no longer available', updated_at = NOW()
           WHERE unit_id = $1 AND tenant_id <> $2
             AND LOWER(COALESCE(status,'')) NOT IN ('rejected','withdrawn','offer_declined','offer_expired','offer_withdrawn','closed_unit_let','active')
           RETURNING id, tenant_id`,
          [t.unit_id, t.tenant_id]
        );
        for (const c of competing) {
          await dispatchNotification(
            {
              userId: c.tenant_id,
              type: "unit_no_longer_available",
              eventKey: "unit_no_longer_available",
              kind: "update",
              category: "applications",
              title: "Unit no longer available",
              body: `The unit you applied for at ${t.property_title || "this property"} has been let.`,
              link: "/dashboard/tenant/applications",
              entityType: "application",
              entityId: c.id,
            },
            client
          );
        }
      }

      const propId = t.property_id || t.listing_id;
      const { rows: mgrRows } = propId
        ? await client.query(
          `SELECT manager_user_id FROM manager_access
             WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL
               AND (property_ids IS NULL OR cardinality(property_ids) = 0 OR $2::uuid = ANY(property_ids))`,
          [t.landlord_id, propId]
        )
        : { rows: [] };
      const managerIds = mgrRows.map((m) => m.manager_user_id);

      for (const uid of [t.tenant_id, t.landlord_id, ...managerIds].filter(Boolean)) {
        const isTenantRecip = uid === t.tenant_id;
        const isManagerRecip = managerIds.includes(uid);
        await dispatchNotification(
          {
            userId: uid,
            landlordId: isTenantRecip ? null : t.landlord_id,
            type: "tenancy_started",
            eventKey: "tenancy_started",
            kind: "update",
            category: "documents",
            title: isTenantRecip ? "Welcome home! Tenancy started" : "Tenancy is now active",
            body: `Tenancy for ${t.property_title || "the property"} is now active.`,
            link: isTenantRecip
              ? "/dashboard/tenant/documents"
              : isManagerRecip
                ? "/dashboard/manager/tenants"
                : "/dashboard/landlord/tenants",
            entityType: "tenancy",
            entityId: t.id,
          },
          client
        );
      }
      activated++;
    }

    // Also activate any signed/ready_for_move_in leases without an unactivated tenancy row whose start_date <= today & paid
    const { rows: standaloneLeases } = await client.query(
      `UPDATE leases l
       SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW()
       WHERE LOWER(COALESCE(l.status, '')) IN ('ready_for_move_in', 'fully_signed', 'signed', 'executed')
         AND l.start_date IS NOT NULL
         AND l.start_date <= $1::date
         AND EXISTS (
           SELECT 1 FROM rent_invoices ri
           WHERE ri.lease_id = l.id AND LOWER(COALESCE(ri.status, '')) = 'paid'
         )
         AND NOT EXISTS (
           SELECT 1 FROM rent_invoices ri
           WHERE ri.lease_id = l.id AND LOWER(COALESCE(ri.invoice_type, '')) = 'move_in'
             AND LOWER(COALESCE(ri.status, '')) <> 'paid'
         )
       RETURNING l.id, l.tenancy_id`,
      [todayStr]
    );
    for (const sl of standaloneLeases) {
      if (sl.tenancy_id) {
        await client.query(
          `UPDATE tenancies SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW()
           WHERE id = $1 AND LOWER(COALESCE(status, '')) IN ('pending', 'ready')`,
          [sl.tenancy_id]
        );
      }
      activated++;
    }

    return activated;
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

export async function runScheduledJobsQueue() {
  return withAdvisoryLock("scheduled_jobs_runner", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `SELECT * FROM scheduled_jobs
       WHERE status = 'pending' AND due_at <= $1
       ORDER BY due_at ASC
       LIMIT 50`,
      [now]
    );
    let processed = 0;
    for (const job of rows) {
      try {
        const p = job.payload || {};
        if (p.notification) {
          await dispatchNotification(p.notification, client);
        }
        await client.query(
          `UPDATE scheduled_jobs SET status = 'done', attempts = attempts + 1, updated_at = NOW() WHERE id = $1`,
          [job.id]
        );
        processed++;
      } catch (err) {
        await client.query(
          `UPDATE scheduled_jobs
           SET attempts = attempts + 1,
               last_error = $2,
               status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END,
               updated_at = NOW()
           WHERE id = $1`,
          [job.id, err.message]
        );
      }
    }
    return processed;
  });
}

export async function runNotificationDelivery() {
  return withAdvisoryLock("notification_delivery", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `SELECT * FROM notification_deliveries
       WHERE status = 'queued' AND (next_retry_at IS NULL OR next_retry_at <= $1)
       ORDER BY created_at ASC
       LIMIT 100`,
      [now]
    );
    let sent = 0;
    for (const d of rows) {
      try {
        const file = writeOutbox(d.channel, {
          to: d.recipient_contact,
          userId: d.user_id,
          title: d.subject,
          body: d.body,
          deliveryId: d.id,
        });
        await client.query(
          `UPDATE notification_deliveries
           SET status = 'sent', sent_at = NOW(), provider_id = $2, attempts = attempts + 1
           WHERE id = $1`,
          [d.id, `outbox:${file}`]
        );
        sent++;
      } catch (err) {
        await client.query(
          `UPDATE notification_deliveries
           SET attempts = attempts + 1,
               error = $2,
               status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'queued' END,
               next_retry_at = NOW() + INTERVAL '5 minutes'
           WHERE id = $1`,
          [d.id, err.message]
        );
      }
    }
    return sent;
  });
}

export async function runQuietHoursRelease() {
  return withAdvisoryLock("quiet_hours_release", async (client) => {
    const now = getNow();
    if (isLagosQuietHours(now)) return 0;
    const { rowCount } = await client.query(
      `UPDATE notification_deliveries
       SET status = 'queued', next_retry_at = NOW(), updated_at = NOW()
       WHERE status = 'held_quiet_hours'`
    );
    return rowCount || 0;
  });
}

export async function runOrphanFilesCleanup() {
  return withAdvisoryLock("orphan_files_cleanup", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `SELECT id, storage_key FROM files
       WHERE attached_at IS NULL
         AND deleted_at IS NULL
         AND purpose NOT IN ('receipts', 'leases', 'invoices', 'id-documents')
         AND created_at < ($1::timestamptz - INTERVAL '24 hours')
       LIMIT 100`,
      [now]
    );
    for (const f of rows) {
      deleteStoredFile(f.storage_key);
      await client.query(`DELETE FROM files WHERE id = $1`, [f.id]);
    }
    return rows.length;
  });
}

export async function runRecycleBinPurge() {
  return withAdvisoryLock("recycle_bin_purge", async (client) => {
    const now = getNow();
    // Never purge financial records, signed leases, or receipts
    const { rows } = await client.query(
      `SELECT id, storage_key FROM files
       WHERE deleted_at IS NOT NULL
         AND deleted_at < ($1::timestamptz - INTERVAL '30 days')
         AND purpose NOT IN ('receipts', 'leases', 'invoices')
       LIMIT 100`,
      [now]
    );
    for (const f of rows) {
      deleteStoredFile(f.storage_key);
      await client.query(`DELETE FROM files WHERE id = $1`, [f.id]);
    }
    return rows.length;
  });
}

export async function runTokenCleanup() {
  return withAdvisoryLock("token_cleanup", async (client) => {
    const now = getNow();
    let total = 0;
    const r1 = await client.query(`DELETE FROM refresh_tokens WHERE expires_at < $1 OR (revoked_at IS NOT NULL AND revoked_at < ($1::timestamptz - INTERVAL '7 days'))`, [now]);
    const r2 = await client.query(`DELETE FROM password_reset_tokens WHERE expires_at < $1`, [now]);
    const r3 = await client.query(`DELETE FROM email_verifications WHERE expires_at < $1`, [now]);
    const r4 = await client.query(`DELETE FROM idempotency_keys WHERE expires_at < $1`, [now]);
    const r5 = await client.query(`DELETE FROM used_identity_tokens WHERE used_at < ($1::timestamptz - INTERVAL '7 days')`, [now]);
    total += (r1.rowCount || 0) + (r2.rowCount || 0) + (r3.rowCount || 0) + (r4.rowCount || 0) + (r5.rowCount || 0);
    return total;
  });
}

export async function runInvoiceGeneration() {
  return withAdvisoryLock("invoice_generation", async (client) => {
    const now = getNow();
    const horizon = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);
    const { rows: leases } = await client.query(
      `SELECT * FROM leases
       WHERE deleted_at IS NULL
         AND LOWER(COALESCE(status,'')) IN ('active', 'fully_signed')
         AND (start_date IS NULL OR start_date <= $1::date)`,
      [horizon]
    );
    let created = 0;
    for (const l of leases) {
      const gen = await generateInvoicesForLease(client, l);
      created += gen.length;
    }
    return created;
  });
}

export async function runPendingPaymentsRecheck() {
  return withAdvisoryLock("pending_payments_recheck", async (client) => {
    const { rows: pending } = await client.query(
      `SELECT * FROM payment_transactions
       WHERE LOWER(status) IN ('pending', 'initiated')
         AND created_at > NOW() - INTERVAL '24 hours'
       ORDER BY created_at ASC LIMIT 50`
    );
    let settled = 0;
    for (const txn of pending) {
      const verified = await verifyTransaction(txn.reference).catch(() => null);
      if (verified && verified.status === "success") {
        await applyPaymentSettlement(client, {
          reference: txn.reference,
          amountKobo: Number(verified.amount),
          currency: verified.currency || "NGN",
          channel: verified.channel || "paystack",
          providerRef: String(verified.id || verified.reference || ""),
          paystackFeeKobo: verified.fees !== undefined ? Number(verified.fees) : null,
        });
        settled++;
      }
    }
    return settled;
  });
}

export async function runPaymentExpiry() {
  return withAdvisoryLock("payment_expiry", async (client) => {
    const now = getNow();
    const { rowCount } = await client.query(
      `UPDATE payment_transactions
       SET status = 'expired', failure_reason = COALESCE(failure_reason, 'Payment session expired after 24 hours'), updated_at = NOW()
       WHERE LOWER(status) IN ('initiated', 'pending')
         AND COALESCE(initiated_at, created_at) < ($1::timestamptz - INTERVAL '24 hours')`,
      [now]
    );
    return rowCount || 0;
  });
}

export async function runReceiptPdfRendering() {
  return withAdvisoryLock("receipt_pdf_rendering", async (client) => {
    const { rows } = await client.query(
      `SELECT id FROM receipts WHERE pdf_file_id IS NULL ORDER BY created_at ASC LIMIT 50`
    );
    let rendered = 0;
    for (const r of rows) {
      await ensureTenantReceiptPdf(client, r.id);
      rendered++;
    }
    return rendered;
  });
}

export async function runReconciliation() {
  return withAdvisoryLock("daily_reconciliation", async (client) => {
    const { rows: runRow } = await client.query(
      `INSERT INTO reconciliation_runs (started_at, status) VALUES (NOW(), 'running') RETURNING id`
    );
    const runId = runRow[0].id;
    const { rows: txns } = await client.query(
      `SELECT pt.id, pt.reference, pt.amount_kobo, pt.platform_fee_kobo, pt.landlord_net_kobo, pt.status,
              (SELECT COUNT(*)::int FROM receipts r WHERE r.transaction_id = pt.id AND r.reversal_of IS NULL) AS receipt_count,
              (SELECT COALESCE(SUM(fee_kobo), 0)::bigint FROM platform_fee_ledger pfl WHERE pfl.payment_id = pt.id AND pfl.status = 'earned') AS ledger_fee
       FROM payment_transactions pt
       WHERE pt.status = 'success'
       ORDER BY pt.created_at DESC LIMIT 500`
    );
    const mismatches = [];
    for (const t of txns) {
      if (Number(t.landlord_net_kobo) !== Number(t.amount_kobo) - Number(t.platform_fee_kobo)) {
        mismatches.push({ reference: t.reference, issue: "net_math_mismatch" });
      }
      if (Number(t.receipt_count) < 1) {
        mismatches.push({ reference: t.reference, issue: "missing_receipt" });
      }
      if (Number(t.ledger_fee) !== Number(t.platform_fee_kobo)) {
        mismatches.push({ reference: t.reference, issue: "ledger_fee_mismatch" });
      }
    }
    await client.query(
      `UPDATE reconciliation_runs
       SET finished_at = NOW(), checked_count = $1, mismatch_count = $2, mismatches = $3::jsonb, status = 'completed'
       WHERE id = $4`,
      [txns.length, mismatches.length, JSON.stringify(mismatches), runId]
    );
    return txns.length;
  });
}

export async function runRecurringServices() {
  return withAdvisoryLock("recurring_services", async (client) => {
    const now = getNow();
    const todayStr = now.toISOString().slice(0, 10);
    const { rows } = await client.query(
      `SELECT rs.*, p.title AS property_title
       FROM recurring_services rs
       JOIN properties p ON p.id = rs.property_id
       WHERE rs.paused = FALSE AND rs.next_due_date <= $1::date`,
      [todayStr]
    );
    for (const s of rows) {
      await dispatchNotification(
        {
          userId: s.landlord_id,
          landlordId: s.landlord_id,
          type: "recurring_service_due",
          eventKey: "recurring_service_due",
          kind: "action",
          category: "maintenance",
          title: `Recurring service due: ${s.title}`,
          body: `${s.title} for ${s.property_title} is due on ${s.next_due_date}.`,
          entityType: "recurring_service",
          entityId: s.id,
        },
        client
      );
      const step =
        s.frequency === "weekly" ? "7 days" : s.frequency === "monthly" ? "1 month" : s.frequency === "quarterly" ? "3 months" : "1 year";
      await client.query(
        `UPDATE recurring_services SET next_due_date = (next_due_date + $1::interval)::date, updated_at = NOW() WHERE id = $2`,
        [step, s.id]
      );
    }
    return rows.length;
  });
}

export async function runDoubleBlindReviewReveal() {
  return withAdvisoryLock("double_blind_review_reveal", async (client) => {
    const now = getNow();
    const { rows } = await client.query(
      `UPDATE ratings
       SET status = 'published', published_at = NOW(), revealed_at = NOW()
       WHERE status = 'pending_both' AND created_at <= ($1::timestamptz - INTERVAL '14 days')
       RETURNING id, rater_id, ratee_id, rating_type`,
      [now]
    );
    for (const r of rows) {
      const role = r.rating_type === "tenant_rates_landlord" ? "landlord" : "tenant";
      await recomputeUserScore(client, r.ratee_id, role);
      await notify(
        "review_published",
        {
          recipients: [r.rater_id, r.ratee_id].filter(Boolean),
          entityType: "review",
          entityId: r.id,
          vars: {},
        },
        client
      );
    }
    return rows.length;
  });
}

export async function runAllJobs() {
  const results = {};
  results.scheduled_jobs = await runScheduledJobsQueue();
  results.quiet_hours_release = await runQuietHoursRelease();
  results.notification_delivery = await runNotificationDelivery();
  results.token_cleanup = await runTokenCleanup();
  results.orphan_files_cleanup = await runOrphanFilesCleanup();
  results.recycle_bin_purge = await runRecycleBinPurge();
  results.invoice_generation = await runInvoiceGeneration();
  results.pending_payments_recheck = await runPendingPaymentsRecheck();
  results.payment_expiry = await runPaymentExpiry();
  results.receipt_pdf_rendering = await runReceiptPdfRendering();
  results.reconciliation = await runReconciliation();
  results.recurring_services = await runRecurringServices();
  results.double_blind_review_reveal = await runDoubleBlindReviewReveal();
  results.saved_search_alerts = await runSavedSearchAlerts();
  results.rent_reminders_overdue = await runRentRemindersAndOverdue();
  results.maintenance_auto_close = await runMaintenanceAutoClose();
  results.auto_pause_searches = await runAutoPauseSearches();
  results.offer_expiry = await runOfferExpiry();
  results.guarantor_expiry = await runGuarantorExpiry();
  results.tenancy_start = await runTenancyStart();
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
