import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import {
  invalidateUserStatusCache,
  requireAdmin2fa,
  requireAdminSenior,
  requireAuth,
  requireRole,
} from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { idParamSchema } from "../utils/validationSchemas.js";
import { recordAuditLog } from "../services/auditService.js";
import { createSignedFileToken } from "../services/storageService.js";
import { dispatchNotification, notify, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { recomputeUserScore } from "../services/scoresService.js";
import { createRefund } from "../services/paystackClient.js";
import { reverseFeeForRefund } from "../services/paymentSettlementService.js";
import { runReconciliation, runSavedSearchAlerts } from "../worker.js";
import { getMaskedHealthConfig } from "../config/env.js";

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RISKY_SETTINGS_KEYS = new Set(["fees", "payment_partner", "listing_rules", "templates_legal", "legal"]);
const VALID_SETTINGS_KEYS = new Set(["listing_rules", "verification", "fees", "payment_partner", "templates_legal", "admin_roles", "legal"]);
const NON_PURGEABLE_TYPES = new Set(["invoice", "invoices", "payment", "payments", "receipt", "receipts", "lease", "leases", "audit_log", "webhook_event", "fee_ledger"]);

router.use(requireAuth, requireRole("admin"), requireAdmin2fa);

async function countSeniorAdmins(db, excludeUserId = null) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS cnt
     FROM users u
     LEFT JOIN admin_profiles ap ON ap.user_id = u.id
     WHERE u.primary_role = 'admin'
       AND u.deleted_at IS NULL
       AND LOWER(COALESCE(u.account_status, 'active')) = 'active'
       AND LOWER(COALESCE(ap.admin_role, u.admin_role_level, 'senior')) = 'senior'
       AND ($1::uuid IS NULL OR u.id <> $1::uuid)`,
    [excludeUserId]
  );
  return Number(rows[0]?.cnt || 0);
}

// =========================================================================
// 1. OVERVIEW & HEALTH
// =========================================================================

router.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const [uCnt, pCnt, tCnt, revCnt, verCnt, flagLCnt, flagRCnt, supCnt, refCnt, signups] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE deleted_at IS NULL`),
      pool.query(`SELECT COUNT(*)::int AS n FROM properties WHERE deleted_at IS NULL`),
      pool.query(`SELECT COUNT(*)::int AS n FROM tenancies WHERE LOWER(status) = 'active'`),
      pool.query(`SELECT COALESCE(SUM(CASE WHEN status = 'earned' THEN fee_kobo ELSE -fee_kobo END), 0)::bigint AS n FROM platform_fee_ledger`),
      pool.query(`SELECT COUNT(*)::int AS n FROM verification_requests WHERE LOWER(status) = 'pending'`),
      pool.query(`SELECT COUNT(*)::int AS n FROM properties WHERE deleted_at IS NULL AND LOWER(COALESCE(status,'')) IN ('in_review','pending_review','pending')`),
      pool.query(`SELECT COUNT(*)::int AS n FROM ratings WHERE flagged_at IS NOT NULL AND moderated_at IS NULL`),
      pool.query(`SELECT COUNT(*)::int AS n FROM support_tickets WHERE LOWER(status) IN ('open','pending')`),
      pool.query(`SELECT COUNT(*)::int AS n FROM refund_requests WHERE status = 'pending_second_admin'`),
      pool.query(`SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, COUNT(*)::int AS count FROM users WHERE created_at >= NOW() - INTERVAL '14 days' GROUP BY 1 ORDER BY 1 ASC`),
    ]);
    const cfg = getMaskedHealthConfig();
    res.json({
      counts: {
        users: uCnt.rows[0].n,
        properties: pCnt.rows[0].n,
        activeTenancies: tCnt.rows[0].n,
        platformRevenueKobo: Number(revCnt.rows[0].n || 0),
      },
      needsAttention: {
        pendingVerifications: verCnt.rows[0].n,
        flaggedListings: flagLCnt.rows[0].n,
        flaggedReviews: flagRCnt.rows[0].n,
        openSupportTickets: supCnt.rows[0].n,
        pendingRefunds: refCnt.rows[0].n,
      },
      signupsSeries: signups.rows,
      serviceHealth: {
        database: "ok",
        identity: cfg.identity,
        paystack: cfg.paystack,
      },
    });
  })
);

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await pool.query("SELECT 1");
    const { rows: jobRuns } = await pool.query(
      `SELECT id, job_name, status, processed_count, error_message, started_at, finished_at
       FROM job_runs ORDER BY started_at DESC LIMIT 20`
    );
    const cfg = getMaskedHealthConfig();
    res.json({
      ok: true,
      database: "connected",
      identityProvider: cfg.identity,
      paymentsProvider: cfg.payments,
      paystackConfigured: cfg.paystack.configured,
      paystack: cfg.paystack,
      jobRuns,
    });
  })
);

// =========================================================================
// 2. USERS MANAGEMENT
// =========================================================================

router.get(
  "/users/:id",
  asyncHandler(async (req, res, next) => {
    if (!UUID_RE.test(req.params.id)) return next();
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, email, phone_number, phone, primary_role,
              account_status, id_verification_status, verified_full_name, verified_at,
              two_factor_enabled, admin_role_level, suspended_until, suspension_reason,
              created_at, updated_at, deleted_at
       FROM users WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found." } });
    res.json({ user: rows[0] });
  })
);

