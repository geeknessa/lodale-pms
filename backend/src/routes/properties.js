import express from "express";
import { z } from "zod";
import { propertyController } from "../controllers/propertyController.js";
import {
  optionalAuth,
  requireAuth,
  requirePermission,
  requireRole,
  requireVerified,
  resolveScope,
} from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createPropertySchema, idParamSchema, propertyActionSchema } from "../utils/validationSchemas.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { screenPropertyListing } from "../services/screeningService.js";

const router = express.Router();

const updatePropertyStatusSchema = z.object({
  status: z.enum(["draft", "pending_review", "in_review", "approved", "active", "live", "paused", "suspended", "rejected", "rented", "archived"]),
  reason: z.string().optional(),
});

const landlordIdParamSchema = z.object({ landlordId: z.string().min(1) });

const getPropertiesQuerySchema = z.object({
  status: z.string().optional(),
  type: z.string().optional(),
  minPrice: z.string().optional(),
  maxPrice: z.string().optional(),
  bedrooms: z.string().optional(),
  search: z.string().optional(),
  q: z.string().optional(),
  state: z.string().optional(),
  city: z.string().optional(),
  lga: z.string().optional(),
  amenities: z.string().optional(),
  sort: z.string().optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
}).catchall(z.string().optional());

// Public search & listing endpoint with full filters + pagination
router.get("/", optionalAuth, validate({ query: getPropertiesQuerySchema }), propertyController.getProperties);
router.get(
  "/landlord",
  requireAuth,
  requireRole("landlord", "manager", "admin"),
  resolveScope,
  asyncHandler(async (req, res, next) => {
    req.params.landlordId = req.scope?.landlordId || req.user.id;
    return propertyController.getPropertiesByLandlord(req, res, next);
  })
);
router.get("/landlord/:landlordId", requireAuth, resolveScope, validate({ params: landlordIdParamSchema }), propertyController.getPropertiesByLandlord);
router.get("/saved", requireAuth, propertyController.getSavedProperties);
router.get("/:id", optionalAuth, validate({ params: idParamSchema }), propertyController.getPropertyById);

// Create / Update with scope & permission checks
router.post(
  "/",
  requireAuth,
  requireRole("landlord", "manager"),
  requireVerified,
  resolveScope,
  requirePermission("edit_properties"),
  validate({ body: createPropertySchema }),
  asyncHandler(async (req, res, next) => {
    if (!req.body.address_line1 && req.body.address) {
      req.body.address_line1 = req.body.address;
    }
    if (!req.body.images && Array.isArray(req.body.photos)) {
      req.body.images = req.body.photos;
    }
    if (Array.isArray(req.body.units) && req.body.units.length > 0) {
      const planMap = {
        annual: "annual",
        annually: "annual",
        yearly: "annual",
        "1_year": "annual",
        bi_annual: "bi_annual",
        "bi-annual": "bi_annual",
        biannual: "bi_annual",
        "bi-annually": "bi_annual",
        bi_annually: "bi_annual",
        "semi-annual": "bi_annual",
        semi_annual: "bi_annual",
        quarterly: "quarterly",
        monthly: "monthly",
      };
      for (const u of req.body.units) {
        const rawPlan = String(u.payment_plan || u.rent_period || "").trim().toLowerCase();
        const normalizedPlan = planMap[rawPlan];
        if (!normalizedPlan) {
          return res.status(400).json({ error: `Unit "${u.unit_name || "unit"}" requires a valid payment_plan (annual, bi_annual, quarterly, monthly).` });
        }
        u.payment_plan = normalizedPlan;
      }
      if (!req.body.rent_amount || Number(req.body.rent_amount) <= 0) {
        const firstRent = Number(req.body.units[0]?.rent_amount || 0);
        if (firstRent > 0) req.body.rent_amount = firstRent;
      }
    }
    if (req.scope?.landlordId) {
      req.body.landlord_id = req.scope.landlordId;
    }
    return propertyController.createProperty(req, res, next);
  })
);

