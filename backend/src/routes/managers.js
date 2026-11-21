import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { dispatchNotification, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { audit } from "../utils/audit.js";

const router = express.Router();

const DEFAULT_PERMS = {
  edit_properties: true,
  publish_listings: true,
  review_applications: true,
  decide_applications: false,
  manage_repairs: true,
  manage_invoices: true,
  view_financials: true,
  create_leases: true,
  sign_leases: false,
  manage_tenancies: false,
};

// Landlord invites a manager
router.post(
  "/managers/invite",
  requireAuth,
  requireRole("landlord"),
  validate({
    body: z.object({
      name: z.string().min(1),
      email: z.string().email(),
      phone: z.string().optional(),
      propertyIds: z.array(z.string().uuid()).default([]),
      permissions: z.record(z.boolean()).default({}),
      costLimitKobo: z.number().int().nonnegative().default(5000000),
      exclusive: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { name, email, propertyIds, permissions, costLimitKobo, exclusive } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    // Check if manager already has an active exclusive=true link with another landlord
    const { rows: exclRows } = await pool.query(
      `SELECT id FROM manager_access
       WHERE LOWER(invited_email) = $1 AND LOWER(status::text) = 'active' AND exclusive = TRUE AND landlord_id <> $2 AND deleted_at IS NULL`,
      [cleanEmail, req.user.id]
    );
    if (exclRows.length > 0) {
      return res.status(409).json({ error: "This manager has an exclusive agreement with another landlord." });
    }

    const mergedPerms = { ...DEFAULT_PERMS, ...permissions };
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const access = await withTransaction(async (tx) => {
      const { rows: uRows } = await tx.query(`SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1`, [cleanEmail]);
      const mgrUserId = uRows[0]?.id || null;

      const { rows } = await tx.query(
        `INSERT INTO manager_access (
           id, landlord_id, manager_user_id, invited_email, invitee_name, status,
           property_ids, permissions, cost_limit_kobo, exclusive, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'INVITED'::"ManagerAccessStatus", $5::uuid[], $6, $7, $8, NOW())
         RETURNING *`,
        [req.user.id, mgrUserId, cleanEmail, name, propertyIds, JSON.stringify(mergedPerms), costLimitKobo, exclusive]
      );

      await tx.query(
        `INSERT INTO invite_tokens (token_hash, role, email, phone, invited_name, inviter_id, metadata)
         VALUES ($1, 'manager', $2, $3, $4, $5, $6)`,
        [tokenHash, cleanEmail, req.body.phone || null, name, req.user.id, JSON.stringify({ propertyIds, permissions: mergedPerms, phone: req.body.phone || "", name })]
      );

      await dispatchNotification(
        {
          userId: mgrUserId,
          email: cleanEmail,
          channels: ["email"],
          type: "manager_invite",
          title: `Property Manager Invitation from ${req.user.name}`,
          body: `Accept invitation: /invite/${rawToken}`,
          link: `/invite/${rawToken}`,
          metadata: { inviteToken: rawToken },
        },
        tx
      );

      return rows[0];
    });

    res.status(201).json({ ...access, inviteToken: process.env.NODE_ENV === "test" ? rawToken : undefined });
  })
);

// Landlord lists their managers (never exposes other landlords a manager works for)
router.get(
  "/managers",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, landlord_id, manager_user_id, invited_email, invitee_name, status,
              property_ids, permissions, cost_limit_kobo, exclusive, accepted_at, created_at
       FROM manager_access
       WHERE landlord_id = $1 AND deleted_at IS NULL AND removed_at IS NULL
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  })
);

// Update manager permissions / cost limit / exclusive
router.patch(
  "/managers/:id",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { permissions, costLimitKobo, exclusive, propertyIds, status } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE manager_access
       SET permissions = COALESCE($1, permissions),
           cost_limit_kobo = COALESCE($2, cost_limit_kobo),
           exclusive = COALESCE($3, exclusive),
           property_ids = COALESCE($4::uuid[], property_ids),
           status = COALESCE($5::"ManagerAccessStatus", status),
           updated_at = NOW()
       WHERE id = $6 AND landlord_id = $7 AND deleted_at IS NULL
       RETURNING *`,
      [
        permissions ? JSON.stringify(permissions) : null,
        costLimitKobo ?? null,
        exclusive ?? null,
        propertyIds ?? null,
        status ? status.toUpperCase() : null,
        req.params.id,
        req.user.id,
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Manager link not found." });
    res.json(rows[0]);
  })
);

// Remove manager (requires reassignTo if open maintenance requests exist)
router.delete(
  "/managers/:id",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows: mRows } = await pool.query(
      `SELECT * FROM manager_access WHERE id = $1 AND landlord_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.id]
    );
    if (mRows.length === 0) return res.status(404).json({ error: "Manager link not found." });
    const mgr = mRows[0];

    if (mgr.manager_user_id) {
      const { rows: openMaint } = await pool.query(
        `SELECT COUNT(*)::int AS n FROM maintenance_requests
         WHERE assigned_to_id = $1 AND status NOT IN ('resolved', 'closed')`,
        [mgr.manager_user_id]
      );
      if (openMaint[0].n > 0 && !req.query.reassignTo) {
        return res.status(409).json({
          error: "Manager has open maintenance requests. Provide reassignTo parameter.",
          openCount: openMaint[0].n,
        });
      }
      if (req.query.reassignTo) {
        await pool.query(
          `UPDATE maintenance_requests SET assigned_to_id = $1 WHERE assigned_to_id = $2 AND status NOT IN ('resolved', 'closed')`,
          [req.query.reassignTo, mgr.manager_user_id]
        );
      }
    }

    await pool.query(
      `UPDATE manager_access SET deleted_at = NOW(), removed_at = NOW(), status = 'REMOVED'::"ManagerAccessStatus" WHERE id = $1`,
      [mgr.id]
    );
    res.json({ ok: true });
  })
);

