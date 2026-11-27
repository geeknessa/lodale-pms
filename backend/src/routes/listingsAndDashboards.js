import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import {
  optionalAuth,
  requireAuth,
  requirePermission,
  requireRole,
  requireVerified,
  resolveScope,
} from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { screenPropertyListing } from "../services/screeningService.js";
import { saveValidatedFile } from "../services/storageService.js";
import { notify } from "../services/notificationDispatcher.js";

const router = express.Router();

function encodeCursor(createdAt, id) {
  return Buffer.from(JSON.stringify({ c: new Date(createdAt).toISOString(), id })).toString("base64url");
}

function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    if (parsed.c && parsed.id) return parsed;
  } catch {
    return null;
  }
  return null;
}

async function assertPropertyAccess(req, propertyId) {
  const { rows } = await pool.query(
    `SELECT * FROM properties WHERE id = $1 AND deleted_at IS NULL`,
    [propertyId]
  );
  if (rows.length === 0) {
    const err = new Error("Property not found.");
    err.statusCode = 404;
    err.code = "NOT_FOUND";
    throw err;
  }
  const prop = rows[0];
  if (req.user.role === "admin") return prop;
  if (String(prop.landlord_id) !== String(req.scope?.landlordId || req.user.id)) {
    const err = new Error("Property not found.");
    err.statusCode = 404;
    err.code = "NOT_FOUND";
    throw err;
  }
  if (
    req.scope?.allowedPropertyIds &&
    !req.scope.allowedPropertyIds.map(String).includes(String(prop.id))
  ) {
    const err = new Error("Property not found.");
    err.statusCode = 404;
    err.code = "NOT_FOUND";
    throw err;
  }
  return prop;
}

// 1. PUT /api/properties/:id/draft — autosave property draft
router.put(
  "/properties/:id/draft",
  requireAuth,
  requireRole("landlord"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const { title, description, address, city, state, lga, area, propertyType, draftStep } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE properties
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           address = COALESCE($3, address),
           address_line1 = COALESCE($3, address_line1),
           city = COALESCE($4, city),
           state = COALESCE($5, state),
           lga = COALESCE($6, lga),
           area = COALESCE($7, area),
           property_type = COALESCE($8, property_type),
           draft_step = COALESCE($9, draft_step),
           updated_at = NOW()
       WHERE id = $10
       RETURNING id, title, status, draft_step AS "draftStep", updated_at AS "updatedAt"`,
      [
        title ?? null,
        description ?? null,
        address ?? null,
        city ?? null,
        state ?? null,
        lga ?? null,
        area ?? null,
        propertyType ?? null,
        draftStep ?? null,
        prop.id,
      ]
    );
    res.json({ ok: true, property: rows[0] });
  })
);

// 2. Photos: POST /properties/:id/photos, PATCH /properties/:id/photos/order, DELETE /properties/:id/photos/:fileId
router.post(
  "/properties/:id/photos",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const { fileBase64, fileName, fileId, url, isCover = false } = req.body || {};
    const { rows: existingCount } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM property_images WHERE property_id = $1`,
      [prop.id]
    );
    if (existingCount[0].n >= 20) {
      return res.status(422).json({
        error: { code: "VALIDATION_ERROR", message: "Maximum 20 photos allowed per property.", details: {} },
        code: "VALIDATION_ERROR",
      });
    }

    const result = await withTransaction(async (tx) => {
      let savedFileId = fileId || null;
      let publicUrl = url || null;
      let sha256 = null;

      if (fileBase64) {
        const saved = saveValidatedFile({ base64Data: fileBase64, purpose: "property-images" });
        sha256 = saved.sha256;
        publicUrl = `/uploads/${saved.storageKey}`;
        const { rows: fRows } = await tx.query(
          `INSERT INTO files (id, owner_id, purpose, mime, size, size_bytes, storage_key, original_name, sha256, visibility, scan_status, attached_at)
           VALUES (gen_random_uuid(), $1, 'property-images', $2, $3::int, $3::bigint, $4, $5, $6, 'public', 'clean', NOW())
           RETURNING id`,
          [prop.landlord_id, saved.mimeType, saved.sizeBytes, saved.storageKey, fileName || null, sha256]
        );
        savedFileId = fRows[0].id;
      } else if (savedFileId) {
        const { rows: fRows } = await tx.query(
          `SELECT id, storage_key, sha256 FROM files WHERE id = $1 AND deleted_at IS NULL`,
          [savedFileId]
        );
        if (fRows.length === 0) {
          const err = new Error("Referenced file not found.");
          err.statusCode = 404;
          err.code = "NOT_FOUND";
          throw err;
        }
        sha256 = fRows[0].sha256;
        publicUrl = `/uploads/${fRows[0].storage_key}`;
        await tx.query(`UPDATE files SET attached_at = COALESCE(attached_at, NOW()) WHERE id = $1`, [savedFileId]);
      }

      if (!publicUrl) {
        const err = new Error("Provide fileBase64, fileId, or url.");
        err.statusCode = 422;
        err.code = "VALIDATION_ERROR";
        throw err;
      }

      const sortOrder = existingCount[0].n;
      const shouldBeCover = Boolean(isCover) || sortOrder === 0;
      if (shouldBeCover) {
        await tx.query(`UPDATE property_images SET is_cover = FALSE WHERE property_id = $1`, [prop.id]);
      }

      const { rows: imgRows } = await tx.query(
        `INSERT INTO property_images (id, property_id, file_id, image_url, url, storage_url, is_cover, sort_order, sha256)
         VALUES (gen_random_uuid(), $1, $2, $3, $3, $3, $4, $5, $6)
         RETURNING id, file_id AS "fileId", url, is_cover AS "isCover", sort_order AS "position", sha256`,
        [prop.id, savedFileId, publicUrl, shouldBeCover, sortOrder, sha256]
      );

      if (sha256) {
        await tx.query(
          `INSERT INTO file_hashes (sha256, file_id, property_id, landlord_id)
           VALUES ($1, $2, $3, $4)`,
          [sha256, savedFileId, prop.id, prop.landlord_id]
        );
      }

      // Sync cover_image & images JSON array on properties for compatibility
      const { rows: allImgs } = await tx.query(
        `SELECT url, is_cover FROM property_images WHERE property_id = $1 ORDER BY sort_order ASC, created_at ASC`,
        [prop.id]
      );
      const urls = allImgs.map((i) => i.url);
      const cover = allImgs.find((i) => i.is_cover)?.url || urls[0] || null;
      await tx.query(
        `UPDATE properties SET cover_image = $1, images = $2, updated_at = NOW() WHERE id = $3`,
        [cover, JSON.stringify(urls), prop.id]
      );

      return imgRows[0];
    });

    res.status(201).json(result);
  })
);

