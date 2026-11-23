import crypto from "node:crypto";
import express from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import {
  requireAuth,
  requirePermission,
  requireRole,
  requireVerified,
  resolveScope,
} from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { idParamSchema } from "../utils/validationSchemas.js";
import {
  assertApplicationTransition,
  enqueueScheduledJob,
  normalizeAppStatus,
  recordApplicationEvent,
} from "../services/applicationStateMachine.js";
import {
  createDraftLeaseWithVersion,
  createMoveInInvoiceForLease,
  renderAndLockExecutedLease,
  reviseLeaseVersion,
  storePdfAsFile,
} from "../services/leaseService.js";
import { buildPdfDocument } from "../documents/pdfBuilder.js";
import { createSignedFileToken } from "../services/storageService.js";
import { checkLandlordPayoutAccount } from "../controllers/rentController.js";
import { dispatchNotification, notify, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { getTenancyContacts } from "../services/tenancyContactsService.js";
import { recordAuditLog } from "../services/auditService.js";
import { getNow } from "../utils/clock.js";

const router = express.Router();

const publicVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 60 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many verification attempts." } },
});

function hasScopeAccessToProperty(req, propertyId) {
  if (req.user.role !== "manager") return true;
  if (!req.scope?.allowedPropertyIds) return true;
  return req.scope.allowedPropertyIds.map(String).includes(String(propertyId));
}

async function getPermittedManagerIds(db, landlordId, propertyId, permKey) {
  const { rows } = await db.query(
    `SELECT manager_user_id, permissions, property_ids
     FROM manager_access
     WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL`,
    [landlordId]
  );
  return rows
    .filter((m) => {
      const inProp = !Array.isArray(m.property_ids) || m.property_ids.length === 0 || m.property_ids.map(String).includes(String(propertyId));
      const hasPerm = !permKey || Boolean(m.permissions?.[permKey]);
      return inProp && hasPerm;
    })
    .map((m) => m.manager_user_id);
}

// =========================================================================
// §6.5 VIEWINGS
// =========================================================================

// POST /api/listings/:id/viewings — tenant proposes up to 3 slots
router.post(
  "/listings/:id/viewings",
  requireAuth,
  requireRole("tenant"),
  validate({
    params: idParamSchema,
    body: z.object({
      proposedSlots: z.array(z.string().min(4)).min(1).max(3),
      unitId: z.string().uuid().optional().nullable(),
      note: z.string().max(500).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { rows: pRows } = await pool.query(
      `SELECT id, title, landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`,
      [req.params.id]
    );
    if (pRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found." } });
    const prop = pRows[0];

    const firstSlot = new Date(req.body.proposedSlots[0]);
    const validFirst = Number.isNaN(firstSlot.getTime()) ? new Date() : firstSlot;

    const { rows } = await pool.query(
      `INSERT INTO viewings (
         id, listing_id, property_id, unit_id, tenant_id, landlord_id, status,
         proposed_at, proposed_slots, proposed_by, note, updated_at
       )
       VALUES (gen_random_uuid(), $1, $1, $2, $3, $4, 'requested', $5, $6::jsonb, 'tenant', $7, NOW())
       RETURNING *`,
      [
        prop.id,
        req.body.unitId || null,
        req.user.id,
        prop.landlord_id,
        validFirst,
        JSON.stringify(req.body.proposedSlots),
        req.body.note || null,
      ]
    );

    const mgrs = await getPermittedManagerIds(pool, prop.landlord_id, prop.id, "review_applications");
    await notify(
      "viewing_requested",
      {
        recipients: [prop.landlord_id, ...mgrs],
        actorId: req.user.id,
        landlordId: prop.landlord_id,
        entityType: "viewing",
        entityId: rows[0].id,
        vars: { actor: req.user.name || "Applicant", property: prop.title },
      },
      pool
    );

    res.status(201).json({ viewing: rows[0] });
  })
);

// GET /api/viewings — scoped list
router.get(
  "/viewings",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    let sql;
    let params;
    if (req.user.role === "tenant") {
      sql = `SELECT v.*, p.title AS property_title, p.address_line1 AS property_address
             FROM viewings v LEFT JOIN properties p ON p.id = COALESCE(v.property_id, v.listing_id)
             WHERE v.tenant_id = $1 ORDER BY v.created_at DESC`;
      params = [req.user.id];
    } else if (req.user.role === "landlord" || req.user.role === "manager") {
      params = [req.scope.landlordId];
      let scopeClause = "";
      if (req.scope.allowedPropertyIds) {
        params.push(req.scope.allowedPropertyIds);
        scopeClause = ` AND COALESCE(v.property_id, v.listing_id) = ANY($2::uuid[])`;
      }
      sql = `SELECT v.*, p.title AS property_title, u.first_name AS tenant_first_name, u.last_name AS tenant_last_name
             FROM viewings v
             LEFT JOIN properties p ON p.id = COALESCE(v.property_id, v.listing_id)
             LEFT JOIN users u ON u.id = v.tenant_id
             WHERE v.landlord_id = $1 ${scopeClause}
             ORDER BY v.created_at DESC`;
    } else {
      sql = `SELECT v.*, p.title AS property_title FROM viewings v LEFT JOIN properties p ON p.id = COALESCE(v.property_id, v.listing_id) ORDER BY v.created_at DESC LIMIT 200`;
      params = [];
    }
    const { rows } = await pool.query(sql, params);
    res.json({ viewings: rows, items: rows });
  })
);

// PATCH /api/viewings/:id — confirm, reschedule, cancel, mark done
router.patch(
  "/viewings/:id",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      action: z.enum(["confirm", "reschedule", "cancel", "done"]).optional(),
      status: z.enum(["requested", "confirmed", "rescheduled", "done", "cancelled"]).optional(),
      confirmedSlot: z.string().optional(),
      proposedSlots: z.array(z.string()).min(1).max(3).optional(),
      note: z.string().max(500).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT v.*, p.title AS property_title
         FROM viewings v
         LEFT JOIN properties p ON p.id = COALESCE(v.property_id, v.listing_id)
         WHERE v.id = $1 FOR UPDATE OF v`,
        [req.params.id]
      );
      if (rows.length === 0) {
        const err = new Error("Viewing not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const v = rows[0];
      const isTenant = String(v.tenant_id) === String(req.user.id);
      const isLandlordSide =
        (req.user.role === "landlord" || req.user.role === "manager") &&
        String(v.landlord_id) === String(req.scope?.landlordId) &&
        hasScopeAccessToProperty(req, v.property_id || v.listing_id);

      if (!isTenant && !isLandlordSide && req.user.role !== "admin") {
        const err = new Error("Viewing not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (req.user.role === "manager" && !req.scope?.permissions?.review_applications) {
        const err = new Error("Permission review_applications required.");
        err.statusCode = 403;
        err.code = "PERMISSION_REQUIRED";
        throw err;
      }

      const action = req.body.action || req.body.status;
      let nextStatus = v.status;
      let confirmedSlot = v.confirmed_slot;
      let proposedSlots = v.proposed_slots;

      if (action === "confirm" || action === "confirmed") {
        nextStatus = "confirmed";
        confirmedSlot = req.body.confirmedSlot || (Array.isArray(v.proposed_slots) && v.proposed_slots[0]) || new Date().toISOString();
      } else if (action === "reschedule" || action === "rescheduled") {
        nextStatus = "rescheduled";
        if (req.body.proposedSlots) proposedSlots = req.body.proposedSlots;
      } else if (action === "cancel" || action === "cancelled") {
        nextStatus = "cancelled";
      } else if (action === "done") {
        nextStatus = "done";
      }

      const { rows: updated } = await tx.query(
        `UPDATE viewings
         SET status = $1::text,
             confirmed_slot = $2,
             proposed_slots = $3::jsonb,
             note = COALESCE($4, note),
             decided_at = CASE WHEN $1::text IN ('confirmed','cancelled','done') THEN NOW() ELSE decided_at END,
             cancelled_by_id = CASE WHEN $1::text = 'cancelled' THEN $5 ELSE cancelled_by_id END,
             updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [nextStatus, confirmedSlot, JSON.stringify(proposedSlots || []), req.body.note ?? null, req.user.id, v.id]
      );

      if (nextStatus === "confirmed" && confirmedSlot) {
        const slotDate = new Date(confirmedSlot);
        if (!Number.isNaN(slotDate.getTime())) {
          for (const hrs of [24, 2]) {
            const dueAt = new Date(slotDate.getTime() - hrs * 3600000);
            await enqueueScheduledJob(tx, {
              type: `viewing_reminder_${hrs}h`,
              entityType: "viewing",
              entityId: v.id,
              dueAt,
              payload: {
                notification: {
                  userId: v.tenant_id,
                  eventKey: "viewing_reminder",
                  type: "viewing_reminder",
                  kind: "update",
                  category: "applications",
                  title: `Viewing reminder (${hrs}h)`,
                  body: `Your viewing for ${v.property_title || "the property"} is in ${hrs} hour(s).`,
                  entityType: "viewing",
                  entityId: v.id,
                },
              },
            });
          }
        }
        await notify(
          "viewing_confirmed",
          {
            recipients: [v.tenant_id, v.landlord_id],
            actorId: req.user.id,
            landlordId: v.landlord_id,
            entityType: "viewing",
            entityId: v.id,
            vars: { property: v.property_title || "Property", slot: String(confirmedSlot) },
          },
          tx
        );
      } else if (nextStatus === "rescheduled" || nextStatus === "cancelled") {
        const other = isTenant ? [v.landlord_id] : [v.tenant_id];
        await notify(
          "viewing_changed",
          {
            recipients: other,
            actorId: req.user.id,
            landlordId: v.landlord_id,
            entityType: "viewing",
            entityId: v.id,
            vars: { actor: req.user.name || "Party", property: v.property_title || "Property", status: nextStatus },
          },
          tx
        );
      }

      return updated[0];
    });

    res.json({ viewing: result });
  })
);

// =========================================================================
// §6.5 APPLICATIONS (CANONICAL STATE MACHINE & SUB-RESOURCES)
// =========================================================================

// POST /api/applications — canonical draft creation (falls through to legacy if not draft)
router.post(
  "/applications",
  requireAuth,
  requireRole("tenant"),
  requireVerified,
  asyncHandler(async (req, res, next) => {
    const isDraftFlow =
      req.body?.asDraft === true ||
      req.body?.status === "draft" ||
      (req.body?.listingId !== undefined && req.body?.submit !== true);
    if (!isDraftFlow) return next();

    const propertyId = req.body.propertyId || req.body.listingId;
    if (!propertyId) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "listingId or propertyId is required." } });
    }
    const { rows: pRows } = await pool.query(`SELECT id, landlord_id, title FROM properties WHERE id = $1 AND deleted_at IS NULL`, [
      propertyId,
    ]);
    if (pRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found." } });
    const prop = pRows[0];

    let unitId = req.body.unitId || null;
    if (!unitId) {
      const { rows: uRows } = await pool.query(
        `SELECT id FROM property_units WHERE property_id = $1 ORDER BY unit_name ASC LIMIT 1`,
        [prop.id]
      );
      unitId = uRows[0]?.id || null;
    }

    if (unitId) {
      const { rows: active } = await pool.query(
        `SELECT id FROM property_applications
         WHERE tenant_id = $1 AND unit_id = $2 AND deleted_at IS NULL
           AND LOWER(COALESCE(status,'')) IN (
             'submitted','under_review','info_requested','shortlisted','offer_sent',
             'offer_accepted','lease_in_progress','awaiting_move_in_payment','ready_for_move_in','pending','approved'
           )
         LIMIT 1`,
        [req.user.id, unitId]
      );
      if (active.length > 0) {
        return res.status(409).json({
          error: { code: "DUPLICATE_APPLICATION", message: "You already have an active application for this unit." },
        });
      }
    }

    const result = await withTransaction(async (tx) => {
      const form = req.body.form || {};
      const { rows } = await tx.query(
        `INSERT INTO property_applications (
           property_id, listing_id, unit_id, tenant_id, landlord_id, status, form, notes,
           guarantor_name, guarantor_email, guarantor_phone, updated_at
         )
         VALUES ($1, $1, $2, $3, $4, 'draft', $5::jsonb, $6, $7, $8, $9, NOW())
         RETURNING *`,
        [
          prop.id,
          unitId,
          req.user.id,
          prop.landlord_id,
          JSON.stringify(form),
          req.body.notes || form.message || null,
          req.body.guarantorName || form.guarantorName || null,
          req.body.guarantorEmail || form.guarantorEmail || null,
          req.body.guarantorPhone || form.guarantorPhone || null,
        ]
      );
      await recordApplicationEvent(tx, rows[0].id, req.user.id, "draft_created", { unitId });
      return rows[0];
    });

    res.status(201).json({ application: result });
  })
);

