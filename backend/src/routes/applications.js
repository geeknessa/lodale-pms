import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import {
  applyForProperty,
  getMyApplications,
  getLandlordApplications,
  updateApplicationStatus,
  withdrawApplication,
  deleteLandlordApplication,
} from "../controllers/applicationController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { applyPropertySchema, idParamSchema, updateApplicationStatusSchema } from "../utils/validationSchemas.js";
import { requireAuth, requirePermission, requireRole, requireVerified, resolveScope } from "../middlewares/authMiddleware.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { dispatchNotification, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";
import { checkLandlordPayoutAccount } from "../controllers/rentController.js";

const router = express.Router();

// Application drafts
router.get(
  "/drafts",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT * FROM application_drafts WHERE tenant_id = $1 ORDER BY updated_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  })
);

router.post(
  "/drafts",
  requireAuth,
  requireRole("tenant"),
  validate({ body: z.object({ propertyId: z.string().uuid(), unitId: z.string().uuid().optional().nullable(), payload: z.record(z.any()) }) }),
  asyncHandler(async (req, res) => {
    const { propertyId, unitId, payload } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO application_drafts (tenant_id, property_id, unit_id, payload)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (tenant_id, property_id)
       DO UPDATE SET unit_id = EXCLUDED.unit_id, payload = EXCLUDED.payload, updated_at = NOW()
       RETURNING *`,
      [req.user.id, propertyId, unitId || null, JSON.stringify(payload)]
    );
    res.status(201).json(rows[0]);
  })
);

router.delete(
  "/drafts/:propertyId",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    await pool.query(`DELETE FROM application_drafts WHERE tenant_id = $1 AND property_id = $2`, [req.user.id, req.params.propertyId]);
    res.json({ ok: true });
  })
);

// Compare up to 3 applicants
router.post(
  "/compare",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  validate({ body: z.object({ applicationIds: z.array(z.string().uuid()).min(1).max(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pa.*, u.first_name, u.last_name, u.id_verification_status, p.title AS property_title
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       JOIN users u ON u.id = pa.tenant_id
       WHERE pa.id = ANY($1::uuid[]) AND p.landlord_id = $2`,
      [req.body.applicationIds, req.scope.landlordId]
    );
    res.json(rows);
  })
);

