import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole, invalidateUserStatusCache } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { createSignedFileToken } from "../services/storageService.js";
import { dispatchNotification, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { runSavedSearchAlerts } from "../worker.js";

const router = express.Router();
router.use(requireAuth, requireRole("admin"));

const RISKY_SECTIONS = new Set(["payment_partner", "listing_rules", "legal", "fees"]);

// Verification queue (alternative ID)
router.get(
  "/verifications",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT vr.*, u.first_name, u.last_name, u.email, u.primary_role
       FROM verification_requests vr
       LEFT JOIN users u ON u.id = vr.user_id
       ORDER BY vr.submitted_at DESC`
    );
    res.json(
      rows.map((r) => ({
        ...r,
        signedDocumentUrl: r.document_url ? `/api/files/signed/${createSignedFileToken(r.document_url)}` : null,
      }))
    );
  })
);

router.patch(
  "/verifications/:id",
  validate({ body: z.object({ status: z.enum(["approved", "rejected"]), note: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { status, note } = req.body;
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE verification_requests
         SET status = $1, reviewer_id = $2, review_note = $3, reviewed_at = NOW()
         WHERE id = $4 RETURNING *`,
        [status, req.user.id, note || null, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Verification request not found");
        err.statusCode = 404;
        throw err;
      }
      const vr = rows[0];
      if (vr.user_id) {
        const nextVerStatus = status === "approved" ? "verified" : "unverified";
        await tx.query(
          `UPDATE users SET id_verification_status = $1::text, verified_at = CASE WHEN $1::text = 'verified' THEN NOW() ELSE verified_at END WHERE id = $2`,
          [nextVerStatus, vr.user_id]
        );
        invalidateUserStatusCache(vr.user_id);
        await dispatchNotification(
          {
            userId: vr.user_id,
            type: "verification_result",
            title: status === "approved" ? "ID Verification Approved" : "ID Verification Rejected",
            body: status === "approved" ? "Your identity has been verified." : note || "Please re-upload a clear ID document.",
          },
          tx
        );
      }
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: `Verification ${status}`,
        target: vr.user_id || vr.id,
        reason: note || null,
      });
      return vr;
    });
    res.json(updated);
  })
);

// Reviews moderation (hide/keep without editing text)
router.get(
  "/reviews",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(`SELECT * FROM ratings ORDER BY flagged_at DESC NULLS LAST, created_at DESC LIMIT 100`);
    res.json(rows);
  })
);