// PATCH /api/applications/:id — autosave a draft
router.patch(
  "/applications/:id",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT * FROM property_applications WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Application not found." } });
    const app = rows[0];
    if (String(app.status).toLowerCase() !== "draft") {
      return res.status(409).json({ error: { code: "INVALID_STATE", message: "Only draft applications can be edited." } });
    }
    const mergedForm = { ...(app.form || {}), ...(req.body.form || {}) };
    const { rows: updated } = await pool.query(
      `UPDATE property_applications
       SET form = $1::jsonb,
           notes = COALESCE($2, notes),
           guarantor_name = COALESCE($3, guarantor_name),
           guarantor_email = COALESCE($4, guarantor_email),
           guarantor_phone = COALESCE($5, guarantor_phone),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        JSON.stringify(mergedForm),
        req.body.notes ?? null,
        req.body.guarantorName ?? mergedForm.guarantorName ?? null,
        req.body.guarantorEmail ?? mergedForm.guarantorEmail ?? null,
        req.body.guarantorPhone ?? mergedForm.guarantorPhone ?? null,
        app.id,
      ]
    );
    res.json({ application: updated[0] });
  })
);

// POST /api/applications/:id/submit — draft -> submitted + opens chat thread
router.post(
  "/applications/:id/submit",
  requireAuth,
  requireRole("tenant"),
  requireVerified,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT pa.*, p.landlord_id AS prop_landlord_id, p.title AS property_title
         FROM property_applications pa
         JOIN properties p ON p.id = pa.property_id
         WHERE pa.id = $1 AND pa.tenant_id = $2 AND pa.deleted_at IS NULL FOR UPDATE`,
        [req.params.id, req.user.id]
      );
      if (rows.length === 0) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const app = rows[0];
      assertApplicationTransition(app.status, "submitted");

      if (app.unit_id) {
        const { rows: dup } = await tx.query(
          `SELECT id FROM property_applications
           WHERE tenant_id = $1 AND unit_id = $2 AND id <> $3 AND deleted_at IS NULL
             AND LOWER(COALESCE(status,'')) IN (
               'submitted','under_review','info_requested','shortlisted','offer_sent',
               'offer_accepted','lease_in_progress','awaiting_move_in_payment','ready_for_move_in','pending','approved'
             )
           LIMIT 1`,
          [req.user.id, app.unit_id, app.id]
        );
        if (dup.length > 0) {
          const err = new Error("You already have an active application for this unit.");
          err.statusCode = 409;
          err.code = "DUPLICATE_APPLICATION";
          throw err;
        }
      }

      const landlordId = app.landlord_id || app.prop_landlord_id;
      const { rows: updated } = await tx.query(
        `UPDATE property_applications
         SET status = 'submitted', landlord_id = $1, submitted_at = NOW(), updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [landlordId, app.id]
      );

      if (Array.isArray(req.body?.fileIds)) {
        for (const fid of req.body.fileIds) {
          await tx.query(
            `INSERT INTO application_documents (application_id, file_id, kind) VALUES ($1, $2, 'supporting') ON CONFLICT DO NOTHING`,
            [app.id, fid]
          );
          await tx.query(`UPDATE files SET attached_at = COALESCE(attached_at, NOW()) WHERE id = $1`, [fid]);
        }
      }

      // Open application chat thread (initial system/application message)
      await tx.query(
        `INSERT INTO chat_messages (sender_id, receiver_id, property_id, message)
         VALUES ($1, $2, $3, $4)`,
        [req.user.id, landlordId, app.property_id, `Application submitted for ${app.property_title}.`]
      );

      await recordApplicationEvent(tx, app.id, req.user.id, "submitted", { propertyId: app.property_id, unitId: app.unit_id });

      const mgrs = await getPermittedManagerIds(tx, landlordId, app.property_id, "review_applications");
      await notify(
        "application_submitted",
        {
          recipients: [landlordId, ...mgrs],
          actorId: req.user.id,
          landlordId,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Applicant", property: app.property_title },
        },
        tx
      );

      return updated[0];
    });

    res.json({ application: result });
  })
);

// GET /api/applications — scoped list with status counts & filters
router.get(
  "/applications",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    const params = [];
    const where = ["pa.deleted_at IS NULL"];

    if (req.user.role === "tenant") {
      params.push(req.user.id);
      where.push(`pa.tenant_id = $${params.length}`);
    } else if (req.user.role === "landlord" || req.user.role === "manager") {
      if (req.user.role === "manager" && !req.scope?.permissions?.review_applications) {
        return res.status(403).json({ error: { code: "PERMISSION_REQUIRED", message: "Permission review_applications required." } });
      }
      params.push(req.scope.landlordId);
      where.push(`p.landlord_id = $${params.length}`);
      where.push(`LOWER(COALESCE(pa.status,'')) <> 'draft'`);
      if (req.scope.allowedPropertyIds) {
        params.push(req.scope.allowedPropertyIds);
        where.push(`pa.property_id = ANY($${params.length}::uuid[])`);
      }
    }

    if (req.query.propertyId) {
      params.push(req.query.propertyId);
      where.push(`pa.property_id = $${params.length}`);
    }
    if (req.query.unitId) {
      params.push(req.query.unitId);
      where.push(`pa.unit_id = $${params.length}`);
    }

    const baseWhereSql = where.join(" AND ");
    const { rows: countRows } = await pool.query(
      `SELECT LOWER(COALESCE(pa.status, 'submitted')) AS status, COUNT(*)::int AS count
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       WHERE ${baseWhereSql}
       GROUP BY LOWER(COALESCE(pa.status, 'submitted'))`,
      params
    );
    const statusCounts = {};
    for (const r of countRows) statusCounts[r.status] = r.count;

    const listParams = [...params];
    const listWhere = [...where];
    if (req.query.status) {
      listParams.push(String(req.query.status).toLowerCase());
      listWhere.push(`LOWER(COALESCE(pa.status,'')) = $${listParams.length}`);
    }
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const offset = Math.max(0, Number(req.query.offset || 0));
    listParams.push(limit, offset);

    const { rows } = await pool.query(
      `SELECT pa.*, p.title AS property_title, p.landlord_id AS property_landlord_id,
              u.first_name AS tenant_first_name, u.last_name AS tenant_last_name, u.email AS tenant_email,
              pu.unit_name, pu.annual_rent_kobo
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       JOIN users u ON u.id = pa.tenant_id
       LEFT JOIN property_units pu ON pu.id = pa.unit_id
       WHERE ${listWhere.join(" AND ")}
       ORDER BY pa.created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    res.json({ applications: rows, items: rows, statusCounts });
  })
);

// GET /api/applications/compare?ids=a,b,c — max 3 applicants
router.get(
  "/applications/compare",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  asyncHandler(async (req, res) => {
    const ids = String(req.query.ids || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0 || ids.length > 3) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Provide between 1 and 3 application IDs." } });
    }
    const params = [ids, req.scope.landlordId];
    let scopeSql = "";
    if (req.scope.allowedPropertyIds) {
      params.push(req.scope.allowedPropertyIds);
      scopeSql = ` AND pa.property_id = ANY($3::uuid[])`;
    }
    const { rows } = await pool.query(
      `SELECT pa.*, p.title AS property_title, u.first_name, u.last_name, u.id_verification_status,
              tp.monthly_income, tp.employment_status, tp.employer_name, tp.occupation
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       JOIN users u ON u.id = pa.tenant_id
       LEFT JOIN tenant_profiles tp ON tp.user_id = pa.tenant_id
       WHERE pa.id = ANY($1::uuid[]) AND p.landlord_id = $2 AND pa.deleted_at IS NULL ${scopeSql}`,
      params
    );
    res.json({ applications: rows, items: rows });
  })
);

async function loadScopedApplication(db, req, appId, { forUpdate = false } = {}) {
  const { rows } = await db.query(
    `SELECT pa.*, p.landlord_id AS property_landlord_id, p.title AS property_title,
            p.rent_amount_kobo, p.rent_amount
     FROM property_applications pa
     JOIN properties p ON p.id = pa.property_id
     WHERE pa.id = $1 AND pa.deleted_at IS NULL ${forUpdate ? "FOR UPDATE OF pa" : ""}`,
    [appId]
  );
  if (rows.length === 0) return { errorStatus: 404, app: null };
  const app = rows[0];
  const landlordId = app.property_landlord_id || app.landlord_id;
  if (req.user.role === "admin") return { app: { ...app, landlord_id: landlordId } };
  if (req.user.role === "tenant") {
    if (String(app.tenant_id) !== String(req.user.id)) return { errorStatus: 404, app: null };
    return { app: { ...app, landlord_id: landlordId } };
  }
  if (String(landlordId) !== String(req.scope?.landlordId) || !hasScopeAccessToProperty(req, app.property_id)) {
    return { errorStatus: 404, app: null };
  }
  return { app: { ...app, landlord_id: landlordId } };
}

