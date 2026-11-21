import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole, invalidateUserStatusCache } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { createSignedFileToken } from "../services/storageService.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";
import { reverseFeeForRefund } from "../services/paymentSettlementService.js";
import { createRefund } from "../services/paystackClient.js";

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
        await tx.query(
          `UPDATE users SET id_verification_status = $1, verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE verified_at END WHERE id = $2`,
          [status === "approved" ? "verified" : "unverified", vr.user_id]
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
  validate({ body: z.object({ action: z.enum(["keep", "hide"]), reason: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const isHidden = req.body.action === "hide";
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE ratings SET is_hidden = $1 WHERE id = $2 RETURNING *`,
        [isHidden, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Review not found");
        err.statusCode = 404;
        throw err;
      }
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: `Review ${req.body.action}`,
        target: req.params.id,
        reason: req.body.reason || null,
      });
      return rows[0];
    });
    res.json(updated);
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
      const refundKobo = amountKobo ? Number(amountKobo) : Number(txn.amount_kobo);
      await createRefund({ transactionReference: txn.reference, amountKobo: refundKobo }).catch(() => null);
      const rev = await reverseFeeForRefund(tx, {
        transactionId: txn.id,
        refundAmountKobo: refundKobo,
        reason,
      });
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Refund payment & reverse platform fee",
        target: txn.reference,
        reason,
      });
      return rev;
    });
    res.json(result);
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

