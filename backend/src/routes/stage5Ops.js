import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { idParamSchema } from "../utils/validationSchemas.js";
import { notify, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { recordAuditLog } from "../services/auditService.js";
import { canViewUserScoreAndReviews, recomputeUserScore } from "../services/scoresService.js";
import { createSignedFileToken, saveValidatedFile } from "../services/storageService.js";

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasScopeProperty(req, propertyId) {
  if (req.user.role !== "manager") return true;
  if (!req.scope?.allowedPropertyIds) return true;
  return req.scope.allowedPropertyIds.map(String).includes(String(propertyId));
}

async function logManagerAction(db, req, action, targetType, targetId) {
  if (req.user.role !== "manager" || !req.scope?.landlordId) return;
  const { rows } = await db.query(
    `SELECT id FROM manager_access WHERE landlord_id = $1 AND manager_user_id = $2 AND LOWER(status::text) = 'active' LIMIT 1`,
    [req.scope.landlordId, req.user.id]
  );
  if (!rows[0]) return;
  await db.query(
    `INSERT INTO manager_activity (link_id, landlord_id, manager_id, action, target_type, target_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [rows[0].id, req.scope.landlordId, req.user.id, action, targetType || null, targetId || null]
  );
}

// =========================================================================
// §6.8 MAINTENANCE (CANONICAL ACTIONS)
// =========================================================================

async function loadScopedMaintenance(db, req, id, { forUpdate = false } = {}) {
  const { rows } = await db.query(
    `SELECT mr.*, p.landlord_id AS prop_landlord_id, p.title AS property_title
     FROM maintenance_requests mr
     JOIN properties p ON p.id = mr.property_id
     WHERE mr.id = $1 ${forUpdate ? "FOR UPDATE OF mr" : ""}`,
    [id]
  );
  if (rows.length === 0) return null;
  const mr = rows[0];
  const landlordId = mr.landlord_id || mr.prop_landlord_id;
  if (req.user.role === "admin") return { ...mr, landlord_id: landlordId };
  if (req.user.role === "tenant") return String(mr.tenant_id) === String(req.user.id) ? { ...mr, landlord_id: landlordId } : null;
  if (String(landlordId) !== String(req.scope?.landlordId) || !hasScopeProperty(req, mr.property_id)) return null;
  return { ...mr, landlord_id: landlordId };
}

router.get(
  "/maintenance/:id",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res, next) => {
    if (!UUID_RE.test(req.params.id)) return next();
    const mr = await loadScopedMaintenance(pool, req, req.params.id);
    if (!mr) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Maintenance request not found." } });
    const { rows: comments } = await pool.query(
      `SELECT mc.*, u.first_name || ' ' || u.last_name AS author_name
       FROM maintenance_comments mc
       JOIN users u ON u.id = mc.author_id
       WHERE mc.request_id = $1
         AND ($2 = TRUE OR (mc.is_internal = FALSE AND COALESCE(mc.visibility, 'tenant') = 'tenant'))
       ORDER BY mc.created_at ASC`,
      [mr.id, req.user.role !== "tenant"]
    );
    const { rows: media } = await pool.query(
      `SELECT mm.id, mm.file_id, f.original_name, f.mime FROM maintenance_media mm JOIN files f ON f.id = mm.file_id WHERE mm.request_id = $1`,
      [mr.id]
    );
    res.json({ request: mr, comments, media });
  })
);

router.post(
  "/maintenance/:id/acknowledge",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("handle_maintenance"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const mr = await loadScopedMaintenance(tx, req, req.params.id, { forUpdate: true });
      if (!mr) {
        const err = new Error("Maintenance request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `UPDATE maintenance_requests
         SET status = 'acknowledged', acknowledged_at = COALESCE(acknowledged_at, NOW()), updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [mr.id]
      );
      await logManagerAction(tx, req, "maintenance.acknowledged", "maintenance_request", mr.id);
      await notify(
        "request_acknowledged",
        {
          recipients: [mr.tenant_id],
          actorId: req.user.id,
          landlordId: mr.landlord_id,
          entityType: "maintenance",
          entityId: mr.id,
          vars: { title: mr.title, property: mr.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ request: updated });
  })
);