// Register GET /applications/:id cleanly using UUID regex so /me, /landlord, /drafts pass straight to applications.js!
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get(
  "/applications/:id",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res, next) => {
    if (!UUID_RE.test(req.params.id)) return next();

    const payload = await withTransaction(async (tx) => {
      const { app, errorStatus } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = errorStatus || 404;
        err.code = "NOT_FOUND";
        throw err;
      }

      let current = app;
      const isReviewer = req.user.role === "landlord" || req.user.role === "manager";
      if (
        isReviewer &&
        !current.under_review_at &&
        ["submitted", "pending"].includes(String(current.status).toLowerCase())
      ) {
        const { rows: upd } = await tx.query(
          `UPDATE property_applications
           SET status = 'under_review', under_review_at = NOW(), updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [current.id]
        );
        current = { ...current, ...upd[0] };
        await recordApplicationEvent(tx, current.id, req.user.id, "under_review", { openedBy: req.user.id });
        await notify(
          "application_under_review",
          {
            recipients: [current.tenant_id],
            actorId: req.user.id,
            landlordId: current.landlord_id,
            entityType: "application",
            entityId: current.id,
            vars: { property: current.property_title },
          },
          tx
        );
      }

      const { rows: docs } = await tx.query(
        `SELECT ad.*, f.original_name, f.mime, f.size_bytes
         FROM application_documents ad JOIN files f ON f.id = ad.file_id
         WHERE ad.application_id = $1`,
        [current.id]
      );
      const { rows: infoRequests } = await tx.query(
        `SELECT * FROM info_requests WHERE application_id = $1 ORDER BY created_at DESC`,
        [current.id]
      );
      const { rows: guarantors } = await tx.query(
        `SELECT id, name, email, phone, status, expires_at, confirmed_at, signature_name, created_at
         FROM guarantor_requests WHERE application_id = $1 ORDER BY created_at DESC`,
        [current.id]
      );

      let internalNotes = undefined;
      let recommendations = undefined;
      if (req.user.role !== "tenant") {
        const { rows: nRows } = await tx.query(
          `SELECT n.*, u.first_name, u.last_name FROM application_notes n JOIN users u ON u.id = n.author_id
           WHERE n.application_id = $1 ORDER BY n.created_at DESC`,
          [current.id]
        );
        internalNotes = nRows;
        const { rows: rRows } = await tx.query(
          `SELECT * FROM recommendations WHERE application_id = $1 ORDER BY created_at DESC`,
          [current.id]
        );
        recommendations = rRows;
      }

      // Never leak guarantor_token_hash or internal notes to tenant
      const safeApp = { ...current };
      delete safeApp.guarantor_token_hash;
      if (req.user.role === "tenant") {
        delete safeApp.manager_recommendation;
        delete safeApp.manager_recommendation_note;
      }

      return {
        application: safeApp,
        documents: docs,
        infoRequests,
        guarantorRequests: guarantors,
        ...(req.user.role !== "tenant" ? { notes: internalNotes, recommendations } : {}),
      };
    });

    res.json(payload);
  })
);

// GET /api/applications/:id/timeline
router.get(
  "/applications/:id/timeline",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { app } = await loadScopedApplication(pool, req, req.params.id);
    if (!app) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Application not found." } });
    const { rows } = await pool.query(
      `SELECT id, application_id, actor_id, type, data, created_at
       FROM application_events
       WHERE application_id = $1
       ORDER BY created_at ASC`,
      [app.id]
    );
    // Hide internal-only events (shortlisted, internal_note) from tenant
    const visible =
      req.user.role === "tenant"
        ? rows.filter((e) => !["shortlisted", "note_added", "recommendation_made"].includes(e.type))
        : rows;
    res.json({ events: visible, items: visible });
  })
);

// POST /api/applications/:id/withdraw (Tenant)
router.post(
  "/applications/:id/withdraw",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "withdrawn");
      const { rows } = await tx.query(
        `UPDATE property_applications SET status = 'withdrawn', closed_reason = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body?.reason || "Withdrawn by tenant", app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "withdrawn", { reason: req.body?.reason || null });
      await resolveNotificationsForEntity(tx, "application", app.id);
      await notify(
        "application_withdrawn",
        {
          recipients: [app.landlord_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Applicant", property: app.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/info-request (L, M)
router.post(
  "/applications/:id/info-request",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({
    params: idParamSchema,
    body: z.object({
      checklist: z.array(z.string().min(1)).optional().default([]),
      message: z.string().min(2).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "info_requested");
      const { rows: irRows } = await tx.query(
        `INSERT INTO info_requests (application_id, requested_by, checklist, message, status)
         VALUES ($1, $2, $3::jsonb, $4, 'open') RETURNING *`,
        [app.id, req.user.id, JSON.stringify(req.body.checklist || []), req.body.message || null]
      );
      const { rows: updated } = await tx.query(
        `UPDATE property_applications SET status = 'info_requested', info_request_message = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.message || (req.body.checklist || []).join(", "), app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "info_requested", { checklist: req.body.checklist });
      await notify(
        "info_requested",
        {
          recipients: [app.tenant_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { property: app.property_title },
        },
        tx
      );
      return { application: updated[0], infoRequest: irRows[0] };
    });
    res.status(201).json(result);
  })
);

// POST /api/applications/:id/info-response (T)
router.post(
  "/applications/:id/info-response",
  requireAuth,
  requireRole("tenant"),
  validate({
    params: idParamSchema,
    body: z.object({
      response: z.string().min(1),
      fileIds: z.array(z.string().uuid()).optional().default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "under_review");
      await tx.query(
        `UPDATE info_requests
         SET response = $1, response_file_ids = $2::jsonb, status = 'answered', answered_at = NOW()
         WHERE application_id = $3 AND status = 'open'`,
        [req.body.response, JSON.stringify(req.body.fileIds || []), app.id]
      );
      for (const fid of req.body.fileIds || []) {
        await tx.query(
          `INSERT INTO application_documents (application_id, file_id, kind) VALUES ($1, $2, 'info_response') ON CONFLICT DO NOTHING`,
          [app.id, fid]
        );
        await tx.query(`UPDATE files SET attached_at = COALESCE(attached_at, NOW()) WHERE id = $1`, [fid]);
      }
      const { rows: updated } = await tx.query(
        `UPDATE property_applications SET status = 'under_review', info_response = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.response, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "info_provided", { fileCount: (req.body.fileIds || []).length });
      await resolveNotificationsForEntity(tx, "application", app.id, { userId: req.user.id });
      const mgrs = await getPermittedManagerIds(tx, app.landlord_id, app.property_id, "review_applications");
      await notify(
        "info_provided",
        {
          recipients: [app.landlord_id, ...mgrs],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Applicant", property: app.property_title },
        },
        tx
      );
      return updated[0];
    });
    res.json({ application: result });
  })
);

// POST /api/applications/:id/shortlist (L, M) — Tenant is NOT told (§7.1)
router.post(
  "/applications/:id/shortlist",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "shortlisted");
      const { rows } = await tx.query(
        `UPDATE property_applications SET status = 'shortlisted', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "shortlisted", {});
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/notes (L, M) — internal notes hidden from tenant
router.post(
  "/applications/:id/notes",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({ params: idParamSchema, body: z.object({ body: z.string().min(1).max(2000) }) }),
  asyncHandler(async (req, res) => {
    const note = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id);
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `INSERT INTO application_notes (application_id, author_id, body) VALUES ($1, $2, $3) RETURNING *`,
        [app.id, req.user.id, req.body.body]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "note_added", { noteId: rows[0].id });
      return rows[0];
    });
    res.status(201).json({ note });
  })
);

// POST /api/applications/:id/recommend (M without decide_applications)
router.post(
  "/applications/:id/recommend",
  requireAuth,
  requireRole("manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({
    params: idParamSchema,
    body: z.object({
      recommendation: z.enum(["approve", "reject", "shortlist"]).default("approve"),
      note: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const rec = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id);
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `INSERT INTO recommendations (application_id, manager_id, recommendation, note, status)
         VALUES ($1, $2, $3, $4, 'pending') RETURNING *`,
        [app.id, req.user.id, req.body.recommendation, req.body.note || null]
      );
      await tx.query(
        `UPDATE property_applications
         SET manager_recommendation = $1, manager_recommendation_note = $2, manager_recommended_by = $3, updated_at = NOW()
         WHERE id = $4`,
        [req.body.recommendation, req.body.note || null, req.user.id, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "recommendation_made", {
        recommendation: req.body.recommendation,
      });
      await notify(
        "recommendation_made",
        {
          recipients: [app.landlord_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Manager", property: app.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.status(201).json({ recommendation: rec });
  })
);

// POST /api/applications/:id/approve — 72h offer + draft lease + 48h & 12h reminders
router.post(
  "/applications/:id/approve",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "offer_sent");

      const payoutCheck = await checkLandlordPayoutAccount(tx, app.landlord_id);
      if (!payoutCheck.configured && process.env.NODE_ENV === "production") {
        const err = new Error("Add and verify a payout account before approving an application.");
        err.statusCode = 400;
        err.code = "PAYOUT_ACCOUNT_REQUIRED";
        throw err;
      }

      const now = getNow();
      const expiresAt = new Date(now.getTime() + 72 * 3600000);

      const { rows: updated } = await tx.query(
        `UPDATE property_applications
         SET status = 'offer_sent',
             approved_at = $1,
             offer_sent_at = $1,
             offer_expires_at = $2,
             decided_by = $3,
             updated_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [now, expiresAt, req.user.id, app.id]
      );

      // Resolve any pending manager recommendations
      const { rows: resolvedRecs } = await tx.query(
        `UPDATE recommendations SET status = 'approved', decided_by = $1, decided_at = NOW()
         WHERE application_id = $2 AND status = 'pending' RETURNING manager_id`,
        [req.user.id, app.id]
      );

      // Create draft lease + v1 + draft PDF
      const { rows: existingLease } = await tx.query(
        `SELECT * FROM leases WHERE application_id = $1 AND deleted_at IS NULL LIMIT 1`,
        [app.id]
      );
      let lease = existingLease[0];
      if (!lease) {
        const created = await createDraftLeaseWithVersion(tx, {
          application: updated[0],
          propertyId: app.property_id,
          unitId: app.unit_id,
          landlordId: app.landlord_id,
          tenantId: app.tenant_id,
          startDate: req.body?.startDate || null,
          endDate: req.body?.endDate || null,
          createdBy: req.user.id,
        });
        lease = created.lease;
      }

      // Schedule offer reminders when 48h remain (now + 24h) and when 12h remain (now + 60h)
      await enqueueScheduledJob(tx, {
        type: "offer_reminder_48h",
        entityType: "application",
        entityId: app.id,
        dueAt: new Date(expiresAt.getTime() - 48 * 3600000),
        payload: {
          notification: {
            userId: app.tenant_id,
            eventKey: "offer_reminder",
            type: "offer_reminder",
            kind: "action",
            category: "applications",
            title: "48 hours left to accept offer",
            body: `Your rental offer for ${app.property_title} expires in 48 hours.`,
            entityType: "application",
            entityId: app.id,
          },
        },
      });
      await enqueueScheduledJob(tx, {
        type: "offer_reminder_12h",
        entityType: "application",
        entityId: app.id,
        dueAt: new Date(expiresAt.getTime() - 12 * 3600000),
        payload: {
          notification: {
            userId: app.tenant_id,
            eventKey: "offer_reminder",
            type: "offer_reminder",
            kind: "action",
            category: "applications",
            title: "12 hours left to accept offer",
            body: `Your rental offer for ${app.property_title} expires in 12 hours.`,
            entityType: "application",
            entityId: app.id,
          },
        },
      });

      await recordApplicationEvent(tx, app.id, req.user.id, "offer_sent", {
        offerExpiresAt: expiresAt.toISOString(),
        leaseId: lease.id,
      });
      await resolveNotificationsForEntity(tx, "application", app.id);

      await notify(
        "offer_sent",
        {
          recipients: [app.tenant_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { property: app.property_title },
        },
        tx
      );
      if (resolvedRecs.length > 0) {
        await notify(
          "recommendation_decided",
          {
            recipients: resolvedRecs.map((r) => r.manager_id),
            actorId: req.user.id,
            landlordId: app.landlord_id,
            entityType: "application",
            entityId: app.id,
            vars: { property: app.property_title, decision: "approved" },
          },
          tx
        );
      }

      return { application: updated[0], lease };
    });

    res.json(result);
  })
);

// POST /api/applications/:id/reject
router.post(
  "/applications/:id/reject",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().max(1000).optional() }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "rejected");
      const reason = req.body.reason?.trim() || null;
      const { rows } = await tx.query(
        `UPDATE property_applications
         SET status = 'rejected', decided_by = $1, decision_reason = $2, rejection_reason = $2, updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [req.user.id, reason, app.id]
      );
      await tx.query(
        `UPDATE recommendations SET status = 'declined', decided_by = $1, decided_at = NOW()
         WHERE application_id = $2 AND status = 'pending'`,
        [req.user.id, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "rejected", { hasReason: Boolean(reason) });
      await resolveNotificationsForEntity(tx, "application", app.id);
      await notify(
        "application_rejected",
        {
          recipients: [app.tenant_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { property: app.property_title, reason: reason || "No reason provided" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/offer/extend — allowed ONCE (+24h)
router.post(
  "/applications/:id/offer/extend",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (normalizeAppStatus(app.status) !== "offer_sent") {
        const err = new Error("Only an active offer can be extended.");
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      if (app.offer_extended) {
        const err = new Error("Offer has already been extended once.");
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const base = app.offer_expires_at ? new Date(app.offer_expires_at) : getNow();
      const nextExp = new Date(base.getTime() + 24 * 3600000);
      const { rows } = await tx.query(
        `UPDATE property_applications
         SET offer_expires_at = $1, offer_extended = TRUE, updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [nextExp, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "offer_extended", { offerExpiresAt: nextExp.toISOString() });
      await notify(
        "offer_extended",
        {
          recipients: [app.tenant_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { property: app.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/offer/withdraw (L)
router.post(
  "/applications/:id/offer/withdraw",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "offer_withdrawn");
      const { rows } = await tx.query(
        `UPDATE property_applications
         SET status = 'offer_withdrawn', closed_reason = $1, updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [req.body?.reason || "Offer withdrawn by landlord", app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "offer_withdrawn", { reason: req.body?.reason || null });
      await resolveNotificationsForEntity(tx, "application", app.id);
      await notify(
        "offer_withdrawn",
        {
          recipients: [app.tenant_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { property: app.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/offer/accept (T) -> auto-sends lease & creates pending tenancy
router.post(
  "/applications/:id/offer/accept",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "offer_accepted");
      if (app.offer_expires_at && new Date(app.offer_expires_at) < getNow()) {
        const err = new Error("This offer has expired.");
        err.statusCode = 409;
        err.code = "OFFER_EXPIRED";
        throw err;
      }

      // Ensure lease exists and transition to sent
      let { rows: leaseRows } = await tx.query(
        `SELECT * FROM leases WHERE application_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [app.id]
      );
      let lease = leaseRows[0];
      if (!lease) {
        const created = await createDraftLeaseWithVersion(tx, {
          application: app,
          propertyId: app.property_id,
          unitId: app.unit_id,
          landlordId: app.landlord_id,
          tenantId: app.tenant_id,
          createdBy: app.landlord_id,
        });
        lease = created.lease;
      }

      // Create pending tenancy if none exists
      let { rows: tRows } = await tx.query(`SELECT * FROM tenancies WHERE application_id = $1 LIMIT 1`, [app.id]);
      let tenancy = tRows[0];
      if (!tenancy) {
        const { rows: createdTen } = await tx.query(
          `INSERT INTO tenancies (
             id, property_id, unit_id, listing_id, application_id, landlord_id, tenant_id,
             source, status, claim_status, start_date, end_date, payment_plan,
             annual_rent_kobo, service_charge_kobo, caution_deposit_kobo, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $1, $3, $4, $5,
             'marketplace', 'pending', 'claimed', $6, $7, $8,
             $9, $10, $11, NOW()
           )
           RETURNING *`,
          [
            app.property_id,
            lease.unit_id || app.unit_id || null,
            app.id,
            app.landlord_id,
            app.tenant_id,
            lease.start_date || new Date().toISOString().slice(0, 10),
            lease.end_date || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
            lease.payment_plan || "annual",
            Number(lease.annual_rent_kobo || lease.rent_kobo || 0),
            Number(lease.service_charge_kobo || 0),
            Number(lease.caution_deposit_kobo || 0),
          ]
        );
        tenancy = createdTen[0];
      }

      const { rows: sentLease } = await tx.query(
        `UPDATE leases
         SET tenancy_id = COALESCE(tenancy_id, $1),
             status = CASE WHEN LOWER(status) = 'draft' THEN 'sent' ELSE status END,
             updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [tenancy.id, lease.id]
      );
      lease = sentLease[0];

      const { rows: updatedApp } = await tx.query(
        `UPDATE property_applications SET status = 'lease_in_progress', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [app.id]
      );

      await recordApplicationEvent(tx, app.id, req.user.id, "offer_accepted", { tenancyId: tenancy.id, leaseId: lease.id });
      await recordApplicationEvent(tx, app.id, null, "lease_in_progress", { leaseId: lease.id });
      await resolveNotificationsForEntity(tx, "application", app.id);

      await notify(
        "offer_accepted",
        {
          recipients: [app.landlord_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Tenant", property: app.property_title },
        },
        tx
      );
      await notify(
        "lease_sent",
        {
          recipients: [app.tenant_id],
          actorId: app.landlord_id,
          landlordId: app.landlord_id,
          entityType: "lease",
          entityId: lease.id,
          vars: { property: app.property_title },
        },
        tx
      );

      return { application: updatedApp[0], tenancy, lease };
    });

    res.json(result);
  })
);

// POST /api/applications/:id/offer/decline (T)
router.post(
  "/applications/:id/offer/decline",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(2).max(1000) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id, { forUpdate: true });
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      assertApplicationTransition(app.status, "offer_declined");
      const { rows } = await tx.query(
        `UPDATE property_applications SET status = 'offer_declined', decision_reason = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "offer_declined", { reason: req.body.reason });
      await resolveNotificationsForEntity(tx, "application", app.id);
      await notify(
        "offer_declined",
        {
          recipients: [app.landlord_id],
          actorId: req.user.id,
          landlordId: app.landlord_id,
          entityType: "application",
          entityId: app.id,
          vars: { actor: req.user.name || "Applicant", property: app.property_title },
        },
        tx
      );
      return rows[0];
    });
    res.json({ application: updated });
  })
);

// POST /api/applications/:id/guarantor/request (L, M)
router.post(
  "/applications/:id/guarantor/request",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({
    params: idParamSchema,
    body: z.object({
      name: z.string().min(2).optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { app } = await loadScopedApplication(tx, req, req.params.id);
      if (!app) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const gName = req.body.name || app.guarantor_name || app.form?.guarantorName;
      const gEmail = req.body.email || app.guarantor_email || app.form?.guarantorEmail;
      const gPhone = req.body.phone || app.guarantor_phone || app.form?.guarantorPhone || null;
      if (!gName || !gEmail) {
        const err = new Error("Guarantor name and email are required.");
        err.statusCode = 400;
        err.code = "VALIDATION_ERROR";
        throw err;
      }

      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const now = getNow();
      const expiresAt = new Date(now.getTime() + 5 * 86400000); // 5 days

      const { rows } = await tx.query(
        `INSERT INTO guarantor_requests (application_id, name, email, phone, token_hash, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'sent', $6)
         RETURNING id, application_id, name, email, phone, status, expires_at, created_at`,
        [app.id, gName, gEmail, gPhone, tokenHash, expiresAt]
      );
      await tx.query(
        `UPDATE property_applications SET guarantor_confirmation_status = 'sent', guarantor_token_hash = $1, updated_at = NOW() WHERE id = $2`,
        [tokenHash, app.id]
      );
      await recordApplicationEvent(tx, app.id, req.user.id, "guarantor_requested", { guarantorRequestId: rows[0].id });

      await enqueueScheduledJob(tx, {
        type: "guarantor_reminder_48h",
        entityType: "guarantor_request",
        entityId: rows[0].id,
        dueAt: new Date(now.getTime() + 48 * 3600000),
        payload: {
          notification: {
            email: gEmail,
            phone: gPhone,
            channels: ["email"],
            eventKey: "guarantor_reminder",
            type: "guarantor_reminder",
            title: "Reminder: Guarantor confirmation",
            body: `Please confirm your guarantor consent for ${app.property_title} before it expires.`,
          },
        },
      });

      await dispatchNotification(
        {
          email: gEmail,
          phone: gPhone,
          channels: ["email"],
          eventKey: "guarantor_invited",
          type: "guarantor_invited",
          title: "Guarantor confirmation requested",
          body: `Confirm guarantor consent for ${app.property_title}: /guarantor/${rawToken}`,
          metadata: { token: rawToken, guarantorRequestId: rows[0].id },
        },
        tx
      );

      return {
        guarantorRequest: rows[0],
        ...(process.env.NODE_ENV !== "production" ? { devToken: rawToken } : {}),
      };
    });

    res.status(201).json(result);
  })
);

// GET /api/guarantor/:token (Public)
router.get(
  "/guarantor/:token",
  publicVerifyLimiter,
  asyncHandler(async (req, res) => {
    const tokenHash = crypto.createHash("sha256").update(String(req.params.token)).digest("hex");
    const { rows } = await pool.query(
      `SELECT gr.id, gr.name, gr.status, gr.expires_at, gr.confirmed_at, p.title AS property_title
       FROM guarantor_requests gr
       JOIN property_applications pa ON pa.id = gr.application_id
       JOIN properties p ON p.id = pa.property_id
       WHERE gr.token_hash = $1`,
      [tokenHash]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invalid guarantor link." } });
    const g = rows[0];
    if (g.status === "expired" || new Date(g.expires_at) < getNow()) {
      return res.status(410).json({ error: { code: "EXPIRED", message: "This guarantor link has expired." } });
    }
    res.json({ guarantorRequest: g });
  })
);

// POST /api/guarantor/:token/confirm (Public)
router.post(
  "/guarantor/:token/confirm",
  publicVerifyLimiter,
  validate({
    body: z.object({
      identityRef: z.string().min(2).max(120),
      consent: z.literal(true),
      signatureName: z.string().min(2).max(200),
    }),
  }),
  asyncHandler(async (req, res) => {
    const tokenHash = crypto.createHash("sha256").update(String(req.params.token)).digest("hex");
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT gr.*, pa.tenant_id, p.landlord_id, p.title AS property_title
         FROM guarantor_requests gr
         JOIN property_applications pa ON pa.id = gr.application_id
         JOIN properties p ON p.id = pa.property_id
         WHERE gr.token_hash = $1 FOR UPDATE OF gr`,
        [tokenHash]
      );
      if (rows.length === 0) {
        const err = new Error("Invalid guarantor link.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const gr = rows[0];
      if (gr.status === "confirmed") {
        return gr;
      }
      if (gr.status === "expired" || new Date(gr.expires_at) < getNow()) {
        const err = new Error("Guarantor link has expired.");
        err.statusCode = 410;
        err.code = "EXPIRED";
        throw err;
      }
      const { rows: upd } = await tx.query(
        `UPDATE guarantor_requests
         SET status = 'confirmed',
             confirmed_at = NOW(),
             consent_at = NOW(),
             identity_ref = $1,
             signature_name = $2
         WHERE id = $3
         RETURNING id, application_id, name, status, confirmed_at, signature_name`,
        [req.body.identityRef, req.body.signatureName, gr.id]
      );
      await tx.query(
        `UPDATE property_applications SET guarantor_confirmation_status = 'confirmed', guarantor_confirmed_at = NOW() WHERE id = $1`,
        [gr.application_id]
      );
      await recordApplicationEvent(tx, gr.application_id, null, "guarantor_confirmed", { guarantorRequestId: gr.id });
      await notify(
        "guarantor_confirmed",
        {
          recipients: [gr.tenant_id, gr.landlord_id],
          landlordId: gr.landlord_id,
          entityType: "application",
          entityId: gr.application_id,
          vars: { guarantor: gr.name, property: gr.property_title },
        },
        tx
      );
      return upd[0];
    });
    res.json({ ok: true, guarantorRequest: result });
  })
);

