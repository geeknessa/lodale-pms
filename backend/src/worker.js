import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { pool } from "./db/db.js";
import { dispatchNotification } from "./services/notificationDispatcher.js";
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
      const { rows: matches } = await client.query(
        `SELECT id, title, city FROM properties
         WHERE deleted_at IS NULL AND LOWER(COALESCE(status,'')) IN ('approved','active','live')
           AND created_at >= COALESCE($1, NOW() - INTERVAL '1 day')
           AND ($2::text IS NULL OR LOWER(city) = LOWER($2))
         LIMIT 5`,
        [s.last_digest_date, city]
      );
      if (matches.length > 0) {
        await dispatchNotification(
          {
            userId: s.user_id,
            email: s.email,
            phone: s.phone_number,
            channels: Array.isArray(s.channels) && s.channels.length ? s.channels : ["in_app"],
            type: "saved_search_match",
            eventType: "saved_search_match",
            title: `${matches.length} new listing(s) match "${s.name}"`,
            body: matches.map((m) => `${m.title} (${m.city})`).join(", "),
            link: "/dashboard/tenant/search",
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

export async function runAutoPauseSearches() {
  return withAdvisoryLock("auto_pause_searches", async (client) => {
    const { rowCount } = await client.query(
      `UPDATE saved_searches
       SET paused_at = NOW(), pause_reason = 'inactive_60_days', alerts_enabled = FALSE
       WHERE paused_at IS NULL AND last_active_at < NOW() - INTERVAL '60 days'`
    );
    return rowCount;
  });
}

export async function runOfferExpiry() {
  return withAdvisoryLock("offer_expiry", async (client) => {
    const { rows } = await client.query(
      `UPDATE property_applications
       SET status = 'withdrawn', rejection_reason = COALESCE(rejection_reason, 'Offer expired after 72 hours')
       WHERE status = 'approved' AND offer_expires_at IS NOT NULL AND offer_expires_at < NOW()
       RETURNING id, tenant_id`
    );
    for (const row of rows) {
      await dispatchNotification(
        {
          userId: row.tenant_id,
          type: "offer_expired",
          eventType: "offer_expiring",
          title: "Rental offer expired",
          body: "Your 72-hour acceptance window has elapsed.",
          link: "/dashboard/tenant/applications",
        },
        client
      );
    }
    return rows.length;
  });
}

export async function runLeaseExpiryAlerts() {
  return withAdvisoryLock("lease_expiry_alerts", async (client) => {
    const { rows } = await client.query(
      `SELECT l.id, l.tenant_id, l.landlord_id, l.end_date, p.title,
              (l.end_date - CURRENT_DATE) AS days_left
       FROM leases l
       JOIN properties p ON p.id = l.property_id
       WHERE l.deleted_at IS NULL AND l.status IN ('active', 'fully_signed', 'signed')
         AND l.end_date IS NOT NULL
         AND (l.end_date - CURRENT_DATE) IN (90, 30)`
    );
    for (const l of rows) {
      for (const uid of [l.tenant_id, l.landlord_id]) {
        await dispatchNotification(
          {
            userId: uid,
            type: "lease_expiring",
            eventType: "lease_expiring",
            title: `Lease ending in ${l.days_left} days`,
            body: `The lease for ${l.title} ends on ${l.end_date}.`,
            link: "/dashboard/tenant/documents",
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