// Apply for a property (requires verified tenant; blocks if tenant has an active lease or property/unit is occupied)
router.post(
  "/",
  requireAuth,
  requireRole("tenant"),
  requireVerified,
  validate({ body: applyPropertySchema }),
  asyncHandler(async (req, res, next) => {
    const propertyId = req.body.propertyId;
    let unitId = req.body.unitId || null;
    const unitName = req.body.unitName ? String(req.body.unitName).trim() : "";

    // 1. Block tenant who currently has an active, unended lease
    const { rows: activeTenantLeases } = await pool.query(
      `SELECT id FROM leases
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND LOWER(status::text) IN ('active', 'fully_signed', 'executed', 'ready_for_move_in', 'signed', 'leased')
         AND (end_date IS NULL OR end_date >= CURRENT_DATE)
       LIMIT 1`,
      [req.user.id]
    );
    if (activeTenantLeases.length > 0) {
      return res.status(409).json({
        error: "You have an active lease that has not ended yet. You cannot apply for another property until your current lease ends.",
      });
    }

    // 2. Check property & unit occupancy (multi-unit properties stay available per vacant unit)
    const { rows: propRows } = await pool.query(
      `SELECT id, status, is_occupied FROM properties WHERE id = $1 AND deleted_at IS NULL`,
      [propertyId]
    );
    if (propRows.length === 0) {
      return res.status(404).json({ error: "Property not found." });
    }
    const prop = propRows[0];
    const { rows: unitRows } = await pool.query(
      `SELECT id, unit_name, status FROM property_units WHERE property_id = $1`,
      [propertyId]
    );

    const isOccupiedStatus = (s) => ["occupied", "leased", "let"].includes(String(s || "").toLowerCase());

    if (unitRows.length > 0 && (unitId || unitName)) {
      const targetUnit = unitRows.find(
        (u) => (unitId && String(u.id) === String(unitId)) || (unitName && String(u.unit_name || "").trim().toLowerCase() === unitName.toLowerCase())
      );
      if (targetUnit) {
        unitId = targetUnit.id;
        req.body.unitId = targetUnit.id;
        if (isOccupiedStatus(targetUnit.status)) {
          return res.status(409).json({ error: "Property not available, already occupied." });
        }
        const { rows: unitLeases } = await pool.query(
          `SELECT 1 FROM leases
           WHERE unit_id = $1 AND deleted_at IS NULL
             AND LOWER(status::text) IN ('active', 'fully_signed', 'executed', 'ready_for_move_in', 'signed', 'leased')
             AND (end_date IS NULL OR end_date >= CURRENT_DATE)
           LIMIT 1`,
          [targetUnit.id]
        );
        if (unitLeases.length > 0) {
          return res.status(409).json({ error: "Property not available, already occupied." });
        }
      }
    } else {
      const allUnitsOccupied = unitRows.length > 0 && unitRows.every((u) => isOccupiedStatus(u.status));
      if (prop.is_occupied === true || isOccupiedStatus(prop.status) || allUnitsOccupied) {
        return res.status(409).json({ error: "Property not available, already occupied." });
      }
      if (unitRows.length <= 1) {
        const { rows: propLeases } = await pool.query(
          `SELECT 1 FROM leases
           WHERE property_id = $1 AND deleted_at IS NULL
             AND LOWER(status::text) IN ('active', 'fully_signed', 'executed', 'ready_for_move_in', 'signed', 'leased')
             AND (end_date IS NULL OR end_date >= CURRENT_DATE)
           LIMIT 1`,
          [propertyId]
        );
        if (propLeases.length > 0) {
          return res.status(409).json({ error: "Property not available, already occupied." });
        }
      }
    }

    // 3. Prevent duplicate active application by the same tenant for the same unit/property
    if (unitId) {
      const { rows } = await pool.query(
        `SELECT 1 FROM property_applications
         WHERE tenant_id = $1 AND unit_id = $2 AND status IN ('pending', 'new', 'under_review', 'shortlisted', 'approved')
         LIMIT 1`,
        [req.user.id, unitId]
      );
      if (rows.length > 0) {
        return res.status(409).json({ error: "You already have an active application for this unit." });
      }
    } else {
      const { rows } = await pool.query(
        `SELECT 1 FROM property_applications
         WHERE tenant_id = $1 AND property_id = $2 AND unit_id IS NULL AND status IN ('pending', 'new', 'under_review', 'shortlisted', 'approved')
         LIMIT 1`,
        [req.user.id, propertyId]
      );
      if (rows.length > 0) {
        return res.status(409).json({ error: "You already have an active application for this property." });
      }
    }

    return applyForProperty(req, res, next);
  })
);

router.get("/me", requireAuth, requireRole("tenant"), getMyApplications);
router.get("/my-applications", requireAuth, requireRole("tenant"), getMyApplications);

router.get(
  "/landlord",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  asyncHandler(async (req, res, next) => {
    req.user.effectiveLandlordId = req.scope.landlordId;
    return getLandlordApplications(req, res, next);
  })
);

// Applicant trust summary (free to landlord/manager who received this application)
router.get(
  "/:id/trust-summary",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pa.tenant_id, p.landlord_id, u.id_verification_status
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       JOIN users u ON u.id = pa.tenant_id
       WHERE pa.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    if (String(rows[0].landlord_id) !== String(req.scope.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const { rows: revRows } = await pool.query(
      `SELECT rating, comment, created_at FROM ratings
       WHERE ratee_id = $1 AND is_hidden = FALSE
       ORDER BY created_at DESC`,
      [rows[0].tenant_id]
    );
    const avg = revRows.length ? Number((revRows.reduce((s, r) => s + Number(r.rating || 0), 0) / revRows.length).toFixed(1)) : null;
    res.json({
      badge: revRows.length === 0 ? "New · ID Verified" : `${avg}/5 (${revRows.length} reviews)`,
      averageRating: avg,
      reviewCount: revRows.length,
      reviews: revRows,
    });
  })
);