router.post(
  "/maintenance/:id/assign",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("handle_maintenance"),
  validate({
    params: idParamSchema,
    body: z.object({
      assigneeUserId: z.string().uuid().optional().nullable(),
      vendorName: z.string().min(1).max(200).optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const mr = await loadScopedMaintenance(tx, req, req.params.id, { forUpdate: true });
      if (!mr) {
        const err = new Error("Maintenance request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `UPDATE maintenance_requests
         SET assigned_to_id = COALESCE($1, assigned_to_id),
             vendor_name = COALESCE($2, vendor_name),
             status = 'assigned',
             acknowledged_at = COALESCE(acknowledged_at, NOW()),
             updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [req.body.assigneeUserId || null, req.body.vendorName || null, mr.id]
      );
      await logManagerAction(tx, req, "maintenance.assigned", "maintenance_request", mr.id);
      await notify(
        "request_assigned",
        {
          recipients: [mr.tenant_id],
          actorId: req.user.id,
          landlordId: mr.landlord_id,
          entityType: "maintenance",
          entityId: mr.id,
          vars: { title: mr.title, property: mr.property_title, vendor: req.body.vendorName || "technician" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ request: updated });
  })
);

router.post(
  "/maintenance/:id/cost",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("handle_maintenance"),
  validate({
    params: idParamSchema,
    body: z.object({ costKobo: z.number().int().nonnegative(), note: z.string().max(500).optional() }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const mr = await loadScopedMaintenance(tx, req, req.params.id, { forUpdate: true });
      if (!mr) {
        const err = new Error("Maintenance request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const costKobo = Number(req.body.costKobo);

      // Manager cost-limit check (§7.6 & §7.7)
      if (req.user.role === "manager" && costKobo > Number(req.scope.costLimitKobo || 5000000)) {
        // Check if an approved_once or granted approval already exists for this request
        const { rows: appr } = await tx.query(
          `SELECT id, status FROM approval_requests
           WHERE landlord_id = $1 AND manager_user_id = $2 AND status IN ('approved_once', 'granted')
             AND consumed_at IS NULL
             AND (target_id IS NULL OR target_id = $3)
           ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [mr.landlord_id, req.user.id, mr.id]
        );
        if (appr.length === 0) {
          // Set cost_approval = pending & create approval request for landlord
          const { rows: linkRows } = await tx.query(
            `SELECT id FROM manager_access WHERE landlord_id = $1 AND manager_user_id = $2 AND LOWER(status::text) = 'active' LIMIT 1`,
            [mr.landlord_id, req.user.id]
          );
          let approvalRequest = null;
          if (linkRows[0]) {
            const { rows: arRows } = await tx.query(
              `INSERT INTO approval_requests (
                 manager_access_id, landlord_id, manager_user_id, permission_key, action,
                 target_type, target_id, amount_kobo, note, status, updated_at
               )
               VALUES ($1, $2, $3, 'handle_maintenance', 'repair_cost', 'maintenance_request', $4, $5, $6, 'pending', NOW())
               RETURNING *`,
              [linkRows[0].id, mr.landlord_id, req.user.id, mr.id, costKobo, req.body.note || "Repair cost exceeds manager limit"]
            );
            approvalRequest = arRows[0];
          }
          const { rows: upd } = await tx.query(
            `UPDATE maintenance_requests SET cost_kobo = $1, estimated_cost_kobo = $1, cost_approval = 'pending', updated_at = NOW() WHERE id = $2 RETURNING *`,
            [costKobo, mr.id]
          );
          await notify(
            "cost_approval_needed",
            {
              recipients: [mr.landlord_id],
              actorId: req.user.id,
              landlordId: mr.landlord_id,
              entityType: "maintenance",
              entityId: mr.id,
              vars: { title: mr.title, property: mr.property_title },
            },
            tx
          );
          return { request: upd[0], approvalRequired: true, approvalRequest };
        }
        // Consume approved_once!
        await tx.query(
          `UPDATE approval_requests
           SET status = CASE WHEN status = 'approved_once' THEN 'used' ELSE status END,
               consumed_at = NOW(), used_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [appr[0].id]
        );
      }

      const { rows: upd } = await tx.query(
        `UPDATE maintenance_requests
         SET cost_kobo = $1, actual_cost_kobo = $1, cost_approval = 'approved', updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [costKobo, mr.id]
      );
      await logManagerAction(tx, req, "maintenance.cost_updated", "maintenance_request", mr.id);
      return { request: upd[0], approvalRequired: false };
    });

    res.status(result.approvalRequired ? 202 : 200).json(result);
  })
);

router.post(
  "/maintenance/:id/status",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("handle_maintenance"),
  validate({
    params: idParamSchema,
    body: z.object({ status: z.enum(["new", "acknowledged", "assigned", "in_progress", "resolved", "closed"]), note: z.string().optional() }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const mr = await loadScopedMaintenance(tx, req, req.params.id, { forUpdate: true });
      if (!mr) {
        const err = new Error("Maintenance request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const st = req.body.status;
      const { rows } = await tx.query(
        `UPDATE maintenance_requests
         SET status = $1::text,
             acknowledged_at = CASE WHEN $1::text IN ('acknowledged','assigned','in_progress','resolved') THEN COALESCE(acknowledged_at, NOW()) ELSE acknowledged_at END,
             resolved_at = CASE WHEN $1::text = 'resolved' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
             auto_close_at = CASE WHEN $1::text = 'resolved' THEN NOW() + INTERVAL '7 days' ELSE auto_close_at END,
             closed_at = CASE WHEN $1::text = 'closed' THEN COALESCE(closed_at, NOW()) ELSE closed_at END,
             resolution_note = COALESCE($2, resolution_note),
             updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [st, req.body.note || null, mr.id]
      );
      await logManagerAction(tx, req, `maintenance.status.${st}`, "maintenance_request", mr.id);
      await notify(
        st === "resolved" ? "request_resolved" : "request_status_changed",
        {
          recipients: [mr.tenant_id],
          actorId: req.user.id,
          landlordId: mr.landlord_id,
          entityType: "maintenance",
          entityId: mr.id,
          vars: { title: mr.title, property: mr.property_title, status: st },
        },
        tx
      );
      return rows[0];
    });
    res.json({ request: updated });
  })
);

router.post(
  "/maintenance/:id/resolve",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("handle_maintenance"),
  validate({ params: idParamSchema, body: z.object({ note: z.string().optional() }).optional() }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const mr = await loadScopedMaintenance(tx, req, req.params.id, { forUpdate: true });
      if (!mr) {
        const err = new Error("Maintenance request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `UPDATE maintenance_requests
         SET status = 'resolved', resolved_at = NOW(), auto_close_at = NOW() + INTERVAL '7 days',
             resolution_note = COALESCE($1, resolution_note), updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [req.body?.note || null, mr.id]
      );
      await logManagerAction(tx, req, "maintenance.resolved", "maintenance_request", mr.id);
      await notify(
        "request_resolved",
        {
          recipients: [mr.tenant_id],
          actorId: req.user.id,
          landlordId: mr.landlord_id,
          entityType: "maintenance",
          entityId: mr.id,
          vars: { title: mr.title, property: mr.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ request: updated });
  })
);

router.post(
  "/maintenance/:id/comments",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      body: z.string().min(1).max(2000),
      visibility: z.enum(["tenant", "internal"]).default("tenant"),
      isInternal: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const mr = await loadScopedMaintenance(pool, req, req.params.id);
    if (!mr) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Maintenance request not found." } });
    const isInternal = req.user.role === "tenant" ? false : req.body.isInternal ?? req.body.visibility === "internal";
    const vis = isInternal ? "internal" : "tenant";
    const { rows } = await pool.query(
      `INSERT INTO maintenance_comments (request_id, author_id, body, is_internal, visibility)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [mr.id, req.user.id, req.body.body, isInternal, vis]
    );
    // Internal comments NEVER notify tenant (§7.6 / §9)
    if (!isInternal) {
      const recipients = req.user.role === "tenant" ? [mr.landlord_id] : [mr.tenant_id];
      await notify(
        "request_comment",
        {
          recipients,
          actorId: req.user.id,
          landlordId: mr.landlord_id,
          entityType: "maintenance",
          entityId: mr.id,
          vars: { actor: req.user.name || "User", title: mr.title },
        },
        pool
      );
    }
    res.status(201).json({ comment: rows[0] });
  })
);

// =========================================================================
// §6.9 CANONICAL CHAT THREADS & SUPPORT TICKETS
// =========================================================================

router.get(
  "/chat/threads",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ct.*, cp.muted, cp.last_read_at,
              (SELECT COUNT(*)::int FROM chat_messages cm
               WHERE cm.thread_id = ct.id AND cm.deleted_at IS NULL
                 AND cm.sender_id <> $1
                 AND (cp.last_read_at IS NULL OR cm.created_at > cp.last_read_at)) AS unread_count,
              (SELECT message FROM chat_messages cm WHERE cm.thread_id = ct.id AND cm.deleted_at IS NULL ORDER BY cm.created_at DESC LIMIT 1) AS last_message
       FROM chat_threads ct
       JOIN chat_participants cp ON cp.thread_id = ct.id AND cp.user_id = $1
       ORDER BY ct.updated_at DESC`,
      [req.user.id]
    );
    const grouped = { direct: [], application: [], tenancy: [], support: [] };
    for (const r of rows) (grouped[r.type] ||= []).push(r);
    res.json({ threads: rows, grouped });
  })
);

router.post(
  "/chat/threads",
  requireAuth,
  validate({
    body: z.object({
      participantId: z.string().uuid(),
      type: z.enum(["direct", "application", "tenancy", "support"]).default("direct"),
      contextType: z.string().max(40).optional().nullable(),
      contextId: z.string().uuid().optional().nullable(),
      propertyId: z.string().uuid().optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { participantId, type, contextType, contextId, propertyId } = req.body;
    const { rows: otherRows } = await pool.query(
      `SELECT id, primary_role FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [participantId]
    );
    if (otherRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Recipient not found." } });
    const otherRole = String(otherRows[0].primary_role || "").toLowerCase();

    // Enforce §6.9: tenant needs a viewing, application, or tenancy with that landlord (or active manager link)
    if (req.user.role === "tenant" && otherRole === "landlord") {
      const { rows: link } = await pool.query(
        `SELECT 1 FROM viewings WHERE tenant_id = $1 AND landlord_id = $2
         UNION
         SELECT 1 FROM property_applications pa JOIN properties p ON p.id = pa.property_id WHERE pa.tenant_id = $1 AND p.landlord_id = $2
         UNION
         SELECT 1 FROM tenancies WHERE tenant_id = $1 AND landlord_id = $2
         UNION
         SELECT 1 FROM leases WHERE tenant_id = $1 AND landlord_id = $2
         LIMIT 1`,
        [req.user.id, participantId]
      );
      if (link.length === 0) {
        return res.status(403).json({
          error: { code: "NOT_LINKED", message: "A viewing, application, or tenancy is required before messaging this landlord." },
        });
      }
    }

    const isMgrTenant =
      (req.user.role === "manager" && otherRole === "tenant") ||
      (req.user.role === "tenant" && otherRole === "manager");

    const thread = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO chat_threads (type, context_type, context_id, property_id, is_manager_tenant, created_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [type, contextType || null, contextId || null, propertyId || null, isMgrTenant, req.user.id]
      );
      await tx.query(
        `INSERT INTO chat_participants (thread_id, user_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING`,
        [rows[0].id, req.user.id, participantId]
      );
      return rows[0];
    });

    res.status(201).json({ thread });
  })
);

async function requireThreadParticipant(db, threadId, userId) {
  const { rows } = await db.query(
    `SELECT ct.*, cp.muted, cp.last_read_at
     FROM chat_threads ct
     JOIN chat_participants cp ON cp.thread_id = ct.id AND cp.user_id = $2
     WHERE ct.id = $1`,
    [threadId, userId]
  );
  return rows[0] || null;
}

router.get(
  "/chat/threads/:id/messages",
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    // STRICT §6.9 / §11 Privacy: ONLY participants can read thread messages (landlord CANNOT read manager-tenant thread!)
    const thread = await requireThreadParticipant(pool, req.params.id, req.user.id);
    if (!thread) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "You are not a participant in this thread." } });
    }
    const { rows } = await pool.query(
      `SELECT cm.*, u.first_name || ' ' || u.last_name AS sender_name
       FROM chat_messages cm
       JOIN users u ON u.id = cm.sender_id
       WHERE cm.thread_id = $1 AND cm.deleted_at IS NULL
       ORDER BY cm.created_at ASC`,
      [thread.id]
    );
    res.json({ messages: rows, items: rows });
  })
);

router.post(
  "/chat/threads/:id/messages",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ body: z.string().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const thread = await requireThreadParticipant(pool, req.params.id, req.user.id);
    if (!thread) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "You are not a participant in this thread." } });
    }
    const { rows: parts } = await pool.query(`SELECT user_id FROM chat_participants WHERE thread_id = $1`, [thread.id]);
    const otherIds = parts.map((p) => p.user_id).filter((id) => String(id) !== String(req.user.id));

    const { rows } = await pool.query(
      `INSERT INTO chat_messages (id, thread_id, sender_id, receiver_id, property_id, message, is_manager_private, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW()) RETURNING *`,
      [thread.id, req.user.id, otherIds[0] || null, thread.property_id || null, req.body.body, thread.is_manager_tenant]
    );
    await pool.query(`UPDATE chat_threads SET updated_at = NOW() WHERE id = $1`, [thread.id]);

    // Notify ONLY thread participants (NEVER landlord if not a participant!)
    await notify(
      "message_received",
      {
        recipients: otherIds,
        actorId: req.user.id,
        entityType: "chat_thread",
        entityId: thread.id,
        vars: { actor: req.user.name || "User" },
      },
      pool
    );
    res.status(201).json({ message: rows[0] });
  })
);

router.post(
  "/chat/threads/:id/attachments",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ fileBase64: z.string().min(10), fileName: z.string().min(1).max(255) }) }),
  asyncHandler(async (req, res) => {
    const thread = await requireThreadParticipant(pool, req.params.id, req.user.id);
    if (!thread) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Not a participant." } });
    const saved = saveValidatedFile({ base64Data: req.body.fileBase64, purpose: "chat" });
    const { rows: fRows } = await pool.query(
      `INSERT INTO files (owner_id, purpose, storage_key, original_name, mime, size, size_bytes, sha256, visibility, attached_at)
       VALUES ($1, 'chat', $2, $3, $4, $5::int, $5::bigint, $6, 'private', NOW()) RETURNING *`,
      [req.user.id, saved.storageKey, req.body.fileName, saved.mimeType, saved.sizeBytes, saved.sha256]
    );
    const token = createSignedFileToken(saved.storageKey, 300, { userId: req.user.id, fileId: fRows[0].id });
    res.status(201).json({ file: fRows[0], signedUrl: `/api/files/signed/${token}` });
  })
);

router.patch(
  "/chat/threads/:id/mute",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ muted: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query(
      `UPDATE chat_participants SET muted = $1 WHERE thread_id = $2 AND user_id = $3`,
      [req.body.muted, req.params.id, req.user.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Thread not found." } });
    res.json({ ok: true, muted: req.body.muted });
  })
);

router.post(
  "/chat/threads/:id/read",
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query(
      `UPDATE chat_participants SET last_read_at = NOW() WHERE thread_id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Thread not found." } });
    res.json({ ok: true });
  })
);

router.post(
  "/chat/threads/:id/report",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(1000), messageId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const thread = await requireThreadParticipant(pool, req.params.id, req.user.id);
    if (!thread) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Not a participant." } });
    const { rows } = await pool.query(
      `INSERT INTO chat_reports (thread_id, message_id, reporter_id, reason) VALUES ($1, $2, $3, $4) RETURNING *`,
      [thread.id, req.body.messageId || null, req.user.id, req.body.reason]
    );
    const { rows: admins } = await pool.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
    await notify(
      "thread_reported",
      {
        recipients: admins.map((a) => a.id),
        actorId: req.user.id,
        entityType: "chat_thread",
        entityId: thread.id,
        vars: { actor: req.user.name || "User" },
      },
      pool
    );
    res.status(201).json({ report: rows[0] });
  })
);

// POST /api/chat/threads/:id/add-landlord (Tenant adds landlord to manager-tenant thread)
router.post(
  "/chat/threads/:id/add-landlord",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ landlordId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const thread = await requireThreadParticipant(pool, req.params.id, req.user.id);
    if (!thread) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Not a participant." } });
    await pool.query(
      `INSERT INTO chat_participants (thread_id, user_id, added_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [thread.id, req.body.landlordId, req.user.id]
    );
    await pool.query(`UPDATE chat_threads SET is_manager_tenant = FALSE, landlord_id = $1, updated_at = NOW() WHERE id = $2`, [
      req.body.landlordId,
      thread.id,
    ]);
    const { rows: parts } = await pool.query(`SELECT user_id FROM chat_participants WHERE thread_id = $1`, [thread.id]);
    await notify(
      "landlord_added_to_thread",
      {
        recipients: parts.map((p) => p.user_id),
        actorId: req.user.id,
        entityType: "chat_thread",
        entityId: thread.id,
        vars: { actor: req.user.name || "Tenant" },
      },
      pool
    );
    res.json({ ok: true, landlordId: req.body.landlordId });
  })
);

// §6.9 Support Tickets (User side — internal notes NEVER returned!)
router.get(
  "/support/tickets",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, user_id, subject, category, status, priority, urgent, created_at, updated_at, resolved_at
       FROM support_tickets WHERE user_id = $1 ORDER BY updated_at DESC`,
      [req.user.id]
    );
    res.json({ tickets: rows, items: rows });
  })
);

router.post(
  "/support/tickets",
  requireAuth,
  validate({
    body: z.object({
      subject: z.string().min(3).max(200),
      category: z.string().max(60).default("general"),
      message: z.string().min(2).max(4000),
      urgent: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const created = await withTransaction(async (tx) => {
      const priority = req.body.urgent ? "urgent" : "normal";
      const { rows: tRows } = await tx.query(
        `INSERT INTO support_tickets (user_id, subject, category, status, priority, urgent, updated_at)
         VALUES ($1, $2, $3, 'open', $4, $5, NOW()) RETURNING id, user_id, subject, category, status, priority, urgent, created_at`,
        [req.user.id, req.body.subject, req.body.category, priority, req.body.urgent]
      );
      const { rows: mRows } = await tx.query(
        `INSERT INTO support_messages (ticket_id, user_id, author_id, sender_role, body, message, from_support, internal)
         VALUES ($1, $2, $2, $3, $4, $4, FALSE, FALSE) RETURNING id, ticket_id, sender_role, body, created_at`,
        [tRows[0].id, req.user.id, req.user.role, req.body.message]
      );
      const { rows: admins } = await tx.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
      await notify(
        req.body.urgent ? "support_ticket_urgent" : "support_ticket_new",
        {
          recipients: admins.map((a) => a.id),
          actorId: req.user.id,
          entityType: "support_ticket",
          entityId: tRows[0].id,
          vars: { actor: req.user.name || "User", subject: req.body.subject },
        },
        tx
      );
      return { ticket: tRows[0], message: mRows[0] };
    });
    res.status(201).json(created);
  })
);

router.get(
  "/support/tickets/:id",
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, user_id, subject, category, status, priority, urgent, created_at, updated_at, resolved_at
       FROM support_tickets WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Ticket not found." } });
    // NEVER return internal notes to users (§6.9 / §6.13)
    const { rows: msgs } = await pool.query(
      `SELECT id, ticket_id, sender_role, COALESCE(body, message) AS body, from_support, created_at
       FROM support_messages WHERE ticket_id = $1 AND internal = FALSE ORDER BY created_at ASC`,
      [rows[0].id]
    );
    res.json({ ticket: rows[0], messages: msgs });
  })
);

router.post(
  "/support/tickets/:id/messages",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ body: z.string().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const { rows: tRows } = await pool.query(
      `SELECT id, subject FROM support_tickets WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (tRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Ticket not found." } });
    const { rows } = await pool.query(
      `INSERT INTO support_messages (ticket_id, user_id, author_id, sender_role, body, message, from_support, internal)
       VALUES ($1, $2, $2, $3, $4, $4, FALSE, FALSE) RETURNING id, ticket_id, sender_role, body, created_at`,
      [tRows[0].id, req.user.id, req.user.role, req.body.body]
    );
    await pool.query(`UPDATE support_tickets SET status = 'open', updated_at = NOW() WHERE id = $1`, [tRows[0].id]);
    const { rows: admins } = await pool.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
    await notify(
      "support_reply_from_user",
      {
        recipients: admins.map((a) => a.id),
        actorId: req.user.id,
        entityType: "support_ticket",
        entityId: tRows[0].id,
        vars: { actor: req.user.name || "User", subject: tRows[0].subject },
      },
      pool
    );
    res.status(201).json({ message: rows[0] });
  })
);

// =========================================================================
// §6.10 CANONICAL MANAGERS & APPROVAL REQUESTS
// =========================================================================

router.post(
  "/managers",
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
    const { name, email, phone, propertyIds, permissions, costLimitKobo, exclusive } = req.body;
    const cleanEmail = email.trim().toLowerCase();
    const { rows: excl } = await pool.query(
      `SELECT id FROM manager_access WHERE LOWER(invited_email) = $1 AND LOWER(status::text) = 'active' AND exclusive = TRUE AND landlord_id <> $2 AND deleted_at IS NULL`,
      [cleanEmail, req.user.id]
    );
    if (excl.length > 0) {
      return res.status(409).json({ error: { code: "EXCLUSIVE_MANAGER_CONFLICT", message: "Manager has an exclusive agreement with another landlord." } });
    }
    const mergedPerms = {
      view_assigned: true,
      edit_property: true,
      publish_listing: false,
      review_applications: true,
      decide_applications: false,
      handle_maintenance: true,
      generate_invoices: true,
      view_financials: false,
      create_leases: true,
      sign_leases: false,
      end_tenancy: false,
      ...permissions,
    };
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
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'INVITED'::"ManagerAccessStatus", $5::uuid[], $6::jsonb, $7, $8, NOW())
         RETURNING *`,
        [req.user.id, mgrUserId, cleanEmail, name, propertyIds, JSON.stringify(mergedPerms), costLimitKobo, exclusive]
      );
      await tx.query(
        `INSERT INTO invite_tokens (token_hash, role, email, phone, invited_name, inviter_id, metadata)
         VALUES ($1, 'manager', $2, $3, $4, $5, $6::jsonb)`,
        [tokenHash, cleanEmail, phone || null, name, req.user.id, JSON.stringify({ propertyIds, permissions: mergedPerms, name })]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "user",
        action: "manager.invited",
        targetType: "manager_access",
        targetId: rows[0].id,
        req,
      });
      return rows[0];
    });
    res.status(201).json({ manager: access, ...(process.env.NODE_ENV !== "production" ? { inviteToken: rawToken } : {}) });
  })
);