router.patch(
  "/properties/:id/photos/order",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  validate({
    body: z.object({
      photoIds: z.array(z.string().uuid()).min(1),
      coverPhotoId: z.string().uuid().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const { photoIds, coverPhotoId } = req.body;
    await withTransaction(async (tx) => {
      for (let i = 0; i < photoIds.length; i++) {
        await tx.query(
          `UPDATE property_images SET sort_order = $1 WHERE id = $2 AND property_id = $3`,
          [i, photoIds[i], prop.id]
        );
      }
      const coverId = coverPhotoId || photoIds[0];
      await tx.query(`UPDATE property_images SET is_cover = (id = $1) WHERE property_id = $2`, [coverId, prop.id]);
      const { rows: allImgs } = await tx.query(
        `SELECT url, is_cover FROM property_images WHERE property_id = $1 ORDER BY sort_order ASC`,
        [prop.id]
      );
      await tx.query(
        `UPDATE properties SET cover_image = $1, images = $2, updated_at = NOW() WHERE id = $3`,
        [allImgs.find((i) => i.is_cover)?.url || allImgs[0]?.url || null, JSON.stringify(allImgs.map((i) => i.url)), prop.id]
      );
    });
    res.json({ ok: true });
  })
);

router.delete(
  "/properties/:id/photos/:fileId",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM property_images WHERE property_id = $1 AND (id = $2 OR file_id = $2)`,
      [prop.id, req.params.fileId]
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Photo not found.", details: {} } });
    }
    res.json({ ok: true });
  })
);

// 3. Units: POST /properties/:id/units, PATCH /units/:id, POST /units/:id/duplicate, DELETE /units/:id
const unitSchema = z.object({
  name: z.string().min(1).max(120),
  unitType: z.string().max(60).optional(),
  bedrooms: z.number().int().min(0).default(1),
  bathrooms: z.number().int().min(0).default(1),
  annualRentKobo: z.number().int().positive(),
  paymentPlan: z.enum(["annual", "bi_annual", "quarterly", "monthly"]),
  serviceChargeKobo: z.number().int().min(0).default(0),
  cautionDepositKobo: z.number().int().min(0).default(0),
});

router.post(
  "/properties/:id/units",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  validate({ body: unitSchema }),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const u = req.body;
    const { rows } = await pool.query(
      `INSERT INTO property_units (
         id, property_id, unit_name, unit_type, bedrooms, bathrooms,
         annual_rent_kobo, rent_amount, payment_plan, rent_period,
         service_charge_kobo, caution_deposit_kobo, occupancy, status, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5,
         $6::bigint, ($6::numeric / 100), $7, $7,
         $8::bigint, $9::bigint, 'vacant', 'vacant', NOW()
       )
       RETURNING id, property_id AS "propertyId", unit_name AS "name", unit_type AS "unitType",
                 bedrooms, bathrooms, annual_rent_kobo AS "annualRentKobo", payment_plan AS "paymentPlan",
                 service_charge_kobo AS "serviceChargeKobo", caution_deposit_kobo AS "cautionDepositKobo", occupancy`,
      [prop.id, u.name, u.unitType || null, u.bedrooms, u.bathrooms, u.annualRentKobo, u.paymentPlan, u.serviceChargeKobo, u.cautionDepositKobo]
    );
    await pool.query(
      `UPDATE properties
       SET rent_amount_kobo = COALESCE(NULLIF(rent_amount_kobo, 0), $1::bigint),
           rent_amount = COALESCE(NULLIF(rent_amount, 0), ($1::numeric / 100)),
           updated_at = NOW()
       WHERE id = $2`,
      [u.annualRentKobo, prop.id]
    );
    res.status(201).json({
      ...rows[0],
      annualRentKobo: Number(rows[0].annualRentKobo),
      serviceChargeKobo: Number(rows[0].serviceChargeKobo || 0),
      cautionDepositKobo: Number(rows[0].cautionDepositKobo || 0),
    });
  })
);

router.patch(
  "/units/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  validate({ body: unitSchema.partial() }),
  asyncHandler(async (req, res) => {
    const { rows: existing } = await pool.query(`SELECT * FROM property_units WHERE id = $1`, [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Unit not found.", details: {} } });
    await assertPropertyAccess(req, existing[0].property_id);
    const u = req.body;
    const { rows } = await pool.query(
      `UPDATE property_units
       SET unit_name = COALESCE($1, unit_name),
           unit_type = COALESCE($2, unit_type),
           bedrooms = COALESCE($3, bedrooms),
           bathrooms = COALESCE($4, bathrooms),
           annual_rent_kobo = COALESCE($5::bigint, annual_rent_kobo),
           rent_amount = CASE WHEN $5::bigint IS NOT NULL THEN ($5::numeric / 100) ELSE rent_amount END,
           payment_plan = COALESCE($6, payment_plan),
           service_charge_kobo = COALESCE($7::bigint, service_charge_kobo),
           caution_deposit_kobo = COALESCE($8::bigint, caution_deposit_kobo),
           updated_at = NOW()
       WHERE id = $9
       RETURNING id, property_id AS "propertyId", unit_name AS "name", bedrooms, bathrooms,
                 annual_rent_kobo AS "annualRentKobo", payment_plan AS "paymentPlan",
                 service_charge_kobo AS "serviceChargeKobo", caution_deposit_kobo AS "cautionDepositKobo", occupancy`,
      [
        u.name ?? null,
        u.unitType ?? null,
        u.bedrooms ?? null,
        u.bathrooms ?? null,
        u.annualRentKobo ?? null,
        u.paymentPlan ?? null,
        u.serviceChargeKobo ?? null,
        u.cautionDepositKobo ?? null,
        req.params.id,
      ]
    );
    res.json({
      ...rows[0],
      annualRentKobo: Number(rows[0].annualRentKobo),
      serviceChargeKobo: Number(rows[0].serviceChargeKobo || 0),
      cautionDepositKobo: Number(rows[0].cautionDepositKobo || 0),
    });
  })
);

router.post(
  "/units/:id/duplicate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  asyncHandler(async (req, res) => {
    const { rows: srcRows } = await pool.query(`SELECT * FROM property_units WHERE id = $1`, [req.params.id]);
    if (srcRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Unit not found.", details: {} } });
    const src = srcRows[0];
    await assertPropertyAccess(req, src.property_id);
    const { rows } = await pool.query(
      `INSERT INTO property_units (
         id, property_id, unit_name, unit_type, bedrooms, bathrooms,
         annual_rent_kobo, rent_amount, payment_plan, rent_period,
         service_charge_kobo, caution_deposit_kobo, occupancy, status, updated_at
       )
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, 'vacant', 'vacant', NOW())
       RETURNING id, property_id AS "propertyId", unit_name AS "name", annual_rent_kobo AS "annualRentKobo", payment_plan AS "paymentPlan"`,
      [
        src.property_id,
        `${src.unit_name} (Copy)`,
        src.unit_type || null,
        src.bedrooms,
        src.bathrooms,
        src.annual_rent_kobo,
        src.rent_amount,
        src.payment_plan || "annual",
        src.service_charge_kobo || 0,
        src.caution_deposit_kobo || 0,
      ]
    );
    res.status(201).json({ ...rows[0], annualRentKobo: Number(rows[0].annualRentKobo) });
  })
);

router.delete(
  "/units/:id",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("edit_property"),
  asyncHandler(async (req, res) => {
    const { rows: srcRows } = await pool.query(`SELECT * FROM property_units WHERE id = $1`, [req.params.id]);
    if (srcRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Unit not found.", details: {} } });
    await assertPropertyAccess(req, srcRows[0].property_id);
    if (String(srcRows[0].occupancy || srcRows[0].status || "").toLowerCase() === "occupied") {
      return res.status(409).json({
        error: { code: "INVALID_STATE", message: "Occupied units cannot be deleted.", details: {} },
        code: "INVALID_STATE",
      });
    }
    await pool.query(`DELETE FROM property_units WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  })
);