// Guarantor confirmation request & public tokenized consent
router.post(
  "/:id/guarantor-confirmation",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const { rows } = await pool.query(
      `UPDATE property_applications pa
       SET guarantor_confirmation_status = 'sent', guarantor_token_hash = $1
       FROM properties p
       WHERE pa.id = $2 AND pa.property_id = p.id AND p.landlord_id = $3
       RETURNING pa.id, pa.guarantor_email, pa.guarantor_name`,
      [tokenHash, req.params.id, req.scope.landlordId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    if (!rows[0].guarantor_email) {
      return res.status(400).json({ error: "This application does not have a guarantor email address on file." });
    }
    await dispatchNotification({
      email: rows[0].guarantor_email,
      channels: ["email"],
      type: "guarantor_confirmation",
      title: "Guarantor Confirmation Request",
      body: `Confirm guarantor consent using /guarantor/confirm/${rawToken}`,
      metadata: { token: rawToken },
    });
    res.json({ ok: true, status: "sent" });
  })
);

router.post(
  "/guarantor-confirm/:token",
  asyncHandler(async (req, res) => {
    const tokenHash = crypto.createHash("sha256").update(String(req.params.token)).digest("hex");
    const { rowCount } = await pool.query(
      `UPDATE property_applications
       SET guarantor_confirmation_status = 'confirmed', guarantor_confirmed_at = NOW()
       WHERE guarantor_token_hash = $1`,
      [tokenHash]
    );
    if (rowCount === 0) return res.status(404).json({ error: "Invalid guarantor confirmation link." });
    res.json({ ok: true, status: "confirmed" });
  })
);