router.get(
  "/managers/:id",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res, next) => {
    if (!UUID_RE.test(req.params.id)) return next();
    const { rows } = await pool.query(
      `SELECT id, landlord_id, manager_user_id, invited_email, invitee_name, status,
              property_ids, permissions, cost_limit_kobo, exclusive, accepted_at, created_at
       FROM manager_access WHERE id = $1 AND landlord_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Manager not found." } });
    res.json({ manager: rows[0] });
  })
);

router.patch(
  "/managers/:id/permissions",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema, body: z.object({ permissions: z.record(z.boolean()), costLimitKobo: z.number().int().nonnegative().optional() }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE manager_access
         SET permissions = COALESCE(permissions, '{}'::jsonb) || $1::jsonb,
             cost_limit_kobo = COALESCE($2, cost_limit_kobo),
             updated_at = NOW()
         WHERE id = $3 AND landlord_id = $4 AND deleted_at IS NULL RETURNING *`,
        [JSON.stringify(req.body.permissions), req.body.costLimitKobo ?? null, req.params.id, req.user.id]
      );
      if (rows.length === 0) {
        const err = new Error("Manager not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "user",
        action: "manager.permissions_updated",
        targetType: "manager_access",
        targetId: rows[0].id,
        after: rows[0].permissions,
        req,
      });
      if (rows[0].manager_user_id) {
        await notify(
          "permission_changed",
          {
            recipients: [rows[0].manager_user_id],
            actorId: req.user.id,
            landlordId: req.user.id,
            entityType: "manager_access",
            entityId: rows[0].id,
            vars: { landlord: req.user.name || "Landlord" },
          },
          tx
        );
      }
      return rows[0];
    });
    res.json({ manager: updated });
  })
);