router.patch(
  "/reviews/:id",
  validate({
    body: z.object({
      action: z.enum(["keep", "hide", "request_evidence", "warn_author", "escalate"]),
      reason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { action, reason } = req.body;
    const isHidden = action === "hide";
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE ratings
         SET is_hidden = CASE WHEN $1::text IN ('hide', 'keep') THEN $2 ELSE is_hidden END,
             moderation_action = $1::text,
             moderation_note = COALESCE($3, moderation_note),
             moderated_by = $4,
             moderated_at = NOW()
         WHERE id = $5 RETURNING *`,
        [action, isHidden, reason || null, req.user.id, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Review not found");
        err.statusCode = 404;
        throw err;
      }
      const review = rows[0];
      await resolveNotificationsForEntity(tx, "rating", review.id);
      if (review.rater_id && ["hide", "warn_author", "request_evidence"].includes(action)) {
        await dispatchNotification(
          {
            userId: review.rater_id,
            type: "review_moderated",
            eventType: "review_moderated",
            kind: "update",
            category: "general",
            title: `Review moderation update (${action.replace("_", " ")})`,
            body: reason || `An administrator applied "${action.replace("_", " ")}" to your review.`,
            entityType: "rating",
            entityId: review.id,
          },
          tx
        );
      }
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: `Review ${action}`,
        target: req.params.id,
        reason: reason || null,
      });
      return review;
    });
    res.json(updated);
  })
);

// Admin approve/reject/suspend property listings directly (used by Listings queue)
router.patch(
  "/properties/:id/status",
  validate({
    body: z.object({
      status: z.enum(["approved", "active_vacant", "live", "rejected", "suspended", "in_review"]),
      reason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { status, reason } = req.body;
    const normalized = status === "live" ? "approved" : status;
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE properties
         SET status = $1::text,
             approved_at = CASE WHEN $1::text IN ('approved', 'active_vacant') THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
             updated_at = NOW()
         WHERE id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [normalized, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Property not found");
        err.statusCode = 404;
        throw err;
      }
      const prop = rows[0];
      await tx.query(
        `UPDATE listing_approval_queue
         SET queue_status = $1, rejection_reason = COALESCE($2, rejection_reason), reviewed_at = NOW()
         WHERE property_id = $3`,
        [normalized === "approved" || normalized === "active_vacant" ? "approved" : normalized, reason || null, prop.id]
      ).catch(() => { });
      await resolveNotificationsForEntity(tx, "property", prop.id);
      if (prop.landlord_id) {
        await dispatchNotification(
          {
            userId: prop.landlord_id,
            landlordId: prop.landlord_id,
            type: "listing_status",
            eventType: "listing_status",
            kind: "update",
            category: "listings",
            title: `Listing ${normalized === "approved" || normalized === "active_vacant" ? "approved" : normalized}`,
            body: `Your listing "${prop.title}" is now ${normalized}.${reason ? ` Note: ${reason}` : ""}`,
            link: `/dashboard/landlord/properties`,
            entityType: "property",
            entityId: prop.id,
          },
          tx
        );
      }
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: `Property status -> ${normalized}`,
        target: prop.title || prop.id,
        reason: reason || null,
      });
      return prop;
    });
    if (["approved", "active_vacant"].includes(normalized)) {
      runSavedSearchAlerts().catch(() => { });
    }
    res.json({ ok: true, property: updated });
  })
);

// Admin accounts management & no-NIN admin invitations
router.get(
  "/admins",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, email, admin_role_level, account_status, two_factor_enabled, created_at
       FROM users
       WHERE primary_role = 'admin' AND deleted_at IS NULL
       ORDER BY created_at ASC`
    );
    res.json(rows);
  })
);

router.post(
  "/admins/invite",
  validate({
    body: z.object({
      email: z.string().email(),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      roleLevel: z.enum(["senior", "support"]).default("support"),
    }),
  }),
  asyncHandler(async (req, res) => {
    const cleanEmail = req.body.email.trim().toLowerCase();
    const { firstName, lastName, roleLevel } = req.body;
    const { rows: existing } = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1`,
      [cleanEmail]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const invitedName = `${firstName.trim()} ${lastName.trim()}`.trim();

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO invite_tokens (token_hash, role, email, invited_name, role_level, inviter_id, metadata)
         VALUES ($1, 'admin', $2, $3, $4, $5, $6)`,
        [tokenHash, cleanEmail, invitedName, roleLevel, req.user.id, JSON.stringify({ firstName, lastName, roleLevel })]
      );
      await dispatchNotification(
        {
          email: cleanEmail,
          channels: ["email"],
          type: "admin_invite",
          eventType: "admin_invite",
          title: "Lodale Administrator Invitation",
          body: `You have been invited as a Lodale ${roleLevel} admin. Complete setup at /invite/admin/${rawToken}`,
          link: `/invite/admin/${rawToken}`,
          metadata: { inviteToken: rawToken, roleLevel },
        },
        tx
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Invite admin",
        target: `${cleanEmail} (${roleLevel})`,
      });
    });

    res.status(201).json({ ok: true, email: cleanEmail, roleLevel });
  })
);