// F4: Request more information (landlord/manager)
router.post(
  "/:id/request-info",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({ params: idParamSchema, body: z.object({ message: z.string().min(2) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pa.*, p.landlord_id, p.title AS property_title
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       WHERE pa.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    const app = rows[0];
    if (String(app.landlord_id) !== String(req.scope.landlordId)) return res.status(403).json({ error: "Forbidden" });
    if (req.scope.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(app.property_id))) {
      return res.status(403).json({ error: "Property is outside your assigned manager scope." });
    }
    const { rows: updated } = await pool.query(
      `UPDATE property_applications SET status = 'info_requested', info_request_message = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [req.body.message, app.id]
    );
    await dispatchNotification({
      userId: app.tenant_id,
      type: "application_info_requested",
      eventType: "application_info_requested",
      kind: "action",
      category: "applications",
      title: `Information requested for ${app.property_title}`,
      body: req.body.message,
      link: "/dashboard/tenant/applications",
      referenceType: "application",
      referenceId: app.id,
      entityType: "application",
      entityId: app.id,
    });
    res.json(updated[0]);
  })
);

// F4: Tenant responds to info request
router.post(
  "/:id/respond-info",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ response: z.string().min(2) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pa.*, p.landlord_id, p.title AS property_title
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       WHERE pa.id = $1 AND pa.tenant_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    const app = rows[0];
    const { rows: updated } = await pool.query(
      `UPDATE property_applications SET status = 'under_review', info_response = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [req.body.response, app.id]
    );
    await resolveNotificationsForEntity(pool, "application", app.id, { userId: req.user.id });
    await dispatchNotification({
      userId: app.landlord_id,
      landlordId: app.landlord_id,
      type: "application_info_responded",
      eventType: "application_info_responded",
      kind: "action",
      category: "applications",
      title: `Applicant replied for ${app.property_title}`,
      body: req.body.response,
      link: "/dashboard/landlord/applications",
      referenceType: "application",
      referenceId: app.id,
      entityType: "application",
      entityId: app.id,
    });
    res.json(updated[0]);
  })
);

// F4: Manager recommends application to landlord
router.post(
  "/:id/recommend",
  requireAuth,
  requireRole("manager"),
  resolveScope,
  requirePermission("review_applications"),
  validate({ params: idParamSchema, body: z.object({ recommendation: z.enum(["approve", "reject", "shortlist"]), note: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pa.*, p.landlord_id, p.title AS property_title
       FROM property_applications pa
       JOIN properties p ON p.id = pa.property_id
       WHERE pa.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    const app = rows[0];
    if (String(app.landlord_id) !== String(req.scope.landlordId)) return res.status(403).json({ error: "Forbidden" });
    if (req.scope.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(app.property_id))) {
      return res.status(403).json({ error: "Property is outside your assigned manager scope." });
    }
    const { rows: updated } = await pool.query(
      `UPDATE property_applications
       SET manager_recommendation = $1, manager_recommendation_note = $2, manager_recommended_by = $3, updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [req.body.recommendation, req.body.note || null, req.user.id, app.id]
    );
    await dispatchNotification({
      userId: app.landlord_id,
      landlordId: app.landlord_id,
      type: "manager_recommendation",
      eventType: "manager_recommendation",
      kind: "action",
      category: "applications",
      title: `Manager recommended "${req.body.recommendation}" for ${app.property_title}`,
      body: req.body.note || `${req.user.name} submitted a recommendation.`,
      link: "/dashboard/landlord/applications",
      referenceType: "application",
      referenceId: app.id,
      entityType: "application",
      entityId: app.id,
    });
    res.json(updated[0]);
  })
);

// F4: Tenant accepts rental offer -> returns draft lease
router.post(
  "/:id/accept-offer",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT pa.*, p.landlord_id, p.title AS property_title, p.rent_amount_kobo, p.rent_amount
         FROM property_applications pa
         JOIN properties p ON p.id = pa.property_id
         WHERE pa.id = $1 AND pa.tenant_id = $2 FOR UPDATE`,
        [req.params.id, req.user.id]
      );
      if (rows.length === 0) {
        const err = new Error("Application not found.");
        err.statusCode = 404;
        throw err;
      }
      const app = rows[0];
      if (!["approved", "offer_sent", "offer_accepted"].includes(String(app.status).toLowerCase())) {
        const err = new Error("Only approved offers can be accepted.");
        err.statusCode = 400;
        throw err;
      }
      if (app.offer_expires_at && new Date(app.offer_expires_at) < new Date()) {
        const err = new Error("This offer has expired.");
        err.statusCode = 400;
        throw err;
      }

      const { rows: updatedApp } = await tx.query(
        `UPDATE property_applications SET status = 'offer_accepted', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [app.id]
      );

      let unitRow = null;
      if (app.unit_id) {
        const { rows: uRows } = await tx.query(`SELECT * FROM property_units WHERE id = $1`, [app.unit_id]);
        unitRow = uRows[0] || null;
      } else {
        const { rows: uRows } = await tx.query(`SELECT * FROM property_units WHERE property_id = $1 ORDER BY unit_name ASC LIMIT 1`, [app.property_id]);
        unitRow = uRows[0] || null;
      }

      const annualKobo = Number(unitRow?.annual_rent_kobo || (unitRow?.rent_amount ? Math.round(Number(unitRow.rent_amount) * 100) : 0) || app.rent_amount_kobo || Math.round(Number(app.rent_amount || 0) * 100));
      const plan = String(unitRow?.payment_plan || "annual").toLowerCase();
      const depositKobo = Number(unitRow?.caution_deposit_kobo || 0);
      const serviceKobo = Number(unitRow?.service_charge_kobo || 0);

      let { rows: leaseRows } = await tx.query(
        `SELECT * FROM leases WHERE application_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [app.id]
      );
      let lease = leaseRows[0];
      if (!lease) {
        const { rows: createdLease } = await tx.query(
          `INSERT INTO leases (
             id, tenancy_id, version, property_id, unit_id, tenant_id, landlord_id, application_id,
             start_date, end_date, rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
             periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, include_late_fee, terms_hash, letting_fee_bps, status, updated_at
           )
           VALUES (
             gen_random_uuid(), NULL, 1, $1, $2, $3, $4, $5::uuid,
             CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year', $6, $6, $7, 'ANNUAL'::"RentPeriod", $8,
             1, $9, $10, 'PERCENT'::"LateFeeType", TRUE, md5($5::text), 300, 'draft', NOW()
           )
           RETURNING *`,
          [app.property_id, unitRow?.id || app.unit_id || null, app.tenant_id, app.landlord_id, app.id, annualKobo, annualKobo / 100, plan, depositKobo, serviceKobo]
        );
        lease = createdLease[0];
      }

      await resolveNotificationsForEntity(tx, "application", app.id);
      await dispatchNotification(
        {
          userId: app.landlord_id,
          landlordId: app.landlord_id,
          type: "offer_accepted",
          eventType: "offer_accepted",
          kind: "action",
          category: "documents",
          title: `Offer accepted for ${app.property_title}`,
          body: "The tenant accepted your offer. The tenancy agreement is ready for review and signing.",
          link: "/dashboard/landlord/documents",
          referenceType: "lease",
          referenceId: lease.id,
          entityType: "lease",
          entityId: lease.id,
        },
        tx
      );
      await dispatchNotification(
        {
          userId: app.tenant_id,
          type: "lease_ready",
          eventType: "lease_ready",
          kind: "action",
          category: "documents",
          title: `Lease ready to sign for ${app.property_title}`,
          body: "Review and sign your tenancy agreement to proceed.",
          link: "/dashboard/tenant/documents",
          referenceType: "lease",
          referenceId: lease.id,
          entityType: "lease",
          entityId: lease.id,
        },
        tx
      );

      return { ok: true, application: updatedApp[0], lease };
    });

    res.json(result);
  })
);