router.patch(
  "/managers/:id/properties",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema, body: z.object({ propertyIds: z.array(z.string().uuid()) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE manager_access SET property_ids = $1::uuid[], updated_at = NOW()
       WHERE id = $2 AND landlord_id = $3 AND deleted_at IS NULL RETURNING *`,
      [req.body.propertyIds, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Manager not found." } });
    res.json({ manager: rows[0] });
  })
);

router.patch(
  "/managers/:id/status",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema, body: z.object({ status: z.enum(["active", "suspended"]) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE manager_access
       SET status = $1::"ManagerAccessStatus",
           suspended_at = CASE WHEN $1 = 'SUSPENDED' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $2 AND landlord_id = $3 AND deleted_at IS NULL RETURNING *`,
      [req.body.status.toUpperCase(), req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Manager not found." } });
    if (rows[0].manager_user_id && req.body.status === "suspended") {
      await notify(
        "manager_suspended",
        {
          recipients: [rows[0].manager_user_id],
          actorId: req.user.id,
          landlordId: req.user.id,
          entityType: "manager_access",
          entityId: rows[0].id,
          vars: { landlord: req.user.name || "Landlord" },
        },
        pool
      );
    }
    res.json({ manager: rows[0] });
  })
);

// GET /api/managers/:id/activity — actions only, this landlord's data only, NEVER message text
router.get(
  "/managers/:id/activity",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows: mRows } = await pool.query(
      `SELECT id FROM manager_access WHERE id = $1 AND landlord_id = $2`,
      [req.params.id, req.user.id]
    );
    if (mRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Manager not found." } });
    const { rows } = await pool.query(
      `SELECT id, action, target_type, target_id, created_at
       FROM manager_activity
       WHERE link_id = $1 AND landlord_id = $2
       ORDER BY created_at DESC LIMIT 100`,
      [mRows[0].id, req.user.id]
    );
    res.json({ activity: rows, items: rows });
  })
);