router.post(
  "/users/:id/suspend",
  validate({
    params: idParamSchema,
    body: z.object({ reason: z.string().min(3).max(500), durationDays: z.number().int().min(1).max(3650).default(30) }),
  }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: { code: "SELF_ACTION_BLOCKED", message: "You cannot suspend your own account." } });
    }
    const updated = await withTransaction(async (tx) => {
      const { rows: uCheck } = await tx.query(`SELECT id, primary_role, account_status FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [req.params.id]);
      if (uCheck.length === 0) {
        const err = new Error("User not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (uCheck[0].primary_role === "admin" && (await countSeniorAdmins(tx, uCheck[0].id)) === 0) {
        const err = new Error("Cannot suspend the last active senior administrator.");
        err.statusCode = 409;
        err.code = "LAST_SENIOR_ADMIN";
        throw err;
      }
      const until = new Date(Date.now() + req.body.durationDays * 86400000);
      const { rows } = await tx.query(
        `UPDATE users SET account_status = 'suspended', suspended_until = $1, suspension_reason = $2, updated_at = NOW()
         WHERE id = $3 RETURNING id, email, account_status, suspended_until, suspension_reason`,
        [until, req.body.reason, req.params.id]
      );
      invalidateUserStatusCache(req.params.id);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.user.suspend",
        targetType: "user",
        targetId: req.params.id,
        reason: req.body.reason,
        after: { account_status: "suspended", durationDays: req.body.durationDays },
        req,
      });
      await notify(
        "account_suspended",
        {
          recipients: [req.params.id],
          actorId: req.user.id,
          entityType: "user",
          entityId: req.params.id,
          vars: { reason: req.body.reason },
        },
        tx
      );
      return rows[0];
    });
    res.json({ user: updated });
  })
);

router.post(
  "/users/:id/reactivate",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE users SET account_status = 'active', suspended_until = NULL, suspension_reason = NULL, updated_at = NOW()
         WHERE id = $1 AND deleted_at IS NULL RETURNING id, email, account_status`,
        [req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("User not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      invalidateUserStatusCache(req.params.id);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.user.reactivate",
        targetType: "user",
        targetId: req.params.id,
        reason: req.body?.reason || "Reactivated by admin",
        req,
      });
      await notify(
        "account_reactivated",
        { recipients: [req.params.id], actorId: req.user.id, entityType: "user", entityId: req.params.id, vars: {} },
        tx
      );
      return rows[0];
    });
    res.json({ user: updated });
  })
);

router.post(
  "/users/:id/password-reset",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT id, email FROM users WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("User not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await tx.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
        [rows[0].id, tokenHash]
      );
      await dispatchNotification(
        {
          userId: rows[0].id,
          email: rows[0].email,
          channels: ["email"],
          type: "password_reset",
          title: "Password reset initiated by Lodale Support",
          body: `Reset your password at /reset-password?token=${rawToken}`,
          metadata: { token: rawToken },
        },
        tx
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.user.password_reset",
        targetType: "user",
        targetId: rows[0].id,
        req,
      });
    });
    res.json({ ok: true });
  })
);