// =========================================================================
// §6.6 TENANCIES, CHECKLISTS, INSPECTIONS, DEPOSIT SETTLEMENTS & INVITES
// =========================================================================

// POST /api/tenants/invite — single-use invite link (never creates a password)
router.post(
  "/tenants/invite",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  validate({
    body: z.object({
      propertyId: z.string().uuid(),
      unitId: z.string().uuid().optional().nullable(),
      email: z.string().email(),
      name: z.string().min(2).max(200),
      phone: z.string().min(6).max(40),
      leaseStartDate: z.string().min(8).max(20).optional(),
      leaseTermMonths: z.coerce.number().int().min(1).max(120).optional().default(12),
      note: z.string().max(1000).optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { rows: pRows } = await pool.query(
      `SELECT id, title, landlord_id FROM properties WHERE id = $1 AND landlord_id = $2 AND deleted_at IS NULL`,
      [req.body.propertyId, req.scope.landlordId]
    );
    if (pRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Property not found." } });
    if (!hasScopeAccessToProperty(req, pRows[0].id)) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Property outside manager scope." } });
    }

    let unitName = null;
    if (req.body.unitId) {
      const { rows: uRows } = await pool.query(
        `SELECT id, unit_name FROM property_units WHERE id = $1 AND property_id = $2`,
        [req.body.unitId, pRows[0].id]
      );
      if (uRows.length === 0) {
        return res.status(404).json({ error: { code: "NOT_FOUND", message: "Unit not found on this property." } });
      }
      unitName = uRows[0].unit_name;

      const { rows: activeTen } = await pool.query(
        `SELECT id FROM tenancies
         WHERE unit_id = $1 AND LOWER(COALESCE(status,'')) IN ('active','ready','pending_move_in')
         LIMIT 1`,
        [req.body.unitId]
      );
      if (activeTen.length > 0) {
        return res.status(409).json({ error: { code: "UNIT_NOT_VACANT", message: "This unit already has an active tenancy." } });
      }
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(getNow().getTime() + 7 * 86400000);
    const meta = {
      landlordId: req.scope.landlordId,
      propertyTitle: pRows[0].title,
      unitName,
      leaseStartDate: req.body.leaseStartDate || new Date().toISOString().slice(0, 10),
      leaseTermMonths: Number(req.body.leaseTermMonths || 12),
      note: req.body.note ? req.body.note.trim() : null,
    };

    const { rows } = await pool.query(
      `INSERT INTO invite_tokens (
         token_hash, role, email, phone, invited_name, inviter_id, property_id, unit_id, metadata, expires_at
       )
       VALUES ($1, 'tenant', $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING id, role, email, phone, invited_name, property_id, unit_id, metadata, expires_at, created_at`,
      [
        tokenHash,
        req.body.email.toLowerCase(),
        req.body.phone.trim(),
        req.body.name.trim(),
        req.user.id,
        pRows[0].id,
        req.body.unitId || null,
        JSON.stringify(meta),
        expiresAt,
      ]
    );

    await dispatchNotification({
      email: req.body.email,
      phone: req.body.phone || null,
      channels: ["email"],
      eventKey: "tenant_invited",
      type: "tenant_invited",
      title: `You're invited to ${pRows[0].title} on Lodale`,
      body: `Accept your tenancy invitation via /invite/${rawToken}. This single-use link expires in 7 days.`,
      metadata: { token: rawToken, inviteId: rows[0].id },
    });

    res.status(201).json({
      invite: { ...rows[0], property_title: pRows[0].title, unit_name: unitName, status: "invited" },
      ...(process.env.NODE_ENV !== "production" ? { devToken: rawToken } : {}),
    });
  })
);

router.get(
  "/tenants/invitations",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT it.id, it.email, it.phone, it.invited_name, it.property_id, it.unit_id,
              it.metadata, it.expires_at, it.accepted_at, it.declined_at, it.created_at,
              p.title AS property_title, pu.unit_name
       FROM invite_tokens it
       LEFT JOIN properties p ON p.id = it.property_id
       LEFT JOIN property_units pu ON pu.id = it.unit_id
       WHERE it.role = 'tenant'
         AND (it.metadata->>'landlordId' = $1 OR p.landlord_id::text = $1 OR it.inviter_id::text = $1)
       ORDER BY it.created_at DESC`,
      [String(req.scope.landlordId)]
    );
    const now = getNow();
    const invitations = rows
      .filter((r) => !r.property_id || hasScopeAccessToProperty(req, r.property_id))
      .map((r) => {
        let status = "invited";
        if (r.accepted_at) status = "accepted";
        else if (r.metadata?.cancelledAt) status = "cancelled";
        else if (r.declined_at) status = "declined";
        else if (new Date(r.expires_at) < now) status = "expired";
        return { ...r, status };
      });
    res.json({ invitations });
  })
);

router.post(
  "/tenants/invitations/:id/resend",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT it.*, p.title AS property_title
       FROM invite_tokens it
       LEFT JOIN properties p ON p.id = it.property_id
       WHERE it.id = $1 AND it.role = 'tenant'
         AND (it.metadata->>'landlordId' = $2 OR p.landlord_id::text = $2 OR it.inviter_id::text = $2)`,
      [req.params.id, String(req.scope.landlordId)]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invitation not found." } });
    const inv = rows[0];
    if (inv.accepted_at) return res.status(409).json({ error: { code: "ALREADY_ACCEPTED", message: "Invitation was already accepted." } });

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(getNow().getTime() + 7 * 86400000);
    const { rows: updated } = await pool.query(
      `UPDATE invite_tokens
       SET token_hash = $1, expires_at = $2, declined_at = NULL,
           metadata = COALESCE(metadata, '{}'::jsonb) - 'cancelledAt'
       WHERE id = $3
       RETURNING *`,
      [tokenHash, expiresAt, inv.id]
    );

    await dispatchNotification({
      email: inv.email,
      phone: inv.phone || null,
      channels: ["email"],
      eventKey: "tenant_invited",
      type: "tenant_invited",
      title: `Reminder: You're invited to ${inv.property_title || "Lodale"}`,
      body: `Accept your tenancy invitation via /invite/${rawToken}. This single-use link expires in 7 days.`,
      metadata: { token: rawToken, inviteId: inv.id },
    });

    res.json({
      invite: { ...updated[0], status: "invited" },
      ...(process.env.NODE_ENV !== "production" ? { devToken: rawToken } : {}),
    });
  })
);

router.post(
  "/tenants/invitations/:id/cancel",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT it.*, p.landlord_id
       FROM invite_tokens it
       LEFT JOIN properties p ON p.id = it.property_id
       WHERE it.id = $1 AND it.role = 'tenant'
         AND (it.metadata->>'landlordId' = $2 OR p.landlord_id::text = $2 OR it.inviter_id::text = $2)`,
      [req.params.id, String(req.scope.landlordId)]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invitation not found." } });
    if (rows[0].accepted_at) return res.status(409).json({ error: { code: "ALREADY_ACCEPTED", message: "Invitation was already accepted." } });

    const { rows: updated } = await pool.query(
      `UPDATE invite_tokens
       SET declined_at = COALESCE(declined_at, NOW()),
           metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), '{cancelledAt}', to_jsonb(NOW()::text))
       WHERE id = $1
       RETURNING *`,
      [rows[0].id]
    );
    res.json({ invite: { ...updated[0], status: "cancelled" } });
  })
);

async function loadScopedTenancy(db, req, tenancyId, { forUpdate = false } = {}) {
  const { rows } = await db.query(
    `SELECT t.*, p.title AS property_title, pu.unit_name
     FROM tenancies t
     LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id)
     LEFT JOIN property_units pu ON pu.id = t.unit_id
     WHERE t.id = $1 ${forUpdate ? "FOR UPDATE OF t" : ""}`,
    [tenancyId]
  );
  if (rows.length === 0) return null;
  const t = rows[0];
  if (req.user.role === "admin") return t;
  if (req.user.role === "tenant") return String(t.tenant_id) === String(req.user.id) ? t : null;
  if (String(t.landlord_id) !== String(req.scope?.landlordId)) return null;
  if (!hasScopeAccessToProperty(req, t.property_id || t.listing_id)) return null;
  return t;
}

router.get(
  "/tenancies",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    let sql;
    let params;
    if (req.user.role === "tenant") {
      sql = `SELECT t.*, p.title AS property_title, pu.unit_name
             FROM tenancies t
             LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id)
             LEFT JOIN property_units pu ON pu.id = t.unit_id
             WHERE t.tenant_id = $1 ORDER BY t.created_at DESC`;
      params = [req.user.id];
    } else if (req.user.role === "landlord" || req.user.role === "manager") {
      params = [req.scope.landlordId];
      let scopeSql = "";
      if (req.scope.allowedPropertyIds) {
        params.push(req.scope.allowedPropertyIds);
        scopeSql = ` AND COALESCE(t.property_id, t.listing_id) = ANY($2::uuid[])`;
      }
      sql = `SELECT t.*, p.title AS property_title, pu.unit_name, u.first_name AS tenant_first_name, u.last_name AS tenant_last_name
             FROM tenancies t
             LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id)
             LEFT JOIN property_units pu ON pu.id = t.unit_id
             LEFT JOIN users u ON u.id = t.tenant_id
             WHERE t.landlord_id = $1 ${scopeSql} ORDER BY t.created_at DESC`;
    } else {
      sql = `SELECT t.*, p.title AS property_title FROM tenancies t LEFT JOIN properties p ON p.id = COALESCE(t.property_id, t.listing_id) ORDER BY t.created_at DESC LIMIT 200`;
      params = [];
    }
    const { rows } = await pool.query(sql, params);
    res.json({ tenancies: rows, items: rows });
  })
);

router.get(
  "/tenancies/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const t = await loadScopedTenancy(pool, req, req.params.id);
    if (!t) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Tenancy not found." } });
    const { rows: leases } = await pool.query(`SELECT * FROM leases WHERE tenancy_id = $1 AND deleted_at IS NULL`, [t.id]);
    const { rows: checklist } = await pool.query(`SELECT * FROM move_in_checklists WHERE tenancy_id = $1`, [t.id]);
    const { rows: settlement } = await pool.query(`SELECT * FROM deposit_settlements WHERE tenancy_id = $1`, [t.id]);
    const contacts = await getTenancyContacts(pool, { tenancy: t, leases });
    res.json({
      tenancy: t,
      leases,
      checklist: checklist[0] || null,
      depositSettlement: settlement[0] || null,
      landlord: contacts.landlord,
      manager: contacts.manager,
      contactsUnlocked: contacts.contactsUnlocked,
    });
  })
);

router.post(
  "/tenancies/:id/move-out-request",
  requireAuth,
  requireRole("tenant"),
  validate({
    params: idParamSchema,
    body: z.object({ requestedDate: z.string().min(8), reason: z.string().max(1000).optional() }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const t = await loadScopedTenancy(tx, req, req.params.id, { forUpdate: true });
      if (!t) {
        const err = new Error("Tenancy not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `UPDATE tenancies SET move_out_requested_at = NOW(), move_out_date = $1, notice_note = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
        [req.body.requestedDate, req.body.reason || null, t.id]
      );
      await notify(
        "move_out_requested",
        {
          recipients: [t.landlord_id],
          actorId: req.user.id,
          landlordId: t.landlord_id,
          entityType: "tenancy",
          entityId: t.id,
          vars: { actor: req.user.name || "Tenant", property: t.property_title || "Property" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ tenancy: updated });
  })
);