// F4: Tenant declines offer
router.post(
  "/:id/decline-offer",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE property_applications SET status = 'declined', rejection_reason = $1, updated_at = NOW()
       WHERE id = $2 AND tenant_id = $3 RETURNING *`,
      [req.body.reason || "Offer declined by tenant", req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
    await resolveNotificationsForEntity(pool, "application", rows[0].id);
    res.json({ ok: true, application: rows[0] });
  })
);

// F4: Landlord extends offer (+24h) or withdraws offer
router.post(
  "/:id/extend-offer",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE property_applications pa
       SET offer_expires_at = COALESCE(pa.offer_expires_at, NOW()) + INTERVAL '24 hours', updated_at = NOW()
       FROM properties p
       WHERE pa.id = $1 AND pa.property_id = p.id AND p.landlord_id = $2 AND pa.status = 'approved'
       RETURNING pa.*`,
      [req.params.id, req.scope.landlordId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Active offer not found." });
    res.json({ ok: true, application: rows[0] });
  })
);

router.post(
  "/:id/withdraw-offer",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("decide_applications"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE property_applications pa
       SET status = 'withdrawn', rejection_reason = $1, updated_at = NOW()
       FROM properties p
       WHERE pa.id = $2 AND pa.property_id = p.id AND p.landlord_id = $3 AND pa.status = 'approved'
       RETURNING pa.*`,
      [req.body.reason || "Offer withdrawn by landlord", req.params.id, req.scope.landlordId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Active offer not found." });
    await resolveNotificationsForEntity(pool, "application", rows[0].id);
    res.json({ ok: true, application: rows[0] });
  })
);

// Update application status -> approval sets 72h offer_expires_at & auto-creates draft lease
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("landlord", "manager", "tenant"),
  validate({ params: idParamSchema, body: updateApplicationStatusSchema }),
  asyncHandler(async (req, res, next) => {
    const nextStatus = String(req.body.status || "").toLowerCase();

    // Tenants may only accept their own offer or withdraw their own application
    if (req.user.role === "tenant") {
      if (!["offer_accepted", "withdrawn"].includes(nextStatus)) {
        return res.status(403).json({
          error: { code: "FORBIDDEN", message: "Tenants can only accept offers or withdraw applications." },
        });
      }
      const { rows } = await pool.query(
        `UPDATE property_applications
         SET status = $1, updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3 AND deleted_at IS NULL
         RETURNING *`,
        [nextStatus, req.params.id, req.user.id]
      );
      if (rows.length === 0) return res.status(404).json({ error: "Application not found." });
      await resolveNotificationsForEntity(pool, "application", rows[0].id);
      return res.json({ ok: true, application: rows[0] });
    }

    return resolveScope(req, res, (scopeErr) => {
      if (scopeErr) return next(scopeErr);
      return requirePermission("decide_applications")(req, res, async (permErr) => {
        if (permErr) return next(permErr);
        if (nextStatus !== "approved") {
          return updateApplicationStatus(req, res, next);
        }

        const result = await withTransaction(async (tx) => {
          const { rows } = await tx.query(
            `SELECT pa.*, p.landlord_id, p.title AS property_title, p.rent_amount_kobo, p.rent_amount
         FROM property_applications pa
         JOIN properties p ON p.id = pa.property_id
         WHERE pa.id = $1 FOR UPDATE`,
            [req.params.id]
          );
          if (rows.length === 0) {
            const err = new Error("Application not found");
            err.statusCode = 404;
            throw err;
          }
          const app = rows[0];
          if (String(app.landlord_id) !== String(req.scope.landlordId)) {
            const err = new Error("Forbidden");
            err.statusCode = 403;
            throw err;
          }
          if (req.scope.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(app.property_id))) {
            const err = new Error("Property is outside your assigned manager scope.");
            err.statusCode = 403;
            throw err;
          }

          const payoutCheck = await checkLandlordPayoutAccount(tx, app.landlord_id);
          if (!payoutCheck.configured && process.env.NODE_ENV === "production") {
            const err = new Error(
              "You must add and verify a payout bank account in Settings > Fees and payouts before approving an application or sending an offer."
            );
            err.statusCode = 400;
            err.code = "PAYOUT_ACCOUNT_REQUIRED";
            throw err;
          }

          const { rows: updated } = await tx.query(
            `UPDATE property_applications
         SET status = 'approved', approved_at = NOW(), offer_expires_at = NOW() + INTERVAL '72 hours', updated_at = NOW()
         WHERE id = $1 RETURNING *`,
            [app.id]
          );

          let unitRow = null;
          if (app.unit_id) {
            const { rows: uRows } = await tx.query(`SELECT * FROM property_units WHERE id = $1`, [app.unit_id]);
            unitRow = uRows[0] || null;
          } else {
            const { rows: uRows } = await tx.query(`SELECT * FROM property_units WHERE property_id = $1 ORDER BY unit_name ASC LIMIT 1`, [app.property_id]);
            unitRow = uRows[0] || null;
          }

          const annualKobo = Number(unitRow?.annual_rent_kobo || (unitRow?.rent_amount ? Math.round(Number(unitRow.rent_amount) * 100) : 0) || app.rent_amount_kobo || Math.round(Number(app.rent_amount || 0) * 100));
          const plan = String(unitRow?.payment_plan || "annual").toLowerCase();
          const depositKobo = Number(unitRow?.caution_deposit_kobo || 0);
          const serviceKobo = Number(unitRow?.service_charge_kobo || 0);

          const { rows: existingLease } = await tx.query(
            `SELECT id FROM leases WHERE application_id = $1 AND deleted_at IS NULL LIMIT 1`,
            [app.id]
          );
          let draftLeaseId = existingLease[0]?.id || null;
          if (!draftLeaseId) {
            const { rows: leaseRows } = await tx.query(
              `INSERT INTO leases (
             id, tenancy_id, version, property_id, unit_id, tenant_id, landlord_id, application_id,
             start_date, end_date, rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
             periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, include_late_fee, terms_hash, letting_fee_bps, status, updated_at
           )
           VALUES (
             gen_random_uuid(), NULL, 1, $1, $2, $3, $4, $5::uuid,
             CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year', $6, $6, $7, 'ANNUAL'::"RentPeriod", $8,
             1, $9, $10, 'PERCENT'::"LateFeeType", TRUE, md5($5::text), 300, 'draft', NOW()
           )
           RETURNING id`,
              [app.property_id, unitRow?.id || app.unit_id || null, app.tenant_id, app.landlord_id, app.id, annualKobo, annualKobo / 100, plan, depositKobo, serviceKobo]
            );
            draftLeaseId = leaseRows[0]?.id || null;
          }

          await resolveNotificationsForEntity(tx, "application", app.id);
          await dispatchNotification(
            {
              userId: app.tenant_id,
              type: "offer_received",
              eventType: "offer_received",
              kind: "action",
              category: "applications",
              title: `Rental offer received for ${app.property_title}`,
              body: "Your application was approved! Accept your offer within 72 hours to proceed to the lease.",
              link: "/dashboard/tenant/applications",
              referenceType: "application",
              referenceId: app.id,
              entityType: "application",
              entityId: app.id,
            },
            tx
          );

          return { application: updated[0], draftLeaseId };
        });

        res.json(result);
      });
    });
  })
);

router.delete("/landlord/:id", requireAuth, requireRole("landlord"), validate({ params: idParamSchema }), deleteLandlordApplication);
router.delete("/:id", requireAuth, requireRole("tenant"), validate({ params: idParamSchema }), withdrawApplication);

export default router;