router.post(
  "/users/:id/resend-verification",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT id, email FROM users WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("User not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await tx.query(
        `INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
        [rows[0].id, tokenHash]
      );
      await dispatchNotification(
        {
          userId: rows[0].id,
          email: rows[0].email,
          channels: ["email"],
          type: "email_verification",
          title: "Verify your Lodale email address",
          body: `Confirm your email using /verify-email?token=${rawToken}`,
          metadata: { token: rawToken },
        },
        tx
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.user.resend_verification",
        targetType: "user",
        targetId: rows[0].id,
        req,
      });
    });
    res.json({ ok: true });
  })
);

router.delete(
  "/users/:id",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: { code: "SELF_DELETE_BLOCKED", message: "Administrators cannot delete their own account." } });
    }
    await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT id, primary_role FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("User not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (rows[0].primary_role === "admin" && (await countSeniorAdmins(tx, rows[0].id)) === 0) {
        const err = new Error("Cannot delete the last senior administrator.");
        err.statusCode = 409;
        err.code = "LAST_SENIOR_ADMIN";
        throw err;
      }
      const { rows: activeTen } = await tx.query(
        `SELECT 1 FROM tenancies WHERE (tenant_id = $1 OR landlord_id = $1) AND LOWER(status) = 'active' LIMIT 1`,
        [rows[0].id]
      );
      if (activeTen.length > 0) {
        const err = new Error("Cannot delete user while an active tenancy exists.");
        err.statusCode = 409;
        err.code = "ACTIVE_TENANCY_EXISTS";
        throw err;
      }
      await tx.query(
        `UPDATE users SET deleted_at = NOW(), account_status = 'deactivated', updated_at = NOW() WHERE id = $1`,
        [rows[0].id]
      );
      invalidateUserStatusCache(rows[0].id);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.user.soft_delete",
        targetType: "user",
        targetId: rows[0].id,
        reason: req.body?.reason || "Soft deleted by admin",
        req,
      });
    });
    res.json({ ok: true });
  })
);

// =========================================================================
// 3. VERIFICATIONS (ALTERNATIVE ID)
// =========================================================================

router.get(
  "/verifications/:id/document",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM verification_requests WHERE id = $1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Verification case not found." } });
    const vr = rows[0];
    let storageKey = vr.document_url;
    if (vr.file_id) {
      const { rows: fRows } = await pool.query(`SELECT storage_key FROM files WHERE id = $1`, [vr.file_id]);
      if (fRows[0]) storageKey = fRows[0].storage_key;
    }
    if (!storageKey) return res.status(404).json({ error: { code: "NOT_FOUND", message: "No document attached." } });
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.verification.document_viewed",
      targetType: "verification_request",
      targetId: vr.id,
      req,
    });
    const token = createSignedFileToken(storageKey, 300, { userId: req.user.id });
    res.json({ signedUrl: `/api/files/signed/${token}`, expiresInSeconds: 300 });
  })
);

router.post(
  "/verifications/:id/approve",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE verification_requests SET status = 'approved', reviewer_id = $1, review_note = $2, reviewed_at = NOW()
         WHERE id = $3 RETURNING *`,
        [req.user.id, req.body?.note || null, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Verification case not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const vr = rows[0];
      if (vr.user_id) {
        await tx.query(`UPDATE users SET id_verification_status = 'verified', verified_at = NOW(), updated_at = NOW() WHERE id = $1`, [vr.user_id]);
        invalidateUserStatusCache(vr.user_id);
        await notify("id_document_approved", { recipients: [vr.user_id], actorId: req.user.id, entityType: "verification", entityId: vr.id, vars: {} }, tx);
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.verification.approved",
        targetType: "verification_request",
        targetId: vr.id,
        reason: req.body?.note || null,
        req,
      });
      return vr;
    });
    res.json({ verification: updated });
  })
);

router.post(
  "/verifications/:id/reject",
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(1000) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE verification_requests SET status = 'rejected', reviewer_id = $1, review_note = $2, reviewed_at = NOW()
         WHERE id = $3 RETURNING *`,
        [req.user.id, req.body.reason, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Verification case not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const vr = rows[0];
      if (vr.user_id) {
        await tx.query(`UPDATE users SET id_verification_status = 'rejected', updated_at = NOW() WHERE id = $1`, [vr.user_id]);
        invalidateUserStatusCache(vr.user_id);
        await notify(
          "id_document_rejected",
          { recipients: [vr.user_id], actorId: req.user.id, entityType: "verification", entityId: vr.id, vars: { reason: req.body.reason } },
          tx
        );
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.verification.rejected",
        targetType: "verification_request",
        targetId: vr.id,
        reason: req.body.reason,
        req,
      });
      return vr;
    });
    res.json({ verification: updated });
  })
);

// =========================================================================
// 4. LISTINGS MODERATION & SPOT-CHECK
// =========================================================================

router.get(
  "/listings/spot-check",
  asyncHandler(async (req, res) => {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 5)));
    const { rows } = await pool.query(
      `SELECT p.id, p.title, p.city, p.state, p.status, p.rent_amount_kobo, p.approved_at,
              u.first_name || ' ' || u.last_name AS landlord_name
       FROM properties p
       JOIN users u ON u.id = p.landlord_id
       WHERE p.deleted_at IS NULL AND LOWER(COALESCE(p.status,'')) IN ('live','approved','active_vacant')
       ORDER BY RANDOM() LIMIT $1`,
      [limit]
    );
    res.json({ listings: rows, items: rows });
  })
);

router.get(
  "/listings",
  asyncHandler(async (req, res) => {
    const tab = String(req.query.tab || "all").toLowerCase();
    const where = ["p.deleted_at IS NULL"];
    if (tab === "flagged") {
      where.push(`LOWER(COALESCE(p.status,'')) IN ('in_review','pending_review','pending','changes_requested')`);
    }
    const { rows } = await pool.query(
      `SELECT p.*, u.first_name || ' ' || u.last_name AS landlord_name,
              (SELECT ls.reasons FROM listing_screenings ls WHERE ls.property_id = p.id ORDER BY ls.created_at DESC LIMIT 1) AS screening_reasons
       FROM properties p
       JOIN users u ON u.id = p.landlord_id
       WHERE ${where.join(" AND ")}
       ORDER BY p.created_at DESC LIMIT 100`
    );
    res.json({ listings: rows, items: rows });
  })
);

router.get(
  "/listings/:id",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.*, u.first_name || ' ' || u.last_name AS landlord_name, u.email AS landlord_email
       FROM properties p JOIN users u ON u.id = p.landlord_id WHERE p.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found." } });
    const { rows: screenings } = await pool.query(
      `SELECT * FROM listing_screenings WHERE property_id = $1 ORDER BY created_at DESC`,
      [req.params.id]
    );
    const { rows: units } = await pool.query(`SELECT * FROM property_units WHERE property_id = $1`, [req.params.id]);
    res.json({ listing: rows[0], screenings, units });
  })
);

const LISTING_ACTIONS = {
  approve: { status: "live", eventKey: "listing_approved", needsReason: false },
  "request-changes": { status: "changes_requested", eventKey: "listing_changes_requested", needsReason: true },
  reject: { status: "rejected", eventKey: "listing_rejected", needsReason: true },
  pause: { status: "paused", eventKey: "listing_paused", needsReason: false },
  "take-down": { status: "taken_down", eventKey: "listing_taken_down", needsReason: true },
};

for (const [actionSlug, cfg] of Object.entries(LISTING_ACTIONS)) {
  router.post(
    `/listings/:id/${actionSlug}`,
    validate({ params: idParamSchema }),
    asyncHandler(async (req, res) => {
      const reason = String(req.body?.reason || "").trim();
      if (cfg.needsReason && reason.length < 3) {
        return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "A reason is required for this listing action." } });
      }
      const updated = await withTransaction(async (tx) => {
        const { rows } = await tx.query(
          `UPDATE properties
           SET status = $1::text,
               decision_reason = COALESCE($2, decision_reason),
               approved_at = CASE WHEN $1::text = 'live' THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
               updated_at = NOW()
           WHERE id = $3 AND deleted_at IS NULL RETURNING *`,
          [cfg.status, reason || null, req.params.id]
        );
        if (rows.length === 0) {
          const err = new Error("Listing not found.");
          err.statusCode = 404;
          err.code = "NOT_FOUND";
          throw err;
        }
        await resolveNotificationsForEntity(tx, "property", rows[0].id);
        await recordAuditLog(tx, {
          actorId: req.user.id,
          actorType: "admin",
          action: `admin.listing.${actionSlug}`,
          targetType: "property",
          targetId: rows[0].id,
          reason: reason || null,
          req,
        });
        await notify(
          cfg.eventKey,
          {
            recipients: [rows[0].landlord_id],
            actorId: req.user.id,
            landlordId: rows[0].landlord_id,
            entityType: "property",
            entityId: rows[0].id,
            vars: { property: rows[0].title, reason: reason || "" },
          },
          tx
        );
        return rows[0];
      });
      if (actionSlug === "approve") runSavedSearchAlerts().catch(() => {});
      res.json({ listing: updated });
    })
  );
}

router.post(
  "/listings/:id/feature",
  validate({ params: idParamSchema, body: z.object({ featured: z.boolean().default(true) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE properties SET featured = $1, updated_at = NOW() WHERE id = $2 AND deleted_at IS NULL RETURNING *`,
        [req.body.featured, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Listing not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.listing.feature",
        targetType: "property",
        targetId: rows[0].id,
        after: { featured: req.body.featured },
        req,
      });
      return rows[0];
    });
    res.json({ listing: updated });
  })
);