// 4. Listings: POST /listings, PATCH /listings/:id/status, GET /explore/listings, GET /listings, GET /listings/:id, GET /listings/:id/similar, POST /listings/:id/report
router.post(
  "/listings",
  requireAuth,
  requireRole("landlord", "manager"),
  requireVerified,
  resolveScope,
  requirePermission("publish_listing"),
  validate({ body: z.object({ propertyId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.body.propertyId);
    const result = await withTransaction(async (tx) => {
      const screening = await screenPropertyListing(prop.id, tx);
      if (screening.decision === "approved") {
        await notify(
          "listing_auto_approved",
          {
            recipients: [prop.landlord_id],
            vars: { property: prop.title || "Property" },
            entityType: "property",
            entityId: prop.id,
          },
          tx
        );
      } else {
        await notify(
          "listing_flagged",
          {
            recipients: [{ userId: prop.landlord_id, kind: "update", link: "/dashboard/landlord/properties" }],
            vars: { property: prop.title || "Property" },
            entityType: "property",
            entityId: prop.id,
          },
          tx
        );
        const { rows: admins } = await tx.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
        if (admins.length > 0) {
          await notify(
            "listing_flagged",
            {
              recipients: admins.map((a) => ({ userId: a.id, kind: "action", link: "/admin/listings" })),
              vars: { property: prop.title || "Property" },
              entityType: "property",
              entityId: prop.id,
            },
            tx
          );
        }
      }
      return screening;
    });
    res.status(201).json({
      propertyId: prop.id,
      status: result.decision === "approved" ? "live" : "in_review",
      screening: result,
    });
  })
);

router.patch(
  "/listings/:id/status",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("publish_listing"),
  validate({ body: z.object({ status: z.enum(["paused", "live"]) }) }),
  asyncHandler(async (req, res) => {
    const prop = await assertPropertyAccess(req, req.params.id);
    const targetDbStatus = req.body.status === "live" ? "approved" : "paused";
    if (req.body.status === "live" && !["paused", "approved", "live", "active"].includes(String(prop.status || "").toLowerCase())) {
      return res.status(409).json({
        error: { code: "INVALID_STATE", message: "Only paused or approved listings can be resumed to live.", details: {} },
        code: "INVALID_STATE",
      });
    }
    await pool.query(`UPDATE properties SET status = $1, updated_at = NOW() WHERE id = $2`, [targetDbStatus, prop.id]);
    res.json({ ok: true, id: prop.id, status: req.body.status });
  })
);

const searchListingsHandler = asyncHandler(async (req, res) => {
  const { q, state, lga, propertyType, amenities, sort = "newest", minRentKobo, maxRentKobo, bedrooms, limit = "20", cursor } = req.query;
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));
  const cur = decodeCursor(cursor);

  const conds = [
    `p.deleted_at IS NULL`,
    `(p.is_deleted IS FALSE OR p.is_deleted IS NULL)`,
    `LOWER(COALESCE(p.status, '')) IN ('approved', 'active', 'live', 'active_vacant')`,
  ];
  const params = [];
  const addP = (v) => {
    params.push(v);
    return `$${params.length}`;
  };

  if (q && String(q).trim()) {
    const pIdx = addP(String(q).trim());
    conds.push(`(p.search_tsv @@ plainto_tsquery('english', ${pIdx}) OR LOWER(COALESCE(p.title,'')) LIKE '%' || LOWER(${pIdx}) || '%' OR LOWER(COALESCE(p.city,'')) LIKE '%' || LOWER(${pIdx}) || '%' OR LOWER(COALESCE(p.address_line1,'')) LIKE '%' || LOWER(${pIdx}) || '%')`);
  }
  if (state) conds.push(`LOWER(COALESCE(p.state, '')) = LOWER(${addP(state)})`);
  if (lga) conds.push(`LOWER(COALESCE(p.lga, '')) = LOWER(${addP(lga)})`);
  if (propertyType) conds.push(`LOWER(COALESCE(p.property_type, '')) = LOWER(${addP(propertyType)})`);
  if (minRentKobo) conds.push(`COALESCE(p.rent_amount_kobo, 0) >= ${addP(Number(minRentKobo))}`);
  if (maxRentKobo) conds.push(`COALESCE(p.rent_amount_kobo, 0) <= ${addP(Number(maxRentKobo))}`);
  if (bedrooms) conds.push(`COALESCE(p.bedrooms, 0) >= ${addP(Number(bedrooms))}`);
  if (amenities) {
    const amList = String(amenities).split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
    if (amList.length > 0) {
      const aIdx = addP(amList);
      conds.push(`EXISTS (SELECT 1 FROM property_amenities pa WHERE pa.property_id = p.id AND LOWER(pa.amenity) = ANY(${aIdx}::text[]))`);
    }
  }
  if (cur) {
    const cIdx = addP(cur.c);
    const idIdx = addP(cur.id);
    conds.push(`(p.created_at, p.id) < (${cIdx}::timestamptz, ${idIdx}::uuid)`);
  }

  const orderSql =
    sort === "rent_asc"
      ? `COALESCE(p.rent_amount_kobo, 0) ASC, p.id DESC`
      : sort === "rent_desc"
        ? `COALESCE(p.rent_amount_kobo, 0) DESC, p.id DESC`
        : `p.created_at DESC, p.id DESC`;

  const limitIdx = addP(lim + 1);
  const { rows } = await pool.query(
    `SELECT p.id, p.landlord_id AS "landlordId", p.title, p.property_type AS "propertyType",
            COALESCE(p.address_line1, p.address) AS address, p.city, p.lga, p.area, p.state,
            COALESCE(
              (SELECT MAX(pu.bedrooms) FROM property_units pu WHERE pu.property_id = p.id AND pu.bedrooms > 0),
              p.bedrooms,
              1
            ) AS bedrooms,
            COALESCE(
              (SELECT MAX(pu.bathrooms) FROM property_units pu WHERE pu.property_id = p.id AND pu.bathrooms > 0),
              p.bathrooms,
              1
            ) AS bathrooms,
            (SELECT COUNT(*)::int FROM property_units pu WHERE pu.property_id = p.id) AS "unitsCount",
            (SELECT COUNT(*)::int FROM property_units pu WHERE pu.property_id = p.id AND LOWER(COALESCE(pu.status, pu.occupancy, 'vacant')) = 'vacant') AS "vacantUnitsCount",
            COALESCE(
              NULLIF(p.rent_amount_kobo, 0),
              (SELECT MIN(pu.annual_rent_kobo) FROM property_units pu WHERE pu.property_id = p.id AND pu.annual_rent_kobo > 0),
              (COALESCE(p.rent_amount, 0) * 100)::bigint
            ) AS "annualRentKobo",
            p.cover_image AS "coverImage", p.is_featured AS featured, p.created_at AS "createdAt"
     FROM properties p
     WHERE ${conds.join(" AND ")}
     ORDER BY ${orderSql}
     LIMIT ${limitIdx}`,
    params
  );

  const hasMore = rows.length > lim;
  const slice = hasMore ? rows.slice(0, lim) : rows;
  const items = slice.map((r) => ({ ...r, annualRentKobo: Number(r.annualRentKobo || 0) }));
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

  res.json({ items, nextCursor });
});