const handlePropertyUpdate = asyncHandler(async (req, res, next) => {
  const { rows } = await pool.query(`SELECT landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: "Property not found." });
  if (String(rows[0].landlord_id) !== String(req.scope.landlordId)) {
    return res.status(403).json({ error: "Forbidden: You do not own this property." });
  }
  if (req.scope.allowedPropertyIds && !req.scope.allowedPropertyIds.includes(req.params.id)) {
    return res.status(403).json({ error: "Forbidden: Property is outside your assigned manager scope." });
  }
  return propertyController.updateProperty(req, res, next);
});

router.put(
  "/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_properties"),
  validate({ params: idParamSchema, body: createPropertySchema.partial() }),
  handlePropertyUpdate
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_properties"),
  validate({ params: idParamSchema, body: createPropertySchema.partial() }),
  handlePropertyUpdate
);

// Submit listing for screening / auto-approval
router.post(
  "/:id/screen",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("publish_listings"),
  requireVerified,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Property not found." });
    if (String(rows[0].landlord_id) !== String(req.scope.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const outcome = await withTransaction((tx) => screenPropertyListing(req.params.id, tx));
    res.json(outcome);
  })
);

// Guarded status transitions (blocks archive if active tenancy exists)
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("landlord", "manager", "admin"),
  resolveScope,
  validate({ params: idParamSchema, body: updatePropertyStatusSchema }),
  asyncHandler(async (req, res, next) => {
    const { status } = req.body;
    const { rows } = await pool.query(`SELECT landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Property not found." });
    if (req.user.role !== "admin" && String(rows[0].landlord_id) !== String(req.scope.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (status === "archived") {
      const { rows: active } = await pool.query(
        `SELECT 1 FROM leases WHERE property_id = $1 AND deleted_at IS NULL AND status IN ('active', 'fully_signed') LIMIT 1`,
        [req.params.id]
      );
      if (active.length > 0) {
        return res.status(409).json({ error: "Cannot archive property while a unit has an active tenancy." });
      }
    }
    return propertyController.updatePropertyStatus(req, res, next);
  })
);

// Duplicate unit
router.post(
  "/:id/units/:unitId/duplicate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_properties"),
  asyncHandler(async (req, res) => {
    const { rows: propRows } = await pool.query(`SELECT landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (propRows.length === 0) return res.status(404).json({ error: "Property not found." });
    if (String(propRows[0].landlord_id) !== String(req.scope.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const { rows: uRows } = await pool.query(`SELECT * FROM property_units WHERE id = $1 AND property_id = $2`, [req.params.unitId, req.params.id]);
    if (uRows.length === 0) return res.status(404).json({ error: "Unit not found." });
    const u = uRows[0];
    const { rows: inserted } = await pool.query(
      `INSERT INTO property_units (id, property_id, block_id, unit_name, bedrooms, bathrooms, rent_amount, rent_period, annual_rent_kobo, service_charge_kobo, caution_deposit_kobo, payment_plan, status)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'vacant')
       RETURNING *`,
      [u.property_id, u.block_id, `${u.unit_name} (Copy)`, u.bedrooms, u.bathrooms, u.rent_amount, u.rent_period, u.annual_rent_kobo, u.service_charge_kobo, u.caution_deposit_kobo, u.payment_plan]
    );
    res.status(201).json(inserted[0]);
  })
);

router.post("/:id/request-deletion", requireAuth, requireRole("landlord"), validate({ params: idParamSchema, body: propertyActionSchema }), propertyController.requestPropertyDeletion);
router.post("/:id/request-suspension", requireAuth, requireRole("landlord"), validate({ params: idParamSchema, body: propertyActionSchema }), propertyController.requestPropertySuspension);
router.post("/:id/save", requireAuth, validate({ params: idParamSchema }), propertyController.saveProperty);
router.patch(
  "/:id/save-meta",
  requireAuth,
  validate({ params: idParamSchema, body: z.object({ note: z.string().max(500).optional(), priceAlert: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    const { note, priceAlert } = req.body;
    const { rows } = await pool.query(
      `UPDATE saved_properties
       SET note = COALESCE($1, note), price_alert = COALESCE($2, price_alert)
       WHERE user_id = $3 AND property_id = $4
       RETURNING *`,
      [note ?? null, priceAlert ?? null, req.user.id, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Saved property not found." });
    res.json(rows[0]);
  })
);
router.delete("/:id/save", requireAuth, validate({ params: idParamSchema }), propertyController.unsaveProperty);

// Soft delete into recycle bin
router.delete(
  "/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_properties"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT landlord_id FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Property not found." });
    if (String(rows[0].landlord_id) !== String(req.scope.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const { rows: active } = await pool.query(
      `SELECT 1 FROM leases WHERE property_id = $1 AND deleted_at IS NULL AND status IN ('active', 'fully_signed') LIMIT 1`,
      [req.params.id]
    );
    if (active.length > 0) {
      return res.status(409).json({ error: "Cannot delete property with an active tenancy." });
    }
    await pool.query(
      `UPDATE properties SET deleted_at = NOW(), is_deleted = TRUE, deleted_by = $1, delete_reason = $2 WHERE id = $3`,
      [req.user.id, req.body?.reason || "Moved to recycle bin", req.params.id]
    );
    res.json({ ok: true, softDeleted: true });
  })
);

export default router;