// =========================================================================
// 5. REVIEWS MODERATION (NEVER EDITS TEXT; RECOMPUTES SCORES)
// =========================================================================

router.post(
  "/reviews/:id/moderate",
  validate({
    params: idParamSchema,
    body: z.object({
      decision: z.enum(["keep", "hide", "request_evidence", "warn", "escalate"]),
      reason: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const isHidden = req.body.decision === "hide";
      const { rows } = await tx.query(
        `UPDATE ratings
         SET is_hidden = CASE WHEN $1::text IN ('hide','keep') THEN $2 ELSE is_hidden END,
             status = CASE WHEN $1::text = 'hide' THEN 'hidden' WHEN $1::text = 'keep' THEN 'published' ELSE status END,
             moderation_action = $1::text,
             moderation_note = COALESCE($3, moderation_note),
             moderated_by = $4,
             moderated_at = NOW()
         WHERE id = $5 RETURNING *`,
        [req.body.decision, isHidden, req.body.reason || null, req.user.id, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Review not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const rev = rows[0];
      const role = rev.rating_type === "tenant_rates_landlord" ? "landlord" : "tenant";
      await recomputeUserScore(tx, rev.ratee_id, role);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: `admin.review.${req.body.decision}`,
        targetType: "review",
        targetId: rev.id,
        reason: req.body.reason || null,
        req,
      });
      if (req.body.decision === "hide") {
        await notify(
          "review_hidden",
          { recipients: [rev.rater_id, rev.ratee_id], actorId: req.user.id, entityType: "review", entityId: rev.id, vars: {} },
          tx
        );
      }
      return rev;
    });
    res.json({ review: updated });
  })
);

// =========================================================================
// 6. SUPPORT TICKETS & SAVED REPLIES
// =========================================================================