router.post(
  "/tenancies/:id/end",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("end_tenancy"),
  validate({
    params: idParamSchema,
    body: z.object({
      reason: z.string().min(2).max(1000).optional(),
      waiveUnpaid: z.boolean().default(false),
      waiveReason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const t = await loadScopedTenancy(tx, req, req.params.id, { forUpdate: true });
      if (!t) {
        const err = new Error("Tenancy not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows: unpaid } = await tx.query(
        `SELECT COUNT(*)::int AS cnt FROM rent_invoices
         WHERE lease_id IN (SELECT id FROM leases WHERE tenancy_id = $1)
           AND LOWER(COALESCE(status,'')) NOT IN ('paid','void','cancelled')`,
        [t.id]
      );
      if ((unpaid[0]?.cnt || 0) > 0) {
        if (!req.body.waiveUnpaid || !req.body.waiveReason || req.body.waiveReason.trim().length < 3) {
          const err = new Error("Cannot end tenancy while unpaid invoices exist unless waived with a reason.");
          err.statusCode = 409;
          err.code = "UNPAID_INVOICES_EXIST";
          throw err;
        }
        await tx.query(
          `UPDATE rent_invoices SET status = 'void', void_reason = $1, updated_at = NOW()
           WHERE lease_id IN (SELECT id FROM leases WHERE tenancy_id = $2)
             AND LOWER(COALESCE(status,'')) NOT IN ('paid','void','cancelled')`,
          [`Waived on tenancy end: ${req.body.waiveReason.trim()}`, t.id]
        );
      }

      const { rows: updated } = await tx.query(
        `UPDATE tenancies SET status = 'ended', ended_at = NOW(), notice_note = COALESCE($1, notice_note), updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason || req.body.waiveReason || null, t.id]
      );
      await tx.query(`UPDATE leases SET status = 'ended', updated_at = NOW() WHERE tenancy_id = $1`, [t.id]);
      if (t.unit_id) {
        await tx.query(`UPDATE property_units SET status = 'vacant', occupancy = 'vacant' WHERE id = $1`, [t.unit_id]);
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "user",
        action: "tenancy.ended",
        targetType: "tenancy",
        targetId: t.id,
        reason: req.body.reason || req.body.waiveReason || "Tenancy ended",
        req,
      });
      await notify(
        "review_window_open",
        {
          recipients: [t.tenant_id, t.landlord_id],
          landlordId: t.landlord_id,
          entityType: "tenancy",
          entityId: t.id,
          vars: { property: t.property_title || "Property" },
        },
        tx
      );
      return updated[0];
    });
    res.json({ tenancy: result });
  })
);

router.get(
  "/tenancies/:id/checklist",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const t = await loadScopedTenancy(pool, req, req.params.id);
    if (!t) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Tenancy not found." } });
    const { rows } = await pool.query(`SELECT * FROM move_in_checklists WHERE tenancy_id = $1`, [t.id]);
    res.json({ checklist: rows[0] || { tenancy_id: t.id, items: [], meter_readings: {}, key_handover_date: null } });
  })
);

router.put(
  "/tenancies/:id/checklist",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      items: z.array(z.record(z.any())).default([]),
      meterReadings: z.record(z.any()).optional().default({}),
      keyHandoverDate: z.string().optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const t = await loadScopedTenancy(pool, req, req.params.id);
    if (!t) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Tenancy not found." } });
    const { rows } = await pool.query(
      `INSERT INTO move_in_checklists (tenancy_id, items, meter_readings, key_handover_date, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, $4, NOW())
       ON CONFLICT (tenancy_id) DO UPDATE SET
         items = EXCLUDED.items,
         meter_readings = EXCLUDED.meter_readings,
         key_handover_date = COALESCE(EXCLUDED.key_handover_date, move_in_checklists.key_handover_date),
         updated_at = NOW()
       RETURNING *`,
      [t.id, JSON.stringify(req.body.items), JSON.stringify(req.body.meterReadings || {}), req.body.keyHandoverDate || null]
    );
    res.json({ checklist: rows[0] });
  })
);

router.post(
  "/tenancies/:id/checklist/confirm",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const t = await loadScopedTenancy(tx, req, req.params.id);
      if (!t) {
        const err = new Error("Tenancy not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      await tx.query(`INSERT INTO move_in_checklists (tenancy_id) VALUES ($1) ON CONFLICT DO NOTHING`, [t.id]);
      const isTenant = req.user.role === "tenant";
      const col = isTenant ? "tenant_confirmed_at = NOW(), tenant_confirmed_by = $1" : "landlord_confirmed_at = NOW(), landlord_confirmed_by = $1";
      const { rows } = await tx.query(
        `UPDATE move_in_checklists SET ${col}, updated_at = NOW() WHERE tenancy_id = $2 RETURNING *`,
        [req.user.id, t.id]
      );
      if (rows[0].tenant_confirmed_at && rows[0].landlord_confirmed_at) {
        await notify(
          "move_in_checklist_confirmed",
          {
            recipients: [t.tenant_id, t.landlord_id],
            actorId: req.user.id,
            landlordId: t.landlord_id,
            entityType: "tenancy",
            entityId: t.id,
            vars: { property: t.property_title || "Property" },
          },
          tx
        );
      }
      return rows[0];
    });
    res.json({ checklist: updated });
  })
);

router.get(
  "/tenancies/:id/inspections",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const t = await loadScopedTenancy(pool, req, req.params.id);
    if (!t) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Tenancy not found." } });
    const { rows } = await pool.query(
      `SELECT * FROM property_inspections WHERE tenancy_id = $1 ORDER BY created_at DESC`,
      [t.id]
    );
    res.json({ inspections: rows, items: rows });
  })
);

router.post(
  "/tenancies/:id/inspections",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      type: z.enum(["move_in", "move_out"]),
      data: z.record(z.any()).default({}),
      notes: z.string().optional(),
      date: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const t = await loadScopedTenancy(pool, req, req.params.id);
    if (!t) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Tenancy not found." } });
    const inspDate = req.body.date || new Date().toISOString().slice(0, 10);
    const { rows } = await pool.query(
      `INSERT INTO property_inspections (
         tenancy_id, property_id, tenant_id, landlord_id, date, time, notes, status, type, data, created_by, created_by_id, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, '10:00', $6, 'completed', $7, $8::jsonb, $9, $10, NOW())
       RETURNING *`,
      [
        t.id,
        t.property_id || t.listing_id,
        t.tenant_id,
        t.landlord_id,
        inspDate,
        req.body.notes || null,
        req.body.type,
        JSON.stringify(req.body.data || {}),
        req.user.role,
        req.user.id,
      ]
    );
    res.status(201).json({ inspection: rows[0] });
  })
);

router.post(
  "/tenancies/:id/deposit-settlement",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("end_tenancy"),
  validate({
    params: idParamSchema,
    body: z.object({
      deductions: z.array(z.object({ description: z.string().min(1), amountKobo: z.number().int().nonnegative() })).default([]),
      note: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const t = await loadScopedTenancy(tx, req, req.params.id, { forUpdate: true });
      if (!t) {
        const err = new Error("Tenancy not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows: revCntRows } = await tx.query(
        `SELECT COUNT(DISTINCT rater_id)::int AS cnt FROM ratings WHERE tenancy_id = $1`,
        [t.id]
      );
      if (Number(revCntRows[0]?.cnt || 0) < 2) {
        const err = new Error("Both tenant and landlord reviews must be submitted before completing the deposit step.");
        err.statusCode = 409;
        err.code = "REVIEWS_REQUIRED";
        throw err;
      }
      const depositKobo = Number(t.caution_deposit_kobo || 0);
      const totalDeductions = req.body.deductions.reduce((s, d) => s + Number(d.amountKobo || 0), 0);
      const cappedDeductions = Math.min(depositKobo, totalDeductions);
      const returnedKobo = Math.max(0, depositKobo - cappedDeductions);

      const { rows } = await tx.query(
        `INSERT INTO deposit_settlements (
           tenancy_id, deposit_kobo, deductions, total_deductions_kobo, returned_kobo, status, note, settled_by, updated_at
         )
         VALUES ($1, $2, $3::jsonb, $4, $5, 'settled', $6, $7, NOW())
         ON CONFLICT (tenancy_id) DO UPDATE SET
           deductions = EXCLUDED.deductions,
           total_deductions_kobo = EXCLUDED.total_deductions_kobo,
           returned_kobo = EXCLUDED.returned_kobo,
           status = 'settled',
           note = EXCLUDED.note,
           settled_by = EXCLUDED.settled_by,
           updated_at = NOW()
         RETURNING *`,
        [t.id, depositKobo, JSON.stringify(req.body.deductions), cappedDeductions, returnedKobo, req.body.note || null, req.user.id]
      );

      await notify(
        "deposit_return_ready",
        {
          recipients: [t.tenant_id],
          actorId: req.user.id,
          landlordId: t.landlord_id,
          entityType: "tenancy",
          entityId: t.id,
          vars: { property: t.property_title || "Property" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ depositSettlement: result });
  })
);

// =========================================================================
// §6.6 LEASES — CANONICAL LIFECYCLE, VERSIONS, DIFF, SIGNING, ADDENDA, PDF
// =========================================================================

async function loadScopedLease(db, req, leaseId, { forUpdate = false } = {}) {
  const { rows } = await db.query(
    `SELECT l.*, p.title AS property_title
     FROM leases l
     LEFT JOIN properties p ON p.id = l.property_id
     WHERE l.id = $1 AND l.deleted_at IS NULL ${forUpdate ? "FOR UPDATE OF l" : ""}`,
    [leaseId]
  );
  if (rows.length === 0) return null;
  const l = rows[0];
  if (req.user.role === "admin") return l;
  if (req.user.role === "tenant") return String(l.tenant_id) === String(req.user.id) ? l : null;
  if (String(l.landlord_id) !== String(req.scope?.landlordId)) return null;
  if (!hasScopeAccessToProperty(req, l.property_id)) return null;
  return l;
}

// GET /api/leases
router.get(
  "/leases",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    let sql;
    let params;
    if (req.user.role === "tenant") {
      sql = `SELECT l.*, p.title AS property_title FROM leases l LEFT JOIN properties p ON p.id = l.property_id
             WHERE l.tenant_id = $1 AND l.deleted_at IS NULL ORDER BY l.created_at DESC`;
      params = [req.user.id];
    } else if (req.user.role === "landlord" || req.user.role === "manager") {
      params = [req.scope.landlordId];
      let scopeSql = "";
      if (req.scope.allowedPropertyIds) {
        params.push(req.scope.allowedPropertyIds);
        scopeSql = ` AND l.property_id = ANY($2::uuid[])`;
      }
      sql = `SELECT l.*, p.title AS property_title, u.first_name AS tenant_first_name, u.last_name AS tenant_last_name
             FROM leases l
             LEFT JOIN properties p ON p.id = l.property_id
             LEFT JOIN users u ON u.id = l.tenant_id
             WHERE l.landlord_id = $1 AND l.deleted_at IS NULL ${scopeSql}
             ORDER BY l.created_at DESC`;
    } else {
      sql = `SELECT l.*, p.title AS property_title FROM leases l LEFT JOIN properties p ON p.id = l.property_id WHERE l.deleted_at IS NULL ORDER BY l.created_at DESC LIMIT 200`;
      params = [];
    }
    const { rows } = await pool.query(sql, params);
    res.json({ leases: rows, items: rows });
  })
);

// POST /api/leases — build from template for an approved application
router.post(
  "/leases",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({
    body: z.object({
      applicationId: z.string().uuid().optional(),
      propertyId: z.string().uuid().optional(),
      unitId: z.string().uuid().optional().nullable(),
      tenantId: z.string().uuid().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      paymentPlan: z.enum(["annual", "bi_annual", "quarterly", "monthly"]).optional(),
      annualRentKobo: z.number().int().nonnegative().optional(),
      serviceChargeKobo: z.number().int().nonnegative().optional(),
      cautionDepositKobo: z.number().int().nonnegative().optional(),
      specialConditions: z.string().optional(),
      houseRules: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const created = await withTransaction(async (tx) => {
      let app = null;
      let propertyId = req.body.propertyId;
      let unitId = req.body.unitId || null;
      let tenantId = req.body.tenantId;

      if (req.body.applicationId) {
        const { rows } = await tx.query(
          `SELECT pa.*, p.landlord_id AS prop_landlord_id FROM property_applications pa JOIN properties p ON p.id = pa.property_id WHERE pa.id = $1`,
          [req.body.applicationId]
        );
        if (rows.length === 0 || String(rows[0].prop_landlord_id) !== String(req.scope.landlordId)) {
          const err = new Error("Application not found.");
          err.statusCode = 404;
          err.code = "NOT_FOUND";
          throw err;
        }
        app = rows[0];
        propertyId = app.property_id;
        unitId = unitId || app.unit_id;
        tenantId = app.tenant_id;
      }

      if (!propertyId || !tenantId) {
        const err = new Error("applicationId or (propertyId and tenantId) is required.");
        err.statusCode = 400;
        err.code = "VALIDATION_ERROR";
        throw err;
      }
      const { rows: pCheck } = await tx.query(
        `SELECT id FROM properties WHERE id = $1 AND landlord_id = $2 AND deleted_at IS NULL`,
        [propertyId, req.scope.landlordId]
      );
      if (pCheck.length === 0 || !hasScopeAccessToProperty(req, propertyId)) {
        const err = new Error("Property not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }

      return createDraftLeaseWithVersion(tx, {
        application: app,
        propertyId,
        unitId,
        landlordId: req.scope.landlordId,
        tenantId,
        startDate: req.body.startDate,
        endDate: req.body.endDate,
        paymentPlan: req.body.paymentPlan,
        annualRentKobo: req.body.annualRentKobo,
        serviceChargeKobo: req.body.serviceChargeKobo,
        cautionDepositKobo: req.body.cautionDepositKobo,
        specialConditions: req.body.specialConditions,
        houseRules: req.body.houseRules,
        createdBy: req.user.id,
      });
    });

    res.status(201).json(created);
  })
);

// GET /api/leases/:id/versions
router.get(
  "/leases/:id/versions",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const l = await loadScopedLease(pool, req, req.params.id);
    if (!l) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Lease not found." } });
    const { rows } = await pool.query(
      `SELECT id, lease_id, version_no, variables, change_summary, diff, created_by, pdf_file_id, pdf_sha256, created_at
       FROM lease_versions WHERE lease_id = $1 ORDER BY version_no ASC`,
      [l.id]
    );
    res.json({ versions: rows, items: rows });
  })
);

// GET /api/leases/:id/diff?from=1&to=2
router.get(
  "/leases/:id/diff",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const l = await loadScopedLease(pool, req, req.params.id);
    if (!l) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Lease not found." } });
    const fromNo = Number(req.query.from || 1);
    const toNo = Number(req.query.to || l.version || 1);
    const { rows } = await pool.query(
      `SELECT version_no, variables, change_summary, diff FROM lease_versions WHERE lease_id = $1 AND version_no IN ($2, $3)`,
      [l.id, fromNo, toNo]
    );
    const fromVer = rows.find((r) => r.version_no === fromNo);
    const toVer = rows.find((r) => r.version_no === toNo);
    if (!fromVer || !toVer) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Requested lease versions not found." } });
    }
    const { changes, summary } = await import("../documents/leaseTemplate.js").then((m) =>
      m.computeLeaseDiff(fromVer.variables || {}, toVer.variables || {})
    );
    res.json({ from: fromNo, to: toNo, changes, summary });
  })
);

// GET /api/leases/:id/pdf — returns signed URL (draft or executed); audited if admin
router.get(
  "/leases/:id/pdf",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const l = await loadScopedLease(pool, req, req.params.id);
    if (!l) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Lease not found." } });

    let fileId = l.executed_pdf_file_id;
    let sha256 = l.executed_sha256;
    let isExecuted = Boolean(l.executed_pdf_file_id);

    if (!fileId) {
      const { rows: verRows } = await pool.query(
        `SELECT pdf_file_id, pdf_sha256 FROM lease_versions WHERE lease_id = $1 ORDER BY version_no DESC LIMIT 1`,
        [l.id]
      );
      fileId = verRows[0]?.pdf_file_id || null;
      sha256 = verRows[0]?.pdf_sha256 || null;
    }
    if (!fileId) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Lease PDF has not been rendered yet." } });
    }

    const { rows: fRows } = await pool.query(`SELECT id, storage_key, sha256, original_name FROM files WHERE id = $1`, [fileId]);
    if (fRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "PDF file missing." } });

    if (req.user.role === "admin") {
      await recordAuditLog(pool, {
        actorId: req.user.id,
        actorType: "admin",
        action: "lease.pdf_viewed",
        targetType: "lease",
        targetId: l.id,
        req,
      });
    }

    const token = createSignedFileToken(fRows[0].storage_key, 300, { userId: req.user.id, fileId: fRows[0].id });
    res.json({
      signedUrl: `/api/files/signed/${token}`,
      expiresInSeconds: 300,
      isExecuted,
      sha256: sha256 || fRows[0].sha256,
      fileName: fRows[0].original_name,
    });
  })
);

// POST /api/leases/:id/send — draft -> sent
router.post(
  "/leases/:id/send",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id, { forUpdate: true });
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (!["draft", "revised"].includes(String(l.status).toLowerCase())) {
        const err = new Error(`Lease in status '${l.status}' cannot be sent.`);
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const { rows } = await tx.query(`UPDATE leases SET status = 'sent', updated_at = NOW() WHERE id = $1 RETURNING *`, [l.id]);
      if (l.application_id) {
        await tx.query(`UPDATE property_applications SET status = 'lease_in_progress', updated_at = NOW() WHERE id = $1`, [l.application_id]);
      }
      await notify(
        "lease_sent",
        {
          recipients: [l.tenant_id],
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease",
          entityId: l.id,
          vars: { property: l.property_title || "Property" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ lease: updated });
  })
);

// POST /api/leases/:id/change-requests (T) — sent|revised -> changes_requested
router.post(
  "/leases/:id/change-requests",
  requireAuth,
  requireRole("tenant"),
  validate({
    params: idParamSchema,
    body: z.object({
      clauseId: z.string().min(1).max(60),
      comment: z.string().min(2).max(2000),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id, { forUpdate: true });
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (!["sent", "revised", "draft"].includes(String(l.status).toLowerCase())) {
        const err = new Error(`Cannot request changes on lease in status '${l.status}'.`);
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const { rows: crRows } = await tx.query(
        `INSERT INTO lease_change_requests (lease_id, version_id, clause_id, comment, status, requested_by)
         VALUES ($1, $2, $3, $4, 'open', $5) RETURNING *`,
        [l.id, l.current_version_id || null, req.body.clauseId, req.body.comment, req.user.id]
      );
      const { rows: updLease } = await tx.query(
        `UPDATE leases SET status = 'changes_requested', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [l.id]
      );
      await notify(
        "lease_changes_requested",
        {
          recipients: [l.landlord_id],
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease",
          entityId: l.id,
          vars: { actor: req.user.name || "Tenant", property: l.property_title || "Property" },
        },
        tx
      );
      return { changeRequest: crRows[0], lease: updLease[0] };
    });
    res.status(201).json(result);
  })
);

// POST /api/leases/:id/revise (L, M create_leases) — allowed fields only, creates version N+1 + diff
router.post(
  "/leases/:id/revise",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    // If legacy payload uses snake_case keys like annual_rent_kobo/payment_plan, handle via legacy leases.js
    const keys = Object.keys(req.body || {});
    if (keys.some((k) => ["annual_rent_kobo", "payment_plan", "rent_amount", "custom_clauses"].includes(k))) {
      return next();
    }

    const result = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id, { forUpdate: true });
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (l.locked_at || ["fully_signed", "active", "terminated", "expired"].includes(String(l.status).toLowerCase())) {
        const err = new Error("Signed lease is locked. Use an addendum for changes.");
        err.statusCode = 409;
        err.code = "LEASE_LOCKED";
        throw err;
      }
      const revised = await reviseLeaseVersion(tx, l, req.body || {}, req.user.id);
      await resolveNotificationsForEntity(tx, "lease", l.id);
      await notify(
        "lease_revised",
        {
          recipients: [l.tenant_id],
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease",
          entityId: l.id,
          vars: { property: l.property_title || "Property", version: String(revised.version.version_no) },
        },
        tx
      );
      return revised;
    });

    res.json(result);
  })
);