router.get("/explore/listings", searchListingsHandler);
router.get("/listings", optionalAuth, searchListingsHandler);

router.get(
  "/listings/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.id, p.landlord_id AS "landlordId", p.title, p.description, p.property_type AS "propertyType",
              COALESCE(p.address_line1, p.address) AS address, p.city, p.lga, p.area, p.state,
              p.lat, p.lng, p.bedrooms, p.bathrooms, p.status,
              COALESCE(
              NULLIF(p.rent_amount_kobo, 0),
              (SELECT MIN(pu.annual_rent_kobo) FROM property_units pu WHERE pu.property_id = p.id AND pu.annual_rent_kobo > 0),
              (COALESCE(p.rent_amount, 0) * 100)::bigint
            ) AS "annualRentKobo",
              p.cover_image AS "coverImage", p.created_at AS "createdAt",
              CONCAT(u.first_name, ' ', u.last_name) AS "landlordName",
              u.id_verification_status AS "landlordVerificationStatus"
       FROM properties p
       JOIN users u ON u.id = p.landlord_id
       WHERE p.id = $1 AND p.deleted_at IS NULL`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found.", details: {} } });
    const prop = rows[0];
    const isLive = ["approved", "active", "live", "active_vacant"].includes(String(prop.status || "").toLowerCase());
    if (!isLive && String(req.user?.id || "") !== String(prop.landlordId) && req.user?.role !== "admin") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found.", details: {} } });
    }
    const { rows: units } = await pool.query(
      `SELECT id, unit_name AS name, bedrooms, bathrooms,
              COALESCE(annual_rent_kobo, (COALESCE(rent_amount,0)*100)::bigint) AS "annualRentKobo",
              payment_plan AS "paymentPlan", service_charge_kobo AS "serviceChargeKobo",
              caution_deposit_kobo AS "cautionDepositKobo", occupancy
       FROM property_units WHERE property_id = $1 ORDER BY unit_name ASC`,
      [prop.id]
    );
    const { rows: photos } = await pool.query(
      `SELECT id, url, is_cover AS "isCover", sort_order AS position FROM property_images WHERE property_id = $1 ORDER BY sort_order ASC`,
      [prop.id]
    );
    const { rows: ams } = await pool.query(`SELECT amenity FROM property_amenities WHERE property_id = $1`, [prop.id]);
    res.json({
      ...prop,
      annualRentKobo: Number(prop.annualRentKobo || 0),
      units: units.map((u) => ({
        ...u,
        annualRentKobo: Number(u.annualRentKobo || 0),
        serviceChargeKobo: Number(u.serviceChargeKobo || 0),
        cautionDepositKobo: Number(u.cautionDepositKobo || 0),
      })),
      photos,
      amenities: ams.map((a) => a.amenity),
    });
  })
);

router.get(
  "/listings/:id/similar",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { rows: src } = await pool.query(`SELECT id, state, city, property_type FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (src.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found.", details: {} } });
    const { rows } = await pool.query(
      `SELECT id, title, city, state, property_type AS "propertyType",
              COALESCE(rent_amount_kobo, (COALESCE(rent_amount,0)*100)::bigint) AS "annualRentKobo",
              cover_image AS "coverImage"
       FROM properties
       WHERE id <> $1 AND deleted_at IS NULL
         AND LOWER(COALESCE(status,'')) IN ('approved','active','live')
         AND LOWER(COALESCE(state,'')) = LOWER(COALESCE($2,''))
       ORDER BY created_at DESC LIMIT 6`,
      [src[0].id, src[0].state]
    );
    res.json({ items: rows.map((r) => ({ ...r, annualRentKobo: Number(r.annualRentKobo || 0) })) });
  })
);