// GET /api/managers/:id/performance — this landlord's data only
router.get(
  "/managers/:id/performance",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows: mRows } = await pool.query(
      `SELECT * FROM manager_access WHERE id = $1 AND landlord_id = $2`,
      [req.params.id, req.user.id]
    );
    if (mRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Manager not found." } });
    const link = mRows[0];
    const { rows: act } = await pool.query(
      `SELECT COUNT(*)::int AS total_actions FROM manager_activity WHERE link_id = $1 AND landlord_id = $2`,
      [link.id, req.user.id]
    );
    const { rows: maint } = await pool.query(
      `SELECT COUNT(*)::int AS total_repairs,
              COUNT(*) FILTER (WHERE LOWER(mr.status) IN ('resolved', 'closed'))::int AS resolved_repairs
       FROM maintenance_requests mr
       JOIN properties p ON p.id = mr.property_id
       WHERE p.landlord_id = $1 AND ($2::uuid[] IS NULL OR cardinality($2::uuid[]) = 0 OR mr.property_id = ANY($2::uuid[]))`,
      [req.user.id, link.property_ids || []]
    );
    res.json({
      managerId: link.id,
      totalActions: act[0]?.total_actions || 0,
      totalRepairsInScope: maint[0]?.total_repairs || 0,
      resolvedRepairsInScope: maint[0]?.resolved_repairs || 0,
    });
  })
);