// Transactions list, Platform Fee Revenue summary, Refunds, & audited CSV export
router.get(
  "/transactions",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT pt.*, t.first_name || ' ' || t.last_name AS payer, l.first_name || ' ' || l.last_name AS landlord
       FROM payment_transactions pt
       JOIN users t ON t.id = pt.tenant_id
       JOIN users l ON l.id = pt.landlord_id
       ORDER BY pt.created_at DESC LIMIT 200`
    );
    res.json(rows);
  })
);

router.get(
  "/revenue",
  asyncHandler(async (_req, res) => {
    const { rows: totals } = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'earned' THEN fee_kobo ELSE -fee_kobo END), 0)::bigint AS total_fee_kobo,
         COALESCE(SUM(CASE
           WHEN date_trunc('month', created_at) = date_trunc('month', NOW())
           THEN (CASE WHEN status = 'earned' THEN fee_kobo ELSE -fee_kobo END)
           ELSE 0
         END), 0)::bigint AS this_month_fee_kobo
       FROM platform_fee_ledger`
    );

    const { rows: byLandlord } = await pool.query(
      `SELECT
         l.landlord_id,
         u.first_name || ' ' || u.last_name AS landlord_name,
         u.email AS landlord_email,
         COALESCE(SUM(CASE WHEN l.status = 'earned' THEN l.fee_kobo ELSE -l.fee_kobo END), 0)::bigint AS fee_kobo,
         COUNT(*) FILTER (WHERE l.status = 'earned')::int AS payment_count
       FROM platform_fee_ledger l
       JOIN users u ON u.id = l.landlord_id
       GROUP BY l.landlord_id, u.first_name, u.last_name, u.email
       ORDER BY fee_kobo DESC`
    );

    const { rows: ledgerEntries } = await pool.query(
      `SELECT
         l.*,
         pt.reference,
         pt.amount_kobo AS payment_amount_kobo,
         pt.landlord_net_kobo,
         pt.platform_fee_bps,
         pt.fee_below_processing_cost,
         u.first_name || ' ' || u.last_name AS landlord_name
       FROM platform_fee_ledger l
       JOIN payment_transactions pt ON pt.id = l.payment_id
       JOIN users u ON u.id = l.landlord_id
       ORDER BY l.created_at DESC
       LIMIT 200`
    );

    const { rows: belowCost } = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM payment_transactions WHERE fee_below_processing_cost = TRUE`
    );

    res.json({
      totalFeeKobo: Number(totals[0]?.total_fee_kobo || 0),
      thisMonthFeeKobo: Number(totals[0]?.this_month_fee_kobo || 0),
      belowProcessingCostCount: Number(belowCost[0]?.cnt || 0),
      byLandlord: byLandlord.map((r) => ({
        ...r,
        feeKobo: Number(r.fee_kobo || 0),
      })),
      ledgerEntries: ledgerEntries.map((e) => ({
        ...e,
        fee_kobo: Number(e.fee_kobo || 0),
        payment_amount_kobo: Number(e.payment_amount_kobo || 0),
        landlord_net_kobo: Number(e.landlord_net_kobo || 0),
      })),
    });
  })
);

router.post(
  "/transactions/export-csv",
  asyncHandler(async (req, res) => {
    await audit.record(pool, {
      actorId: req.user.id,
      actorName: req.user.name,
      actorRole: "admin",
      action: "Export platform fee & payments CSV",
      target: "payment_transactions",
    });
    res.json({ ok: true, audited: true });
  })
);

router.post(
  "/transactions/:id/refund",
  validate({
    body: z.object({
      amountKobo: z.number().int().positive().optional(),
      reason: z.string().min(3),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { amountKobo, reason } = req.body;
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM payment_transactions WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Payment transaction not found.");
        err.statusCode = 404;
        throw err;
      }
      const txn = rows[0];
      const refundKobo = amountKobo ? Math.min(Number(amountKobo), Number(txn.amount_kobo)) : Number(txn.amount_kobo);
      // Maker-checker enforced: requesting a refund ALWAYS creates a pending_second_admin approval request
      const { rows: rfRows } = await tx.query(
        `INSERT INTO refund_requests (transaction_id, amount_kobo, reason, requested_by_id, status)
         VALUES ($1, $2, $3, $4, 'pending_second_admin')
         RETURNING *`,
        [txn.id, refundKobo, reason, req.user.id]
      );
      await tx.query(`UPDATE payment_transactions SET refund_status = 'pending_second_admin', updated_at = NOW() WHERE id = $1`, [txn.id]);
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Request refund (awaiting 2nd admin)",
        target: txn.reference,
        reason,
      });
      return { ...rfRows[0], requiresSecondAdmin: true };
    });
    res.status(201).json(result);
  })
);

// Append-only Audit Log (reading is itself audited)
router.get(
  "/audit-log",
  asyncHandler(async (req, res) => {
    await audit.record(pool, {
      actorId: req.user.id,
      actorName: req.user.name,
      actorRole: "admin",
      action: "View audit log",
      target: "audit_logs",
    });
    const { rows } = await pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200`);
    res.json(rows);
  })
);

// Platform Settings with versioning, rollback, and 2nd-admin approval for risky sections
router.get(
  "/settings",
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(`SELECT * FROM platform_settings ORDER BY section`);
    res.json(rows);
  })
);