router.get(
  "/support",
  asyncHandler(async (req, res) => {
    const params = [];
    const where = [];
    if (req.query.status) {
      params.push(String(req.query.status).toLowerCase());
      where.push(`LOWER(st.status) = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT st.*, u.first_name || ' ' || u.last_name AS user_name, u.email AS user_email
       FROM support_tickets st JOIN users u ON u.id = st.user_id
       ${whereSql}
       ORDER BY st.urgent DESC, st.updated_at DESC LIMIT 100`,
      params
    );
    res.json({ tickets: rows, items: rows });
  })
);

router.get(
  "/support/:id",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT st.*, u.first_name || ' ' || u.last_name AS user_name, u.email AS user_email
       FROM support_tickets st JOIN users u ON u.id = st.user_id WHERE st.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Ticket not found." } });
    const { rows: msgs } = await pool.query(
      `SELECT id, ticket_id, sender_role, COALESCE(body, message) AS body, from_support, internal, created_at
       FROM support_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
      [rows[0].id]
    );
    res.json({ ticket: rows[0], messages: msgs });
  })
);

router.post(
  "/support/:id/reply",
  validate({ params: idParamSchema, body: z.object({ body: z.string().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const msg = await withTransaction(async (tx) => {
      const { rows: tRows } = await tx.query(`SELECT * FROM support_tickets WHERE id = $1`, [req.params.id]);
      if (tRows.length === 0) {
        const err = new Error("Ticket not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `INSERT INTO support_messages (ticket_id, user_id, author_id, sender_role, body, message, from_support, internal)
         VALUES ($1, $2, $3, 'admin', $4, $4, TRUE, FALSE) RETURNING *`,
        [tRows[0].id, tRows[0].user_id, req.user.id, req.body.body]
      );
      await tx.query(`UPDATE support_tickets SET status = 'in_progress', updated_at = NOW() WHERE id = $1`, [tRows[0].id]);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.support.reply",
        targetType: "support_ticket",
        targetId: tRows[0].id,
        req,
      });
      await notify(
        "support_reply_from_admin",
        { recipients: [tRows[0].user_id], actorId: req.user.id, entityType: "support_ticket", entityId: tRows[0].id, vars: { subject: tRows[0].subject } },
        tx
      );
      return rows[0];
    });
    res.status(201).json({ message: msg });
  })
);

router.post(
  "/support/:id/note",
  validate({ params: idParamSchema, body: z.object({ body: z.string().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const note = await withTransaction(async (tx) => {
      const { rows: tRows } = await tx.query(`SELECT * FROM support_tickets WHERE id = $1`, [req.params.id]);
      if (tRows.length === 0) {
        const err = new Error("Ticket not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `INSERT INTO support_messages (ticket_id, user_id, author_id, sender_role, body, message, from_support, internal)
         VALUES ($1, $2, $3, 'admin', $4, $4, TRUE, TRUE) RETURNING *`,
        [tRows[0].id, tRows[0].user_id, req.user.id, req.body.body]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.support.note",
        targetType: "support_ticket",
        targetId: tRows[0].id,
        req,
      });
      return rows[0];
    });
    res.status(201).json({ note });
  })
);

router.post(
  "/support/:id/assign",
  validate({ params: idParamSchema, body: z.object({ assigneeId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE support_tickets SET assignee_id = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.assigneeId, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Ticket not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.support.assign",
        targetType: "support_ticket",
        targetId: rows[0].id,
        after: { assigneeId: req.body.assigneeId },
        req,
      });
      return rows[0];
    });
    res.json({ ticket: updated });
  })
);

router.post(
  "/support/:id/priority",
  validate({ params: idParamSchema, body: z.object({ priority: z.enum(["low", "normal", "high", "urgent"]) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE support_tickets SET priority = $1, urgent = ($1 = 'urgent'), updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.priority, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Ticket not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.support.priority",
        targetType: "support_ticket",
        targetId: rows[0].id,
        after: { priority: req.body.priority },
        req,
      });
      return rows[0];
    });
    res.json({ ticket: updated });
  })
);

router.post(
  "/support/:id/resolve",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE support_tickets SET status = 'resolved', resolved_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Ticket not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.support.resolve",
        targetType: "support_ticket",
        targetId: rows[0].id,
        req,
      });
      return rows[0];
    });
    res.json({ ticket: updated });
  })
);

router.get(
  "/saved-replies",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(`SELECT * FROM saved_replies ORDER BY created_at DESC`);
    res.json({ savedReplies: rows, items: rows });
  })
);

router.post(
  "/saved-replies",
  validate({ body: z.object({ title: z.string().min(2).max(150), body: z.string().min(2).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const created = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO saved_replies (admin_id, title, body) VALUES ($1, $2, $3) RETURNING *`,
        [req.user.id, req.body.title, req.body.body]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.saved_reply.created",
        targetType: "saved_reply",
        targetId: rows[0].id,
        req,
      });
      return rows[0];
    });
    res.status(201).json({ savedReply: created });
  })
);

// =========================================================================
// 7. PAYMENTS, PAYOUTS, DISPUTES, REFUNDS & RECONCILE
// =========================================================================

