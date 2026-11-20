import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { generateLease, signLease, getMyLeases, getLeaseById, updateLeaseStatus } from "../controllers/leaseController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { generateLeaseSchema, idParamSchema } from "../utils/validationSchemas.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

router.post(
  "/generate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({ body: generateLeaseSchema }),
  generateLease
);

router.patch(
  "/:id/sign",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    const isTenant = String(l.tenant_id) === String(req.user.id);
    const isLandlordOrMgr = String(l.landlord_id) === String(req.scope?.landlordId);
    if (!isTenant && !isLandlordOrMgr) return res.status(403).json({ error: "Forbidden" });
    if (req.user.role === "manager" && !req.scope?.permissions?.sign_leases) {
      return res.status(403).json({ error: "Permission sign_leases required.", code: "PERMISSION_REQUIRED", permKey: "sign_leases" });
    }

    const uaHash = crypto.createHash("sha256").update(req.headers["user-agent"] || "").digest("hex");
    if (isTenant) {
      await pool.query(
        `UPDATE leases SET tenant_signed_at = NOW(), tenant_signed_ip = $1, tenant_user_agent_hash = $2 WHERE id = $3`,
        [req.ip || null, uaHash, l.id]
      );
    } else {
      await pool.query(
        `UPDATE leases SET landlord_signed_at = NOW(), landlord_signed_ip = $1, landlord_user_agent_hash = $2 WHERE id = $3`,
        [req.ip || null, uaHash, l.id]
      );
    }
    return signLease(req, res, next);
  })
);

router.get("/me", requireAuth, getMyLeases);

router.get(
  "/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    const { rows } = await pool.query(`SELECT tenant_id, landlord_id FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    if (req.user.role !== "admin" && String(l.tenant_id) !== String(req.user.id) && String(l.landlord_id) !== String(req.scope?.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    return getLeaseById(req, res, next);
  })
);

// Direct update blocked once fully_signed (must use addendum)
router.patch(
  "/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    const { rows } = await pool.query(`SELECT status, landlord_id FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    if (req.user.role !== "admin" && String(rows[0].landlord_id) !== String(req.scope?.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (["fully_signed", "active"].includes(String(rows[0].status).toLowerCase()) && req.body?.custom_clauses) {
      return res.status(403).json({ error: "A fully signed lease is locked. Add changes via an addendum." });
    }
    return updateLeaseStatus(req, res, next);
  })
);

// Addendum on signed lease
router.post(
  "/:id/addendum",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema, body: z.object({ text: z.string().min(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    if (String(rows[0].landlord_id) !== String(req.scope?.landlordId)) return res.status(403).json({ error: "Forbidden" });
    const addendum = { id: crypto.randomUUID(), text: req.body.text, createdBy: req.user.id, createdAt: new Date().toISOString(), tenantSignedAt: null };
    const { rows: updated } = await pool.query(
      `UPDATE leases SET addendums = COALESCE(addendums, '[]'::jsonb) || $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [JSON.stringify([addendum]), req.params.id]
    );
    res.status(201).json(updated[0]);
  })
);

// Move-out request (tenant)
router.post(
  "/:id/move-out",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ requestedDate: z.string(), reason: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows: lRows } = await pool.query(`SELECT id FROM leases WHERE id = $1 AND tenant_id = $2`, [req.params.id, req.user.id]);
    if (lRows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const { rows } = await pool.query(
      `INSERT INTO move_out_requests (lease_id, tenant_id, requested_date, reason)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.params.id, req.user.id, req.body.requestedDate, req.body.reason || null]
    );
    res.status(201).json(rows[0]);
  })
);

// End tenancy with deposit calculation & return
router.post(
  "/:id/end",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_tenancies"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().optional(), deductionsKobo: z.number().int().nonnegative().default(0) }) }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Lease not found");
        err.statusCode = 404;
        throw err;
      }
      const l = rows[0];
      if (String(l.landlord_id) !== String(req.scope.landlordId)) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }
      const depositKobo = Number(l.security_deposit_kobo || l.caution_deposit_kobo || 0);
      const deductionsKobo = Math.min(depositKobo, Number(req.body.deductionsKobo || 0));
      const refundKobo = Math.max(0, depositKobo - deductionsKobo);
      await tx.query(
        `UPDATE leases SET status = 'terminated', termination_reason = $1, updated_at = NOW() WHERE id = $2`,
        [req.body.reason || "Ended by landlord", l.id]
      );
      if (l.unit_id) {
        await tx.query(`UPDATE property_units SET status = 'vacant' WHERE id = $1`, [l.unit_id]);
      }
      return { status: "terminated", depositKobo, deductionsKobo, refundKobo };
    });
    res.json(result);
  })
);

export default router;