router.put(
  "/settings/:section",
  validate({ body: z.object({ value: z.record(z.any()), approvePending: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    const { section } = req.params;
    const { value, approvePending } = req.body;

    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM platform_settings WHERE section = $1 FOR UPDATE`, [section]);
      const existing = rows[0];

      if (RISKY_SECTIONS.has(section) && existing?.pending_change && approvePending) {
        if (String(existing.pending_change.requestedBy) === String(req.user.id)) {
          const err = new Error("A second, different admin must approve risky settings changes.");
          err.statusCode = 403;
          throw err;
        }
        const nextVal = { ...(existing.pending_change.value || {}) };
        if (section === "fees") {
          nextVal.version = Number(existing.current_value?.version || 1) + 1;
          nextVal.effective_from = new Date().toISOString();
        }
        const versions = [...(existing.versions || []), { value: existing.current_value, savedAt: new Date().toISOString() }];
        const { rows: up } = await tx.query(
          `UPDATE platform_settings SET current_value = $1, versions = $2, pending_change = NULL, updated_at = NOW() WHERE section = $3 RETURNING *`,
          [JSON.stringify(nextVal), JSON.stringify(versions), section]
        );
        await audit.record(tx, {
          actorId: req.user.id,
          actorName: req.user.name,
          actorRole: "admin",
          action: "Approve settings change",
          target: section,
          beforeState: existing.current_value,
          afterState: nextVal,
        });
        return up[0];
      }

      if (RISKY_SECTIONS.has(section) && existing) {
        const pending = { value, requestedBy: req.user.id, requestedAt: new Date().toISOString() };
        const { rows: up } = await tx.query(
          `UPDATE platform_settings SET pending_change = $1, updated_at = NOW() WHERE section = $2 RETURNING *`,
          [JSON.stringify(pending), section]
        );
        await audit.record(tx, { actorId: req.user.id, actorName: req.user.name, actorRole: "admin", action: "Propose risky settings change", target: section });
        return { ...up[0], requiresSecondAdmin: true };
      }

      const versions = existing ? [...(existing.versions || []), { value: existing.current_value, savedAt: new Date().toISOString() }] : [];
      const { rows: up } = await tx.query(
        `INSERT INTO platform_settings (section, current_value, versions, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (section) DO UPDATE SET current_value = EXCLUDED.current_value, versions = $3, updated_at = NOW()
         RETURNING *`,
        [section, JSON.stringify(value), JSON.stringify(versions)]
      );
      await audit.record(tx, { actorId: req.user.id, actorName: req.user.name, actorRole: "admin", action: "Update platform settings", target: section });
      return up[0];
    });
    res.json(result);
  })
);

router.post(
  "/settings/:section/approve",
  asyncHandler(async (req, res) => {
    const { section } = req.params;
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM platform_settings WHERE section = $1 FOR UPDATE`, [section]);
      const existing = rows[0];
      if (!existing || !existing.pending_change) {
        const err = new Error("No pending settings change to approve.");
        err.statusCode = 400;
        throw err;
      }
      if (String(existing.pending_change.requestedBy) === String(req.user.id)) {
        const err = new Error("A second, different admin must approve risky settings changes.");
        err.statusCode = 403;
        throw err;
      }
      const nextVal = { ...(existing.pending_change.value || {}) };
      if (section === "fees") {
        nextVal.version = Number(existing.current_value?.version || 1) + 1;
        nextVal.effective_from = new Date().toISOString();
      }
      const versions = [...(existing.versions || []), { value: existing.current_value, savedAt: new Date().toISOString() }];
      const { rows: up } = await tx.query(
        `UPDATE platform_settings SET current_value = $1, versions = $2, pending_change = NULL, updated_at = NOW() WHERE section = $3 RETURNING *`,
        [JSON.stringify(nextVal), JSON.stringify(versions), section]
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Approve settings change",
        target: section,
        beforeState: existing.current_value,
        afterState: nextVal,
      });
      return { ...up[0], approved: true, value: up[0].current_value };
    });
    res.json(result);
  })
);

router.post(
  "/settings/:section/rollback",
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM platform_settings WHERE section = $1 FOR UPDATE`, [req.params.section]);
      if (rows.length === 0 || !rows[0].versions?.length) {
        const err = new Error("No previous settings version available.");
        err.statusCode = 400;
        throw err;
      }
      const versions = [...rows[0].versions];
      const prev = versions.pop();
      const restoredValue = { ...(prev.value || {}) };
      if (req.params.section === "fees") {
        restoredValue.version = Number(rows[0].current_value?.version || 1) + 1;
        restoredValue.effective_from = new Date().toISOString();
      }
      const { rows: up } = await tx.query(
        `UPDATE platform_settings SET current_value = $1, versions = $2, pending_change = NULL, updated_at = NOW() WHERE section = $3 RETURNING *`,
        [JSON.stringify(restoredValue), JSON.stringify(versions), req.params.section]
      );
      await audit.record(tx, { actorId: req.user.id, actorName: req.user.name, actorRole: "admin", action: "Rollback platform settings", target: req.params.section });
      return up[0];
    });
    res.json(result);
  })
);

// Recycle bin 30-day purge job (skips financial records: invoices, payments, receipts)
router.post(
  "/recycle-bin/purge",
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const pDel = await tx.query(`DELETE FROM properties WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL '30 days'`);
      const dDel = await tx.query(`DELETE FROM documents WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL '30 days'`);
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Purge expired recycle bin items",
        target: `properties:${pDel.rowCount},documents:${dDel.rowCount}`,
      });
      return { purgedProperties: pDel.rowCount, purgedDocuments: dDel.rowCount, financialRecordsPreserved: true };
    });
    res.json(result);
  })
);

// Admin system health
router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({
      database: "connected",
      identityProvider: process.env.IDENTITY_PROVIDER || "mock",
      paymentsProvider: process.env.PAYMENTS_PROVIDER || "fake",
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
    });
  })
);

export default router;