// POST /api/leases/:id/sign — canonical signing order (tenant first, then landlord/permitted manager)
router.post(
  "/leases/:id/sign",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      typedName: z.string().min(2).max(200),
      declarationAccepted: z.literal(true),
      otpCode: z.string().min(4).max(10),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id, { forUpdate: true });
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (l.locked_at || ["fully_signed", "active", "terminated", "expired"].includes(String(l.status).toLowerCase())) {
        const err = new Error("Lease is already fully signed and locked.");
        err.statusCode = 409;
        err.code = "LEASE_LOCKED";
        throw err;
      }

      // Manager without sign_leases permission gets 403 PERMISSION_REQUIRED + approval request (§7.2)
      if (req.user.role === "manager" && !req.scope?.permissions?.sign_leases) {
        const { rows: linkRows } = await tx.query(
          `SELECT id FROM manager_access WHERE landlord_id = $1 AND manager_user_id = $2 AND LOWER(status::text) = 'active' LIMIT 1`,
          [l.landlord_id, req.user.id]
        );
        if (linkRows[0]) {
          await tx
            .query(
              `INSERT INTO approval_requests (landlord_id, manager_user_id, manager_access_id, permission_key, target_type, target_id, note, status, updated_at)
               VALUES ($1, $2, $3, 'sign_leases', 'lease', $4, 'Requested permission to countersign lease', 'pending', NOW())`,
              [l.landlord_id, req.user.id, linkRows[0].id, l.id]
            )
            .catch(() => { });
        }
        const err = new Error("Permission sign_leases is required to countersign a lease. An approval request has been logged.");
        err.statusCode = 403;
        err.code = "PERMISSION_REQUIRED";
        throw err;
      }

      const isTenant = String(l.tenant_id) === String(req.user.id);
      const isLandlordSide = String(l.landlord_id) === String(req.scope?.landlordId);
      if (!isTenant && !isLandlordSide) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }

      // Verify OTP against otp_verifications if one was issued (in production, strictly require a verified OTP record)
      let otpVerified = false;
      const { rows: otpRows } = await tx.query(
        `SELECT id, code_hash, expires_at FROM otp_verifications
         WHERE user_id = $1 AND verified_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [req.user.id]
      );
      if (otpRows.length > 0) {
        const providedHash = crypto.createHash("sha256").update(String(req.body.otpCode)).digest("hex");
        if (otpRows[0].code_hash === providedHash && new Date(otpRows[0].expires_at) >= getNow()) {
          await tx.query(`UPDATE otp_verifications SET verified_at = NOW() WHERE id = $1`, [otpRows[0].id]);
          otpVerified = true;
        } else if (process.env.NODE_ENV === "production") {
          const err = new Error("Invalid or expired one-time code.");
          err.statusCode = 400;
          err.code = "INVALID_OTP";
          throw err;
        }
      } else if (process.env.NODE_ENV === "production") {
        const err = new Error("Request a one-time code before signing.");
        err.statusCode = 400;
        err.code = "OTP_REQUIRED";
        throw err;
      } else {
        otpVerified = /^\d{6}$/.test(String(req.body.otpCode));
        if (!otpVerified) {
          const err = new Error("Invalid 6-digit one-time code.");
          err.statusCode = 400;
          err.code = "INVALID_OTP";
          throw err;
        }
      }

      const ip = req.ip || null;
      const uaHash = crypto.createHash("sha256").update(String(req.headers["user-agent"] || "")).digest("hex");

      if (isTenant) {
        if (!["sent", "revised", "draft"].includes(String(l.status).toLowerCase())) {
          const err = new Error(`Tenant cannot sign lease in status '${l.status}'.`);
          err.statusCode = 409;
          err.code = "INVALID_STATE";
          throw err;
        }
        await tx.query(
          `INSERT INTO lease_signatures (
             lease_id, version_id, user_id, signer_role, method, typed_name,
             declaration_accepted, otp_verified, ip, user_agent_hash
           )
           VALUES ($1, $2, $3, 'tenant', 'typed_otp', $4, TRUE, $5, $6, $7)`,
          [l.id, l.current_version_id || null, req.user.id, req.body.typedName, otpVerified, ip, uaHash]
        );
        const { rows: upd } = await tx.query(
          `UPDATE leases
           SET status = 'signed_by_tenant',
               tenant_signed_at = NOW(),
               tenant_signed_name = $1,
               tenant_signed_ip = $2,
               tenant_user_agent_hash = $3,
               updated_at = NOW()
           WHERE id = $4 RETURNING *`,
          [req.body.typedName, ip, uaHash, l.id]
        );
        await resolveNotificationsForEntity(tx, "lease", l.id, { userId: req.user.id });
        await notify(
          "lease_signed_by_tenant",
          {
            recipients: [l.landlord_id],
            actorId: req.user.id,
            landlordId: l.landlord_id,
            entityType: "lease",
            entityId: l.id,
            vars: { actor: req.body.typedName, property: l.property_title || "Property" },
          },
          tx
        );
        return { lease: upd[0], invoice: null };
      }

      // Landlord or permitted manager countersigns — tenant MUST have signed first!
      if (String(l.status).toLowerCase() !== "signed_by_tenant" || !l.tenant_signed_at) {
        const err = new Error("Tenant must sign the lease before landlord countersignature.");
        err.statusCode = 409;
        err.code = "TENANT_SIGNATURE_REQUIRED";
        throw err;
      }

      const signerRole = req.user.role === "manager" ? "manager" : "landlord";
      const onBehalf = req.user.role === "manager" ? l.landlord_id : null;
      await tx.query(
        `INSERT INTO lease_signatures (
           lease_id, version_id, user_id, signer_role, method, typed_name,
           declaration_accepted, otp_verified, on_behalf_of_user_id, ip, user_agent_hash
         )
         VALUES ($1, $2, $3, $4, 'typed_otp', $5, TRUE, $6, $7, $8, $9)`,
        [l.id, l.current_version_id || null, req.user.id, signerRole, req.body.typedName, otpVerified, onBehalf, ip, uaHash]
      );
      await tx.query(
        `UPDATE leases
         SET landlord_signed_at = NOW(),
             landlord_signed_name = $1,
             landlord_signed_ip = $2,
             landlord_user_agent_hash = $3,
             landlord_signed_by_id = $4,
             landlord_signed_on_behalf_of_id = $5,
             updated_at = NOW()
         WHERE id = $6`,
        [req.body.typedName, ip, uaHash, req.user.id, onBehalf, l.id]
      );

      // Lock lease, render executed.pdf (no DRAFT watermark), store SHA-256
      const executed = await renderAndLockExecutedLease(tx, l);

      // Create move-in invoice + advance tenancy & application
      const moveInInvoice = await createMoveInInvoiceForLease(tx, executed.lease);
      if (executed.lease.tenancy_id) {
        await tx.query(`UPDATE tenancies SET status = 'awaiting_payment', updated_at = NOW() WHERE id = $1`, [
          executed.lease.tenancy_id,
        ]);
      }
      if (executed.lease.application_id) {
        await tx.query(
          `UPDATE property_applications SET status = 'awaiting_move_in_payment', updated_at = NOW() WHERE id = $1`,
          [executed.lease.application_id]
        );
        await recordApplicationEvent(tx, executed.lease.application_id, req.user.id, "awaiting_move_in_payment", {
          leaseId: l.id,
          invoiceId: moveInInvoice?.id || null,
        });
      }

      await resolveNotificationsForEntity(tx, "lease", l.id);
      await notify(
        "lease_fully_signed",
        {
          recipients: [l.tenant_id, l.landlord_id],
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease",
          entityId: l.id,
          vars: { property: l.property_title || "Property" },
        },
        tx
      );

      return { lease: executed.lease, executedSha256: executed.sha256, invoice: moveInInvoice };
    });

    res.json(result);
  })
);

// POST /api/leases/:id/addenda — propose addendum after lock
router.post(
  "/leases/:id/addenda",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({ title: z.string().min(2).max(200).optional(), content: z.string().min(5).max(10000) }),
  }),
  asyncHandler(async (req, res) => {
    const addendum = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id);
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      if (!l.locked_at && !["fully_signed", "active"].includes(String(l.status).toLowerCase())) {
        const err = new Error("Addenda can only be proposed after the lease is fully signed.");
        err.statusCode = 409;
        err.code = "INVALID_STATE";
        throw err;
      }
      const { rows } = await tx.query(
        `INSERT INTO lease_addenda (lease_id, title, content, status, proposed_by)
         VALUES ($1, $2, $3, 'proposed', $4) RETURNING *`,
        [l.id, req.body.title || "Lease Addendum", req.body.content, req.user.id]
      );
      const other = req.user.role === "tenant" ? [l.landlord_id] : [l.tenant_id];
      await notify(
        "addendum_proposed",
        {
          recipients: other,
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease_addendum",
          entityId: rows[0].id,
          vars: { property: l.property_title || "Property" },
        },
        tx
      );
      return rows[0];
    });
    res.status(201).json({ addendum });
  })
);

// POST /api/leases/:id/addenda/:aid/sign — both sides sign -> executed + PDF
router.post(
  "/leases/:id/addenda/:aid/sign",
  requireAuth,
  resolveScope,
  validate({ body: z.object({ typedName: z.string().min(2).max(200) }) }),
  asyncHandler(async (req, res) => {
    const addendum = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id);
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `SELECT * FROM lease_addenda WHERE id = $1 AND lease_id = $2 FOR UPDATE`,
        [req.params.aid, l.id]
      );
      if (rows.length === 0) {
        const err = new Error("Addendum not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const a = rows[0];
      const isTenant = String(l.tenant_id) === String(req.user.id);
      const sigEntry = {
        userId: req.user.id,
        role: isTenant ? "tenant" : "landlord",
        typedName: req.body.typedName,
        signedAt: new Date().toISOString(),
      };
      const nextSigs = [...(Array.isArray(a.signatures) ? a.signatures : []), sigEntry];
      const tSigned = isTenant ? new Date() : a.tenant_signed_at;
      const lSigned = !isTenant ? new Date() : a.landlord_signed_at;
      const bothSigned = Boolean(tSigned && lSigned);
      const nextStatus = bothSigned ? "executed" : "signed_by_one";

      let pdfFileId = a.pdf_file_id;
      let pdfSha = a.pdf_sha256;
      if (bothSigned) {
        const pdf = buildPdfDocument({
          title: `LEASE ADDENDUM — ${a.title}`,
          subtitle: `Agreement: ${l.agreement_number || l.id}`,
          sections: [
            { heading: "Addendum Terms", body: a.content },
            {
              heading: "Signatures",
              body: nextSigs.map((s) => `${s.role.toUpperCase()}: ${s.typedName} (${s.signedAt})`),
            },
          ],
          docNumber: `${l.agreement_number || "LEASE"}-ADD`,
          watermarkDraft: false,
        });
        const stored = await storePdfAsFile(tx, {
          ownerId: l.landlord_id,
          purpose: "leases",
          storageKey: `leases/${l.id}/addendum-${a.id}.pdf`,
          originalName: `${l.agreement_number || l.id}-addendum.pdf`,
          buffer: pdf.buffer,
        });
        pdfFileId = stored.file.id;
        pdfSha = stored.sha256;
      }

      const { rows: upd } = await tx.query(
        `UPDATE lease_addenda
         SET tenant_signed_at = $1,
             landlord_signed_at = $2,
             signatures = $3::jsonb,
             status = $4,
             pdf_file_id = $5,
             pdf_sha256 = $6,
             updated_at = NOW()
         WHERE id = $7 RETURNING *`,
        [tSigned, lSigned, JSON.stringify(nextSigs), nextStatus, pdfFileId, pdfSha, a.id]
      );

      if (bothSigned) {
        await notify(
          "addendum_executed",
          {
            recipients: [l.tenant_id, l.landlord_id],
            actorId: req.user.id,
            landlordId: l.landlord_id,
            entityType: "lease_addendum",
            entityId: a.id,
            vars: { property: l.property_title || "Property" },
          },
          tx
        );
      }
      return upd[0];
    });
    res.json({ addendum });
  })
);

// POST /api/leases/:id/renew
router.post(
  "/leases/:id/renew",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({
    params: idParamSchema,
    body: z.object({
      newEndDate: z.string().min(8).optional(),
      newAnnualRentKobo: z.number().int().positive().optional(),
      note: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const l = await loadScopedLease(pool, req, req.params.id);
    if (!l) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Lease not found." } });
    const nextEnd =
      req.body.newEndDate ||
      (() => {
        const d = new Date(l.end_date || new Date());
        d.setFullYear(d.getFullYear() + 1);
        return d.toISOString().slice(0, 10);
      })();
    const newRentKobo = req.body.newAnnualRentKobo || Number(l.annual_rent_kobo || l.rent_kobo || 0);
    await notify(
      "lease_renewal_requested",
      {
        recipients: [l.tenant_id],
        actorId: req.user.id,
        landlordId: l.landlord_id,
        entityType: "lease",
        entityId: l.id,
        vars: { property: l.property_title || "Property" },
      },
      pool
    );
    res.status(201).json({
      renewal: {
        leaseId: l.id,
        proposedEndDate: nextEnd,
        proposedAnnualRentKobo: newRentKobo,
        note: req.body.note || null,
        status: "offered",
      },
    });
  })
);

// POST /api/leases/:id/terminate (L, M end_tenancy) — reason required
router.post(
  "/leases/:id/terminate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("end_tenancy"),
  validate({
    params: idParamSchema,
    body: z.object({ reason: z.string().min(3).max(1000) }),
  }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const l = await loadScopedLease(tx, req, req.params.id, { forUpdate: true });
      if (!l) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const { rows } = await tx.query(
        `UPDATE leases SET status = 'terminated', termination_reason = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason, l.id]
      );
      if (l.tenancy_id) {
        await tx.query(`UPDATE tenancies SET status = 'ended', ended_at = NOW(), updated_at = NOW() WHERE id = $1`, [l.tenancy_id]);
      }
      if (l.unit_id) {
        await tx.query(`UPDATE property_units SET status = 'vacant', occupancy = 'vacant' WHERE id = $1`, [l.unit_id]);
      }
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "user",
        action: "lease.terminated",
        targetType: "lease",
        targetId: l.id,
        reason: req.body.reason,
        req,
      });
      await notify(
        "lease_terminated",
        {
          recipients: [l.tenant_id, l.landlord_id],
          actorId: req.user.id,
          landlordId: l.landlord_id,
          entityType: "lease",
          entityId: l.id,
          vars: { property: l.property_title || "Property" },
        },
        tx
      );
      return rows[0];
    });
    res.json({ lease: updated });
  })
);