router.post(
  "/listings/:id/report",
  requireAuth,
  requireRole("tenant"),
  validate({ body: z.object({ reason: z.string().min(3).max(200), details: z.string().max(1000).optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows: prop } = await pool.query(`SELECT id, title FROM properties WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (prop.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found.", details: {} } });
    const { rows } = await pool.query(
      `INSERT INTO listing_reports (property_id, reporter_id, reason, details)
       VALUES ($1, $2, $3, $4)
       RETURNING id, property_id AS "propertyId", reason, status, created_at AS "createdAt"`,
      [prop[0].id, req.user.id, req.body.reason, req.body.details || null]
    );
    res.status(201).json(rows[0]);
  })
);

// 5. Favourites (canonical §6.4 over saved_properties)
router.get(
  "/favourites",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT sp.id, sp.property_id AS "listingId", sp.note, sp.price_alert AS "priceAlert",
              sp.saved_rent_kobo AS "priceAtSaveKobo", sp.created_at AS "createdAt",
              p.title, p.city, p.state, COALESCE(p.rent_amount_kobo, 0) AS "currentRentKobo", p.cover_image AS "coverImage"
       FROM saved_properties sp
       JOIN properties p ON p.id = sp.property_id
       WHERE sp.user_id = $1 AND p.deleted_at IS NULL
       ORDER BY sp.created_at DESC`,
      [req.user.id]
    );
    res.json({
      items: rows.map((r) => ({
        ...r,
        priceAtSaveKobo: Number(r.priceAtSaveKobo || 0),
        currentRentKobo: Number(r.currentRentKobo || 0),
      })),
      nextCursor: null,
    });
  })
);

router.post(
  "/favourites",
  requireAuth,
  requireRole("tenant"),
  validate({
    body: z.object({
      listingId: z.string().uuid(),
      note: z.string().max(400).optional(),
      priceAlert: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { listingId, note, priceAlert } = req.body;
    const { rows: pRows } = await pool.query(
      `SELECT id, COALESCE(rent_amount_kobo, (COALESCE(rent_amount,0)*100)::bigint) AS rent_kobo
       FROM properties WHERE id = $1 AND deleted_at IS NULL`,
      [listingId]
    );
    if (pRows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Listing not found.", details: {} } });
    const { rows } = await pool.query(
      `INSERT INTO saved_properties (id, user_id, property_id, note, price_alert, saved_rent_kobo)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5)
       ON CONFLICT (user_id, property_id) DO UPDATE
       SET note = COALESCE(EXCLUDED.note, saved_properties.note),
           price_alert = EXCLUDED.price_alert
       RETURNING id, property_id AS "listingId", note, price_alert AS "priceAlert", saved_rent_kobo AS "priceAtSaveKobo"`,
      [req.user.id, listingId, note || null, priceAlert, pRows[0].rent_kobo]
    );
    res.status(201).json({ ...rows[0], priceAtSaveKobo: Number(rows[0].priceAtSaveKobo || 0) });
  })
);

router.patch(
  "/favourites/:id",
  requireAuth,
  requireRole("tenant"),
  validate({ body: z.object({ note: z.string().max(400).optional().nullable(), priceAlert: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE saved_properties
       SET note = COALESCE($1, note), price_alert = COALESCE($2, price_alert)
       WHERE (id = $3 OR property_id = $3) AND user_id = $4
       RETURNING id, property_id AS "listingId", note, price_alert AS "priceAlert"`,
      [req.body.note ?? null, req.body.priceAlert ?? null, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Favourite not found.", details: {} } });
    res.json(rows[0]);
  })
);

router.delete(
  "/favourites/:id",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query(
      `DELETE FROM saved_properties WHERE (id = $1 OR property_id = $1) AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Favourite not found.", details: {} } });
    res.json({ ok: true });
  })
);

// 6. Dashboards: GET /dashboard/landlord & GET /dashboard/tenant
router.get(
  "/dashboard/landlord",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  asyncHandler(async (req, res) => {
    const landlordId = req.scope.landlordId;
    const allowedIds = req.scope.allowedPropertyIds;
    const canSeeMoney = req.user.role === "landlord" || Boolean(req.scope.permissions?.view_financials);
    const chartView = String(req.query.chartView || "cash_received");

    const { rows: propRows } = await pool.query(
      `SELECT id, title, status, city, state, cover_image AS "coverImage"
       FROM properties
       WHERE landlord_id = $1 AND deleted_at IS NULL
         AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))
       ORDER BY created_at DESC`,
      [landlordId, allowedIds]
    );

    const { rows: leaseCount } = await pool.query(
      `SELECT COUNT(*)::int AS active_tenants
       FROM leases
       WHERE landlord_id = $1 AND deleted_at IS NULL
         AND LOWER(COALESCE(status,'')) IN ('active','fully_signed','signed')
         AND ($2::uuid[] IS NULL OR property_id = ANY($2::uuid[]))`,
      [landlordId, allowedIds]
    );

    let kpis = {
      propertiesCount: propRows.length,
      activeTenantsCount: leaseCount[0]?.active_tenants || 0,
      rentReceivedGrossKobo: null,
      platformFeesKobo: null,
      rentReceivedNetKobo: null,
    };

    let chartSeries = [];
    if (canSeeMoney) {
      const { rows: moneyRows } = await pool.query(
        `SELECT COALESCE(SUM(amount_kobo), 0)::bigint AS gross_kobo,
                COALESCE(SUM(platform_fee_kobo), 0)::bigint AS fee_kobo,
                COALESCE(SUM(landlord_net_kobo), 0)::bigint AS net_kobo
         FROM payment_transactions
         WHERE landlord_id = $1 AND LOWER(status) IN ('success', 'successful')`,
        [landlordId]
      );
      kpis.rentReceivedGrossKobo = Number(moneyRows[0]?.gross_kobo || 0);
      kpis.platformFeesKobo = Number(moneyRows[0]?.fee_kobo || 0);
      kpis.rentReceivedNetKobo = Number(moneyRows[0]?.net_kobo || 0);

      const { rows: seriesRows } = await pool.query(
        chartView === "rent_earned"
          ? `SELECT TO_CHAR(DATE_TRUNC('month', due_date), 'YYYY-MM') AS month,
                    COALESCE(SUM(amount_kobo), 0)::bigint AS gross_kobo
             FROM rent_invoices
             WHERE landlord_id = $1 AND LOWER(status) <> 'void' AND due_date IS NOT NULL
             GROUP BY 1 ORDER BY 1 DESC LIMIT 6`
          : `SELECT TO_CHAR(DATE_TRUNC('month', COALESCE(verified_at, created_at)), 'YYYY-MM') AS month,
                    COALESCE(SUM(amount_kobo), 0)::bigint AS gross_kobo,
                    COALESCE(SUM(landlord_net_kobo), 0)::bigint AS net_kobo
             FROM payment_transactions
             WHERE landlord_id = $1 AND LOWER(status) IN ('success', 'successful')
             GROUP BY 1 ORDER BY 1 DESC LIMIT 6`,
        [landlordId]
      );
      chartSeries = seriesRows.reverse().map((r) => ({
        month: r.month,
        grossKobo: Number(r.gross_kobo || 0),
        netKobo: Number(r.net_kobo ?? r.gross_kobo ?? 0),
      }));
    }

    const { rows: attention } = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM property_applications pa JOIN properties p ON p.id = pa.property_id
          WHERE p.landlord_id = $1 AND LOWER(COALESCE(pa.status,'')) IN ('pending','submitted','under_review')) AS pending_applications,
         (SELECT COUNT(*)::int FROM maintenance_requests m JOIN properties p ON p.id = m.property_id
          WHERE p.landlord_id = $1 AND LOWER(COALESCE(m.status,'')) NOT IN ('closed','resolved')) AS open_maintenance,
         (SELECT COUNT(*)::int FROM rent_invoices
          WHERE landlord_id = $1 AND LOWER(COALESCE(status,'')) = 'overdue') AS overdue_invoices`,
      [landlordId]
    );

    res.json({
      kpis,
      chartView,
      chartSeries,
      needsAttention: attention[0] || { pending_applications: 0, open_maintenance: 0, overdue_invoices: 0 },
      propertyCards: propRows.slice(0, 6),
    });
  })
);

router.get(
  "/dashboard/tenant",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    const { rows: balRows } = await pool.query(
      `SELECT COALESCE(SUM(amount_kobo), 0)::bigint AS balance_kobo
       FROM rent_invoices
       WHERE tenant_id = $1 AND LOWER(COALESCE(status,'')) IN ('sent','pending','unpaid','overdue')`,
      [req.user.id]
    );
    const { rows: nextDueRows } = await pool.query(
      `SELECT id, invoice_number AS "invoiceNumber", amount_kobo AS "amountKobo", due_date AS "dueDate", status
       FROM rent_invoices
       WHERE tenant_id = $1 AND LOWER(COALESCE(status,'')) IN ('sent','pending','unpaid','overdue')
       ORDER BY due_date ASC NULLS LAST LIMIT 1`,
      [req.user.id]
    );
    const { rows: leaseRows } = await pool.query(
      `SELECT l.id, l.property_id AS "propertyId", p.title AS "propertyTitle",
              l.start_date AS "startDate", l.end_date AS "endDate", l.status
       FROM leases l
       LEFT JOIN properties p ON p.id = l.property_id
       WHERE l.tenant_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.created_at DESC LIMIT 1`,
      [req.user.id]
    );
    const activeTenancy = leaseRows[0] || null;
    let leaseProgressPct = 0;
    let daysLeft = null;
    if (activeTenancy?.startDate && activeTenancy?.endDate) {
      const start = new Date(activeTenancy.startDate).getTime();
      const end = new Date(activeTenancy.endDate).getTime();
      const now = Date.now();
      if (end > start) {
        leaseProgressPct = Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
        daysLeft = Math.max(0, Math.ceil((end - now) / 86400000));
      }
    }
    const { rows: recentPayments } = await pool.query(
      `SELECT id, reference, amount_kobo AS "amountKobo", status, verified_at AS "paidAt", created_at AS "createdAt"
       FROM payment_transactions
       WHERE tenant_id = $1
       ORDER BY created_at DESC LIMIT 5`,
      [req.user.id]
    );

    res.json({
      balanceKobo: Number(balRows[0]?.balance_kobo || 0),
      nextRentDue: nextDueRows[0] ? { ...nextDueRows[0], amountKobo: Number(nextDueRows[0].amountKobo || 0) } : null,
      activeTenancy,
      leaseProgressPct,
      daysLeft,
      recentPayments: recentPayments.map((p) => ({ ...p, amountKobo: Number(p.amountKobo || 0) })),
    });
  })
);

export default router;