// §6.10 Canonical /api/approval-requests
router.get(
  "/approval-requests",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ar.*, u.first_name || ' ' || u.last_name AS manager_name
       FROM approval_requests ar
       JOIN users u ON u.id = ar.manager_user_id
       WHERE ar.landlord_id = $1
       ORDER BY ar.created_at DESC LIMIT 100`,
      [req.user.id]
    );
    res.json({ approvalRequests: rows, items: rows });
  })
);

router.post(
  "/approval-requests",
  requireAuth,
  requireRole("manager"),
  resolveScope,
  validate({
    body: z.object({
      permKey: z.string().min(2).max(60),
      targetType: z.string().min(2).max(60),
      targetId: z.string().uuid().optional().nullable(),
      amountKobo: z.number().int().nonnegative().optional().nullable(),
      note: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { rows: linkRows } = await pool.query(
      `SELECT id FROM manager_access WHERE landlord_id = $1 AND manager_user_id = $2 AND LOWER(status::text) = 'active' LIMIT 1`,
      [req.scope.landlordId, req.user.id]
    );
    if (linkRows.length === 0) return res.status(403).json({ error: { code: "FORBIDDEN", message: "No active manager link." } });
    const { rows } = await pool.query(
      `INSERT INTO approval_requests (
         manager_access_id, landlord_id, manager_user_id, permission_key, action,
         target_type, target_id, amount_kobo, note, status, updated_at
       )
       VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, 'pending', NOW()) RETURNING *`,
      [
        linkRows[0].id,
        req.scope.landlordId,
        req.user.id,
        req.body.permKey,
        req.body.targetType,
        req.body.targetId || null,
        req.body.amountKobo ?? null,
        req.body.note || null,
      ]
    );
    await notify(
      "approval_requested",
      {
        recipients: [req.scope.landlordId],
        actorId: req.user.id,
        landlordId: req.scope.landlordId,
        entityType: "approval_request",
        entityId: rows[0].id,
        vars: { actor: req.user.name || "Manager", permission: req.body.permKey },
      },
      pool
    );
    res.status(201).json({ approvalRequest: rows[0] });
  })
);

router.post(
  "/approval-requests/:id/respond",
  requireAuth,
  requireRole("landlord"),
  validate({
    params: idParamSchema,
    body: z.object({ decision: z.enum(["approved_once", "granted", "declined"]), reason: z.string().max(500).optional() }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE approval_requests
         SET status = $1, decision_reason = $2, decided_by_id = $3, decided_at = NOW(), updated_at = NOW()
         WHERE id = $4 AND landlord_id = $3 AND status = 'pending'
         RETURNING *`,
        [req.body.decision, req.body.reason || null, req.user.id, req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Pending approval request not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const ar = rows[0];
      if (req.body.decision === "granted" && ar.permission_key) {
        await tx.query(
          `UPDATE manager_access SET permissions = COALESCE(permissions, '{}'::jsonb) || $1::jsonb, updated_at = NOW() WHERE id = $2`,
          [JSON.stringify({ [ar.permission_key]: true }), ar.manager_access_id]
        );
      }
      await resolveNotificationsForEntity(tx, "approval_request", ar.id);
      await notify(
        "approval_decided",
        {
          recipients: [ar.manager_user_id],
          actorId: req.user.id,
          landlordId: req.user.id,
          entityType: "approval_request",
          entityId: ar.id,
          vars: { decision: req.body.decision, permission: ar.permission_key },
        },
        tx
      );
      return ar;
    });
    res.json({ approvalRequest: updated });
  })
);