// =========================================================================
// PUBLIC AGREEMENT VERIFICATION (§5.4 / §6.7) — NO PII!
// =========================================================================
router.get(
  "/verify/agreement/:code",
  publicVerifyLimiter,
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || "").trim();
    const { rows } = await pool.query(
      `SELECT l.agreement_number, l.status, l.fully_signed_at, p.title AS property_name
       FROM leases l
       LEFT JOIN properties p ON p.id = l.property_id
       WHERE l.verification_code = $1 AND l.deleted_at IS NULL`,
      [code]
    );
    if (rows.length === 0) {
      return res.status(404).json({ valid: false, error: { code: "NOT_FOUND", message: "Agreement not found." } });
    }
    const r = rows[0];
    res.json({
      valid: true,
      agreementNumber: r.agreement_number,
      status: r.status,
      executionDate: r.fully_signed_at,
      propertyName: r.property_name,
    });
  })
);

// =========================================================================
// GET /api/documents/:id/download — access-checked signed URL
// =========================================================================
router.get(
  "/documents/:id/download",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const ownerId = req.scope?.landlordId || req.user.id;
    const { rows } = await pool.query(
      `SELECT d.*, f.storage_key AS file_storage_key
       FROM documents d
       LEFT JOIN files f ON f.id = d.file_id
       WHERE d.id = $1 AND d.deleted_at IS NULL`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document not found." } });
    const d = rows[0];

    let allowed = req.user.role === "admin" || String(d.owner_id) === String(ownerId);
    if (!allowed && d.shared_with_tenant && d.lease_id) {
      const { rows: lCheck } = await pool.query(
        `SELECT 1 FROM leases WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
        [d.lease_id, req.user.id]
      );
      allowed = lCheck.length > 0;
    }
    if (!allowed) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document not found." } });

    const key = d.file_storage_key || d.storage_key;
    const token = createSignedFileToken(key, 300, { userId: req.user.id });
    res.json({ signedUrl: `/api/files/signed/${token}`, expiresInSeconds: 300, name: d.name, mimeType: d.mime_type });
  })
);

export default router;
