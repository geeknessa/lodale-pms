import express from "express";
import { z } from "zod";
import { createRequest, getMyRequests, updateRequestStatus } from "../controllers/maintenanceController.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createMaintenanceSchema, updateMaintenanceStatusSchema, idParamSchema } from "../utils/validationSchemas.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { resolveNotificationsForEntity } from "../services/notificationDispatcher.js";

const router = express.Router();

// Recurring services
router.get(
  "/recurring",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT rs.*, p.title AS property_title
       FROM recurring_services rs
       JOIN properties p ON p.id = rs.property_id
       WHERE rs.landlord_id = $1
       ORDER BY rs.next_due_date ASC`,
      [req.scope.landlordId]
    );
    res.json(rows);
  })
);

router.post(
  "/recurring",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_repairs"),
  validate({
    body: z.object({
      propertyId: z.string().uuid(),
      title: z.string().min(1),
      category: z.string().default("General"),
      frequency: z.enum(["weekly", "monthly", "quarterly", "annual"]),
      estimatedCostKobo: z.number().int().nonnegative().default(0),
      nextDueDate: z.string(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { propertyId, title, category, frequency, estimatedCostKobo, nextDueDate } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO recurring_services (property_id, landlord_id, title, category, frequency, estimated_cost_kobo, next_due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [propertyId, req.scope.landlordId, title, category, frequency, estimatedCostKobo, nextDueDate]
    );
    res.status(201).json(rows[0]);
  })
);

router.patch(
  "/recurring/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_repairs"),
  asyncHandler(async (req, res) => {
    const { paused, nextDueDate } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE recurring_services
       SET paused = COALESCE($1, paused), next_due_date = COALESCE($2, next_due_date), updated_at = NOW()
       WHERE id = $3 AND landlord_id = $4 RETURNING *`,
      [paused ?? null, nextDueDate ?? null, req.params.id, req.scope.landlordId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Recurring service not found." });
    res.json(rows[0]);
  })
);

router.post("/", requireAuth, requireRole("tenant"), validate({ body: createMaintenanceSchema }), createRequest);
router.get("/", requireAuth, resolveScope, getMyRequests);

// Manager cost-limit enforcement + approved_once consumption + SLA timestamps
router.patch(
  "/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_repairs"),
  validate({ params: idParamSchema, body: updateMaintenanceStatusSchema }),
  asyncHandler(async (req, res, next) => {
    const costKobo = Number(
      req.body.actualCostKobo ??
      req.body.estimatedCostKobo ??
      Math.round(Number(req.body.actualCost || req.body.cost || 0) * 100)
    );
    if (req.user.role === "manager" && costKobo > req.scope.costLimitKobo) {
      const consumed = await withTransaction(async (tx) => {
        const { rows } = await tx.query(
          `SELECT id FROM manager_approvals
           WHERE landlord_id = $1 AND manager_id = $2 AND status IN ('approved_once', 'granted')
             AND (target_id IS NULL OR target_id = $3)
           ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [req.scope.landlordId, req.user.id, req.params.id]
        );
        if (rows.length === 0) return false;
        await tx.query(
          `UPDATE manager_approvals SET status = CASE WHEN status = 'approved_once' THEN 'consumed' ELSE status END, consumed_at = NOW() WHERE id = $1`,
          [rows[0].id]
        );
        return true;
      });
      if (!consumed) {
        return res.status(403).json({
          error: "Repair cost exceeds your manager cost limit. Request landlord approval first.",
          code: "COST_LIMIT_EXCEEDED",
          costLimitKobo: req.scope.costLimitKobo,
        });
      }
    }

    const st = String(req.body.status || "").toLowerCase();
    if (st === "acknowledged") {
      await pool.query(`UPDATE maintenance_requests SET acknowledged_at = COALESCE(acknowledged_at, NOW()) WHERE id = $1`, [req.params.id]);
    } else if (st === "resolved") {
      await pool.query(`UPDATE maintenance_requests SET resolved_at = COALESCE(resolved_at, NOW()), auto_close_at = NOW() + INTERVAL '7 days' WHERE id = $1`, [req.params.id]);
    }

    return updateRequestStatus(req, res, next);
  })
);

router.post(
  "/:id/confirm",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE maintenance_requests SET status = 'closed', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Maintenance request not found." });
    await resolveNotificationsForEntity(pool, "maintenance", req.params.id);
    res.json(rows[0]);
  })
);

router.post(
  "/:id/reopen",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE maintenance_requests SET status = 'in_progress', reopened_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND (resolved_at IS NULL OR resolved_at > NOW() - INTERVAL '7 days')
       RETURNING *`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(400).json({ error: "Cannot reopen request after 7 days or not found." });
    await resolveNotificationsForEntity(pool, "maintenance", req.params.id);
    res.json(rows[0]);
  })
);

async function assertTicketCommentAccess(req, res, ticketId) {
  const { rows } = await pool.query(
    `SELECT mr.tenant_id, mr.property_id, p.landlord_id
     FROM maintenance_requests mr
     JOIN properties p ON p.id = mr.property_id
     WHERE mr.id = $1`,
    [ticketId]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Maintenance request not found." });
    return false;
  }
  const t = rows[0];
  if (req.user.role === "admin") return true;
  if (req.user.role === "tenant" && String(t.tenant_id) === String(req.user.id)) return true;
  if ((req.user.role === "landlord" || req.user.role === "manager") && String(t.landlord_id) === String(req.scope?.landlordId)) {
    if (req.scope?.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(t.property_id))) {
      res.status(403).json({ error: "Forbidden: Ticket is outside your assigned property scope." });
      return false;
    }
    return true;
  }
  res.status(403).json({ error: "Forbidden: You do not have access to this maintenance ticket." });
  return false;
}

router.get(
  "/:id/comments",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    const allowed = await assertTicketCommentAccess(req, res, req.params.id);
    if (!allowed) return;
    const { rows } = await pool.query(
      `SELECT mc.*, u.first_name || ' ' || u.last_name AS author_name
       FROM maintenance_comments mc
       JOIN users u ON u.id = mc.author_id
       WHERE mc.request_id = $1 AND ($2 = TRUE OR mc.is_internal = FALSE)
       ORDER BY mc.created_at ASC`,
      [req.params.id, req.user.role !== "tenant"]
    );
    res.json(rows);
  })
);

router.post(
  "/:id/comments",
  requireAuth,
  resolveScope,
  validate({ body: z.object({ body: z.string().min(1), isInternal: z.boolean().default(false) }) }),
  asyncHandler(async (req, res) => {
    const allowed = await assertTicketCommentAccess(req, res, req.params.id);
    if (!allowed) return;
    const isInternal = req.user.role === "tenant" ? false : Boolean(req.body.isInternal);
    const { rows } = await pool.query(
      `INSERT INTO maintenance_comments (request_id, author_id, body, is_internal) VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.params.id, req.user.id, req.body.body, isInternal]
    );
    res.status(201).json(rows[0]);
  })
);

export default router;