// =========================================================================
// §6.11 CANONICAL REVIEWS & SCORES
// =========================================================================

router.get(
  "/reviews/eligible",
  requireAuth,
  requireRole("tenant", "landlord", "manager"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const isTenant = req.user.role === "tenant";
    const userId = isTenant ? req.user.id : (req.scope?.landlordId || req.user.id);
    const { rows } = await pool.query(
      `SELECT t.id AS tenancy_id,
              t.status AS tenancy_status,
              t.start_date,
              t.end_date,
              t.ended_at,
              t.property_id,
              p.title AS property_title,
              pu.unit_name,
              l.id AS lease_id,
              ${isTenant ? "t.landlord_id" : "t.tenant_id"} AS counterpart_id,
              ${isTenant ? "COALESCE(ld.first_name || ' ' || ld.last_name, ld.email)" : "COALESCE(tn.first_name || ' ' || tn.last_name, tn.email)"} AS counterpart_name,
              ${isTenant ? "'landlord'" : "'tenant'"} AS counterpart_role,
              (SELECT row_to_json(mr) FROM (
                SELECT id, rating, ratings_breakdown, comment, would_rent_again, status, created_at, published_at
                FROM ratings
                WHERE (tenancy_id = t.id OR (lease_id IS NOT NULL AND lease_id = l.id))
                  AND rater_id = $1
                LIMIT 1
              ) mr) AS my_review,
              EXISTS (
                SELECT 1 FROM ratings
                WHERE (tenancy_id = t.id OR (lease_id IS NOT NULL AND lease_id = l.id))
                  AND rater_id <> $1
              ) AS counterpart_submitted
       FROM tenancies t
       LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id)
       LEFT JOIN property_units pu ON pu.id = t.unit_id
       LEFT JOIN leases l ON l.tenancy_id = t.id AND l.deleted_at IS NULL
       LEFT JOIN users ld ON ld.id = t.landlord_id
       LEFT JOIN users tn ON tn.id = t.tenant_id
       WHERE ${isTenant ? "t.tenant_id = $1" : "t.landlord_id = $1"}
         AND LOWER(COALESCE(t.status, '')) IN ('ended', 'terminated', 'expired', 'completed')
       ORDER BY COALESCE(t.ended_at, t.updated_at, t.created_at) DESC`,
      [userId]
    );
    const items = rows.map((r) => ({
      ...r,
      needs_review: !r.my_review,
    }));
    res.json({ eligible: items, items, pendingCount: items.filter((i) => i.needs_review).length });
  })
);

router.get(
  "/reviews",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    const targetUserId = String(req.query.userId || req.user.id);
    const viewer = { ...req.user, effectiveLandlordId: req.scope?.landlordId || req.user.id };
    const vis = await canViewUserScoreAndReviews(pool, viewer, targetUserId);
    if (!vis.allowed) {
      return res.status(vis.status || 403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to view this user's reviews." } });
    }
    const { rows } = await pool.query(
      `SELECT r.*,
              EXISTS (SELECT 1 FROM ratings r2 WHERE r2.lease_id = r.lease_id AND r2.rater_id <> r.rater_id) AS counterpart_submitted
       FROM ratings r
       WHERE r.ratee_id = $1 AND r.is_hidden = FALSE
       ORDER BY r.created_at DESC`,
      [targetUserId]
    );
    const fourteenDaysAgo = Date.now() - 14 * 86400000;
    const visible = rows.filter(
      (r) => r.status === "published" || r.counterpart_submitted || new Date(r.created_at).getTime() <= fourteenDaysAgo
    );
    res.json({ reviews: visible, items: visible, count: visible.length });
  })
);