router.get(
  "/payments/stats",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total_count,
              COALESCE(SUM(CASE WHEN status = 'success' THEN amount_kobo ELSE 0 END), 0)::bigint AS gross_kobo,
              COALESCE(SUM(CASE WHEN status = 'success' THEN platform_fee_kobo ELSE 0 END), 0)::bigint AS fee_kobo,
              COALESCE(SUM(CASE WHEN status = 'success' THEN landlord_net_kobo ELSE 0 END), 0)::bigint AS net_kobo,
              COUNT(*) FILTER (WHERE fee_below_processing_cost = TRUE)::int AS fee_below_processing_cost_count,
              COUNT(*) FILTER (WHERE status = 'needs_review')::int AS needs_review_count
       FROM payment_transactions`
    );
    const s = rows[0];
    res.json({
      totalCount: s.total_count,
      grossKobo: Number(s.gross_kobo),
      platformFeeKobo: Number(s.fee_kobo),
      landlordNetKobo: Number(s.net_kobo),
      feeBelowProcessingCostCount: s.fee_below_processing_cost_count,
      needsReviewCount: s.needs_review_count,
    });
  })
);

router.get(
  "/payments/export",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT reference, status, amount_kobo, platform_fee_kobo, landlord_net_kobo, channel, fee_below_processing_cost, verified_at
       FROM payment_transactions ORDER BY created_at DESC LIMIT 1000`
    );
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.payments.export_csv",
      targetType: "payment_transactions",
      metadata: { rowCount: rows.length },
      req,
    });
    const header = "reference,status,gross_kobo,fee_kobo,net_kobo,channel,fee_below_processing_cost,verified_at";
    const lines = [
      header,
      ...rows.map((r) =>
        [r.reference, r.status, r.amount_kobo, r.platform_fee_kobo, r.landlord_net_kobo, r.channel, r.fee_below_processing_cost, r.verified_at || ""]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.send(lines.join("\n"));
  })
);

router.get(
  "/payments",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT id, reference, tenant_id, landlord_id, status, amount_kobo, platform_fee_bps, fee_basis_kobo,
              platform_fee_kobo, landlord_net_kobo, paystack_fee_kobo, fee_below_processing_cost AS "feeBelowProcessingCost",
              channel, provider, split_skipped, refund_status, disputed, needs_review_reason, verified_at, created_at
       FROM payment_transactions ORDER BY created_at DESC LIMIT 200`
    );
    res.json({ payments: rows, items: rows });
  })
);

router.get(
  "/payments/:id",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, reference, tenant_id, landlord_id, invoice_ids, status, amount_kobo, platform_fee_bps, fee_basis_kobo,
              platform_fee_kobo, landlord_net_kobo, paystack_fee_kobo, fee_below_processing_cost AS "feeBelowProcessingCost",
              channel, provider, provider_ref, split_skipped, refund_status, disputed, needs_review_reason, verified_at, created_at
       FROM payment_transactions WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Payment not found." } });
    res.json({ payment: rows[0] });
  })
);

router.get(
  "/payouts",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT p.*, u.first_name || ' ' || u.last_name AS landlord_name
       FROM payouts p JOIN users u ON u.id = p.landlord_id ORDER BY p.created_at DESC LIMIT 200`
    );
    res.json({ payouts: rows, items: rows });
  })
);

router.get(
  "/disputes",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT d.*, u.first_name || ' ' || u.last_name AS raised_by_name
       FROM disputes d JOIN users u ON u.id = d.raised_by ORDER BY d.created_at DESC LIMIT 200`
    );
    res.json({ disputes: rows, items: rows });
  })
);

router.post(
  "/refunds",
  validate({
    body: z.object({
      paymentId: z.string().uuid().optional(),
      transactionId: z.string().uuid().optional(),
      amountKobo: z.number().int().positive().optional(),
      reason: z.string().min(3).max(500),
    }),
  }),
  asyncHandler(async (req, res) => {
    const txnId = req.body.paymentId || req.body.transactionId;
    if (!txnId) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "paymentId is required." } });
    const created = await withTransaction(async (tx) => {
      const { rows: txRows } = await tx.query(`SELECT * FROM payment_transactions WHERE id = $1 FOR UPDATE`, [txnId]);
      if (txRows.length === 0) {
        const err = new Error("Payment not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const txn = txRows[0];
      const amt = req.body.amountKobo ? Math.min(req.body.amountKobo, Number(txn.amount_kobo)) : Number(txn.amount_kobo);
      const { rows } = await tx.query(
        `INSERT INTO refund_requests (transaction_id, amount_kobo, reason, requested_by_id, status)
         VALUES ($1, $2, $3, $4, 'pending_second_admin') RETURNING *`,
        [txn.id, amt, req.body.reason, req.user.id]
      );
      await tx.query(`UPDATE payment_transactions SET refund_status = 'pending_second_admin', updated_at = NOW() WHERE id = $1`, [txn.id]);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.refund.requested",
        targetType: "refund",
        targetId: rows[0].id,
        reason: req.body.reason,
        req,
      });
      return rows[0];
    });
    res.status(201).json({ refund: created });
  })
);

router.post(
  "/refunds/:id/approve",
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM refund_requests WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Refund not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const rf = rows[0];
      if (String(rf.requested_by_id) === String(req.user.id)) {
        const err = new Error("A second, different admin must approve this refund.");
        err.statusCode = 403;
        err.code = "SECOND_ADMIN_REQUIRED";
        throw err;
      }
      if (rf.status !== "pending_second_admin") {
        const err = new Error("Refund is already decided.");
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const { rows: pRows } = await tx.query(`SELECT reference FROM payment_transactions WHERE id = $1`, [rf.transaction_id]);
      const ps = await createRefund({ transactionReference: pRows[0].reference, amountKobo: rf.amount_kobo }).catch(() => ({ id: `rf_${Date.now()}` }));
      const rev = await reverseFeeForRefund(tx, { transactionId: rf.transaction_id, refundAmountKobo: Number(rf.amount_kobo), reason: rf.reason });
      const { rows: upd } = await tx.query(
        `UPDATE refund_requests SET status = 'processed', approved_by_id = $1, provider_refund_ref = $2, decided_at = NOW() WHERE id = $3 RETURNING *`,
        [req.user.id, String(ps?.id || "processed"), rf.id]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.refund.approved",
        targetType: "refund",
        targetId: rf.id,
        reason: rf.reason,
        after: { reversedFeeKobo: rev.reversedFeeKobo },
        req,
      });
      return { refund: upd[0], reversedFeeKobo: rev.reversedFeeKobo };
    });
    res.json(result);
  })
);

router.post(
  "/refunds/:id/reject",
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(500) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE refund_requests SET status = 'rejected', approved_by_id = $1, decided_at = NOW()
         WHERE id = $2 AND status = 'pending_second_admin' RETURNING *`,
        [req.user.id, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Pending refund not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await tx.query(`UPDATE payment_transactions SET refund_status = 'none', updated_at = NOW() WHERE id = $1`, [rows[0].transaction_id]);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.refund.rejected",
        targetType: "refund",
        targetId: rows[0].id,
        reason: req.body.reason,
        req,
      });
      return rows[0];
    });
    res.json({ refund: updated });
  })
);