// Manager lists their assigned landlords
router.get(
  "/manager/landlords",
  requireAuth,
  requireRole("manager"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ma.id, ma.landlord_id, u.first_name || ' ' || u.last_name AS landlord_name,
              ma.property_ids, ma.permissions, ma.cost_limit_kobo, ma.exclusive
       FROM manager_access ma
       JOIN users u ON u.id = ma.landlord_id
       WHERE ma.manager_user_id = $1 AND LOWER(ma.status::text) = 'active' AND ma.deleted_at IS NULL`,
      [req.user.id]
    );
    res.json(rows);
  })
);

// Manager creates an approval request (e.g. repair cost above cost_limit_kobo)
router.post(
  "/manager/approvals",
  requireAuth,
  requireRole("manager"),
  resolveScope,
  validate({
    body: z.object({
      actionType: z.string().min(1),
      targetId: z.string().uuid().optional().nullable(),
      title: z.string().min(1),
      amountKobo: z.number().int().nonnegative().default(0),
      note: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { actionType, targetId, title, amountKobo, note } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO manager_approvals (landlord_id, manager_id, action_type, target_id, title, amount_kobo, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.scope.landlordId, req.user.id, actionType, targetId || null, title, amountKobo, note || null]
    );
    await dispatchNotification({
      userId: req.scope.landlordId,
      landlordId: req.scope.landlordId,
      type: "manager_approval_request",
      eventType: "manager_approval_request",
      kind: "action",
      category: "managers",
      title: `Approval needed: ${title}`,
      body: note || `${req.user.name} requested approval for ${actionType}.`,
      link: "/dashboard/landlord/managers",
      referenceType: "manager_approval",
      referenceId: rows[0].id,
      entityType: "manager_approval",
      entityId: rows[0].id,
    });
    res.status(201).json(rows[0]);
  })
);

router.get(
  "/managers/approvals",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const isMgr = req.user.role === "manager";
    const { rows } = await pool.query(
      `SELECT ma.*, u.first_name || ' ' || u.last_name AS manager_name
       FROM manager_approvals ma
       JOIN users u ON u.id = ma.manager_id
       WHERE ma.landlord_id = $1
         AND ($2::uuid IS NULL OR ma.manager_id = $2::uuid)
       ORDER BY ma.created_at DESC`,
      [req.scope.landlordId, isMgr ? req.user.id : null]
    );
    res.json(rows);
  })
);

router.patch(
  "/managers/approvals/:id",
  requireAuth,
  requireRole("landlord"),
  validate({ body: z.object({ decision: z.enum(["approved_once", "granted", "declined"]) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE manager_approvals
       SET status = $1, decided_at = NOW()
       WHERE id = $2 AND landlord_id = $3 AND status = 'pending'
       RETURNING *`,
      [req.body.decision, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Approval request not found." });
    const approval = rows[0];
    await resolveNotificationsForEntity(pool, "manager_approval", approval.id);
    await dispatchNotification({
      userId: approval.manager_id,
      landlordId: req.user.id,
      type: "manager_approval_decided",
      eventType: "manager_approval_decided",
      kind: "update",
      category: "maintenance",
      title: `Approval ${req.body.decision.replace("_", " ")}: ${approval.title}`,
      body: `Landlord marked your request "${approval.title}" as ${req.body.decision.replace("_", " ")}.`,
      link: "/dashboard/manager/maintenance",
      entityType: "manager_approval",
      entityId: approval.id,
    });
    await audit.record(pool, {
      actorId: req.user.id,
      actorName: req.user.name,
      actorRole: "landlord",
      action: `Manager approval ${req.body.decision}`,
      target: approval.title,
    });
    res.json(approval);
  })
);

export default router;