router.post(
  "/reviews",
  requireAuth,
  requireRole("tenant", "landlord"),
  validate({
    body: z.object({
      tenancyId: z.string().uuid().optional(),
      leaseId: z.string().uuid().optional(),
      ratings: z.record(z.number().min(1).max(5)).optional(),
      rating: z.number().min(1).max(5).optional(),
      text: z.string().max(500).optional(),
      wouldRentAgain: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      let lease = null;
      let tenancy = null;
      if (req.body.tenancyId) {
        const { rows } = await tx.query(`SELECT * FROM tenancies WHERE id = $1`, [req.body.tenancyId]);
        tenancy = rows[0] || null;
        if (tenancy) {
          const { rows: lRows } = await tx.query(`SELECT * FROM leases WHERE tenancy_id = $1 LIMIT 1`, [tenancy.id]);
          lease = lRows[0] || null;
        }
      } else if (req.body.leaseId) {
        const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1`, [req.body.leaseId]);
        lease = rows[0] || null;
      }

      const tenantId = tenancy?.tenant_id || lease?.tenant_id;
      const landlordId = tenancy?.landlord_id || lease?.landlord_id;
      const status = String(tenancy?.status || lease?.status || "").toLowerCase();
      if (!tenantId || !landlordId) {
        const err = new Error("Tenancy or lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (!["ended", "terminated", "expired", "completed"].includes(status)) {
        const err = new Error("Reviews can only be submitted for an ended tenancy.");
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const isTenant = String(tenantId) === String(req.user.id);
      const isLandlord = String(landlordId) === String(req.user.id);
      if (!isTenant && !isLandlord) {
        const err = new Error("Forbidden.");
        err.statusCode = 403;
        err.code = "FORBIDDEN";
        throw err;
      }

      const subjectId = isTenant ? landlordId : tenantId;
      const ratingType = isTenant ? "tenant_rates_landlord" : "landlord_rates_tenant";
      const matchCol = tenancy ? "tenancy_id" : "lease_id";
      const matchId = tenancy ? tenancy.id : lease.id;

      const { rows: existingOwn } = await tx.query(
        `SELECT id FROM ratings WHERE ${matchCol} = $1 AND rater_id = $2 LIMIT 1`,
        [matchId, req.user.id]
      );
      if (existingOwn.length > 0) {
        const err = new Error("You have already submitted a review for this tenancy.");
        err.statusCode = 409;
        err.code = "DUPLICATE_REVIEW";
        throw err;
      }

      const breakdown = req.body.ratings || {};
      const vals = Object.values(breakdown).map(Number).filter((n) => Number.isFinite(n));
      const overall = req.body.rating ?? (vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 5);

      const { rows: created } = await tx.query(
        `INSERT INTO ratings (
           id, lease_id, tenancy_id, property_id, rater_id, ratee_id, rating_type,
           rating, ratings_breakdown, comment, would_rent_again, status
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, 'pending_both')
         RETURNING *`,
        [
          lease?.id || null,
          tenancy?.id || null,
          tenancy?.property_id || lease?.property_id || null,
          req.user.id,
          subjectId,
          ratingType,
          overall,
          JSON.stringify(breakdown),
          req.body.text || null,
          req.body.wouldRentAgain ?? null,
        ]
      );

      // Resolve pending review_window_open notification for this user
      await tx.query(
        `UPDATE notifications
         SET resolved_at = COALESCE(resolved_at, NOW()),
             is_read = TRUE,
             read_at = COALESCE(read_at, NOW())
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND resolved_at IS NULL
           AND (
             type = 'review_window_open'
             OR event_type = 'review_window_open'
             OR (entity_type = 'tenancy' AND entity_id::text = $2::text)
           )`,
        [req.user.id, matchId]
      );

      // Check if counterpart already submitted for this tenancy/lease -> double-blind reveal BOTH!
      const { rows: counter } = await tx.query(
        `SELECT id FROM ratings WHERE ${matchCol} = $1 AND rater_id <> $2 LIMIT 1`,
        [matchId, req.user.id]
      );
      let revealed = false;
      if (counter.length > 0) {
        await tx.query(
          `UPDATE ratings SET status = 'published', published_at = NOW(), revealed_at = NOW() WHERE ${matchCol} = $1`,
          [matchId]
        );
        revealed = true;
        await recomputeUserScore(tx, tenantId, "tenant");
        await recomputeUserScore(tx, landlordId, "landlord");
        await notify(
          "review_published",
          {
            recipients: [tenantId, landlordId],
            entityType: "review",
            entityId: created[0].id,
            vars: {},
          },
          tx
        );
      }

      return { review: { ...created[0], status: revealed ? "published" : "pending_both" }, revealed };
    });

    res.status(201).json(result);
  })
);

router.post(
  "/reviews/:id/reply",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ reply: z.string().min(1).max(1000) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE ratings SET reply_text = $1, replied_at = NOW()
       WHERE id = $2 AND ratee_id = $3 AND reply_text IS NULL RETURNING *`,
      [req.body.reply, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Review not found or already replied." } });
    await notify(
      "review_reply",
      {
        recipients: [rows[0].rater_id],
        actorId: req.user.id,
        entityType: "review",
        entityId: rows[0].id,
        vars: { actor: req.user.name || "User" },
      },
      pool
    );
    res.json({ review: rows[0] });
  })
);

router.post(
  "/reviews/:id/flag",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(500) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE ratings SET flagged_reason = $1, flagged_at = NOW()
       WHERE id = $2 AND (ratee_id = $3 OR rater_id = $3) RETURNING *`,
      [req.body.reason, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Review not found." } });
    const { rows: admins } = await pool.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
    await notify(
      "review_flagged",
      {
        recipients: admins.map((a) => a.id),
        actorId: req.user.id,
        entityType: "review",
        entityId: rows[0].id,
        vars: { reason: req.body.reason },
      },
      pool
    );
    res.json({ ok: true, flaggedAt: rows[0].flagged_at });
  })
);

router.get(
  "/scores/:userId",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    const viewer = { ...req.user, effectiveLandlordId: req.scope?.landlordId || req.user.id };
    const vis = await canViewUserScoreAndReviews(pool, viewer, req.params.userId);
    if (!vis.allowed) {
      return res.status(vis.status || 403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to view this user's score." } });
    }
    const score = await recomputeUserScore(pool, req.params.userId, vis.targetRole);
    res.json({
      userId: score.user_id,
      role: score.role,
      stars: score.stars,
      displayLabel: score.display_label,
      summary: score.summary,
      components: score.components,
      reviewCount: score.review_count,
    });
  })
);

export default router;