router.post(
  "/payments/reconcile",
  asyncHandler(async (req, res) => {
    const run = await runReconciliation();
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.payments.reconcile",
      targetType: "reconciliation_runs",
      metadata: run,
      req,
    });
    res.json({ ok: true, run });
  })
);

// =========================================================================
// 8. AUDIT LOG (SENIOR ADMIN ONLY — READING & EXPORTING ARE SELF-AUDITED!)
// =========================================================================

router.get(
  "/audit-log/export",
  requireAdminSenior,
  asyncHandler(async (req, res) => {
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.audit_log.exported",
      targetType: "audit_logs",
      req,
    });
    const { rows } = await pool.query(`SELECT id, actor_id, actor_role, action, target, reason, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 1000`);
    const header = "id,actor_id,actor_role,action,target,reason,created_at";
    const lines = [
      header,
      ...rows.map((r) =>
        [r.id, r.actor_id || "", r.actor_role, r.action, r.target, r.reason || "", r.created_at]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.send(lines.join("\n"));
  })
);

router.get(
  "/audit-log/:id",
  requireAdminSenior,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM audit_logs WHERE id = $1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Audit log entry not found." } });
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.audit_log.viewed_entry",
      targetType: "audit_log",
      targetId: req.params.id,
      req,
    });
    res.json({ entry: rows[0] });
  })
);

router.get(
  "/audit-log",
  requireAdminSenior,
  asyncHandler(async (req, res) => {
    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "admin",
      action: "admin.audit_log.viewed",
      targetType: "audit_logs",
      req,
    });
    const { rows } = await pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200`);
    res.json(rows);
  })
);

// =========================================================================
// 9. SETTINGS (VERSIONING, REJECT, VERSIONS LIST, ROLLBACK)
// =========================================================================

router.get(
  "/settings/:key/versions",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT * FROM platform_settings_versions WHERE key = $1 ORDER BY version DESC LIMIT 50`,
      [req.params.key]
    );
    const { rows: cur } = await pool.query(`SELECT versions FROM platform_settings WHERE section = $1`, [req.params.key]);
    res.json({ key: req.params.key, versions: rows, legacyVersions: cur[0]?.versions || [] });
  })
);

router.get(
  "/settings/:key",
  asyncHandler(async (req, res) => {
    if (!VALID_SETTINGS_KEYS.has(req.params.key)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Unknown settings key." } });
    }
    const { rows } = await pool.query(`SELECT * FROM platform_settings WHERE section = $1`, [req.params.key]);
    res.json({
      key: req.params.key,
      setting: rows[0] || { section: req.params.key, current_value: {}, versions: [], pending_change: null },
    });
  })
);

router.post(
  "/settings/:key/reject",
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE platform_settings SET pending_change = NULL, updated_at = NOW() WHERE section = $1 AND pending_change IS NOT NULL RETURNING *`,
        [req.params.key]
      );
      if (rows.length === 0) {
        const err = new Error("No pending settings change found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.settings.rejected",
        targetType: "platform_settings",
        targetId: req.params.key,
        reason: req.body?.reason || "Rejected by admin",
        req,
      });
      return rows[0];
    });
    res.json({ ok: true, setting: updated });
  })
);

// =========================================================================
// 10. ADMINS MANAGEMENT (SENIOR ONLY — LAST SENIOR ADMIN PROTECTED!)
// =========================================================================

router.patch(
  "/admins/:id",
  requireAdminSenior,
  validate({ params: idParamSchema, body: z.object({ adminRole: z.enum(["senior", "support"]) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows: uRows } = await tx.query(
        `SELECT id, primary_role FROM users WHERE id = $1 AND primary_role = 'admin' AND deleted_at IS NULL FOR UPDATE`,
        [req.params.id]
      );
      if (uRows.length === 0) {
        const err = new Error("Admin not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (req.body.adminRole === "support" && (await countSeniorAdmins(tx, req.params.id)) === 0) {
        const err = new Error("Cannot demote the last senior administrator.");
        err.statusCode = 409;
        err.code = "LAST_SENIOR_ADMIN";
        throw err;
      }
      await tx.query(`UPDATE users SET admin_role_level = $1, updated_at = NOW() WHERE id = $2`, [req.body.adminRole, req.params.id]);
      await tx.query(
        `INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET admin_role = EXCLUDED.admin_role, updated_at = NOW()`,
        [req.params.id, req.body.adminRole]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.role_updated",
        targetType: "admin",
        targetId: req.params.id,
        after: { adminRole: req.body.adminRole },
        req,
      });
      return { id: req.params.id, adminRole: req.body.adminRole };
    });
    res.json({ admin: updated });
  })
);

router.delete(
  "/admins/:id",
  requireAdminSenior,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: { code: "SELF_DELETE_BLOCKED", message: "Cannot remove your own admin account." } });
    }
    await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT id FROM users WHERE id = $1 AND primary_role = 'admin' AND deleted_at IS NULL FOR UPDATE`,
        [req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Admin not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if ((await countSeniorAdmins(tx, req.params.id)) === 0) {
        const err = new Error("Cannot remove the last senior administrator.");
        err.statusCode = 409;
        err.code = "LAST_SENIOR_ADMIN";
        throw err;
      }
      await tx.query(`UPDATE users SET deleted_at = NOW(), account_status = 'deactivated', updated_at = NOW() WHERE id = $1`, [req.params.id]);
      invalidateUserStatusCache(req.params.id);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.removed",
        targetType: "admin",
        targetId: req.params.id,
        reason: req.body?.reason || "Removed by senior admin",
        req,
      });
    });
    res.json({ ok: true });
  })
);

// =========================================================================
// 11. RECYCLE BIN (RESTORE & PERMANENT DELETE — FINANCIAL RECORDS NEVER PURGED!)
// =========================================================================

router.get(
  "/recycle-bin",
  asyncHandler(async (_req, res) => {
    const [users, props, docs] = await Promise.all([
      pool.query(`SELECT id, email AS label, deleted_at, GREATEST(0, 30 - EXTRACT(DAY FROM (NOW() - deleted_at))::int) AS days_left FROM users WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
      pool.query(`SELECT id, title AS label, deleted_at, GREATEST(0, 30 - EXTRACT(DAY FROM (NOW() - deleted_at))::int) AS days_left FROM properties WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
      pool.query(`SELECT id, name AS label, deleted_at, GREATEST(0, 30 - EXTRACT(DAY FROM (NOW() - deleted_at))::int) AS days_left FROM documents WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
    ]);
    const items = [
      ...users.rows.map((r) => ({ type: "user", ...r })),
      ...props.rows.map((r) => ({ type: "property", ...r })),
      ...docs.rows.map((r) => ({ type: "document", ...r })),
    ];
    res.json({ items, users: users.rows, properties: props.rows, documents: docs.rows });
  })
);

router.post(
  "/recycle-bin/:type/:id/restore",
  asyncHandler(async (req, res) => {
    const type = String(req.params.type || "").toLowerCase();
    const id = req.params.id;
    const tableMap = { user: "users", property: "properties", document: "documents", application: "property_applications" };
    const table = tableMap[type];
    if (!table) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Unsupported recycle bin type." } });

    await withTransaction(async (tx) => {
      const extraSql = type === "user" ? ", account_status = 'active'" : "";
      const { rowCount } = await tx.query(
        `UPDATE "${table}" SET deleted_at = NULL${extraSql}, updated_at = NOW() WHERE id = $1 AND deleted_at IS NOT NULL`,
        [id]
      );
      if (rowCount === 0) {
        const err = new Error("Deleted item not found in recycle bin.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (type === "user") invalidateUserStatusCache(id);
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.recycle_bin.restore",
        targetType: type,
        targetId: id,
        req,
      });
    });
    res.json({ ok: true, restored: true, type, id });
  })
);

router.delete(
  "/recycle-bin/:type/:id",
  validate({
    body: z.object({
      reason: z.string().min(3).max(500),
      confirmText: z.literal("DELETE"),
    }),
  }),
  asyncHandler(async (req, res) => {
    const type = String(req.params.type || "").toLowerCase();
    if (NON_PURGEABLE_TYPES.has(type)) {
      return res.status(403).json({
        error: { code: "FINANCIAL_RECORD_PROTECTED", message: "Financial records, receipts, signed leases, and audit logs can never be purged." },
      });
    }
    const tableMap = { document: "documents", property: "properties" };
    const table = tableMap[type];
    if (!table) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Unsupported purge type." } });
    }
    await withTransaction(async (tx) => {
      const { rowCount } = await tx.query(`DELETE FROM "${table}" WHERE id = $1 AND deleted_at IS NOT NULL`, [req.params.id]);
      if (rowCount === 0) {
        const err = new Error("Deleted item not found in recycle bin.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "admin",
        action: "admin.recycle_bin.permanent_delete",
        targetType: type,
        targetId: req.params.id,
        reason: req.body.reason,
        req,
      });
    });
    res.json({ ok: true, purged: true });
  })
);

export default router;
