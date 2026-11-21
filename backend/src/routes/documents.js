import express from "express";
import { z } from "zod";
import { pool } from "../db/db.js";
import { requireAuth, requirePermission, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createSignedFileToken, saveValidatedFile } from "../services/storageService.js";

const router = express.Router();
router.use(requireAuth, resolveScope);

const createDocSchema = z.object({
  name: z.string().min(1).max(255),
  category: z.string().default("general"),
  propertyId: z.string().uuid().optional().nullable(),
  leaseId: z.string().uuid().optional().nullable(),
  fileBase64: z.string().optional(),
  sharedWithTenant: z.boolean().default(false),
  reuseInApplications: z.boolean().default(false),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = req.scope?.landlordId || req.user.id;
    const { rows } = await pool.query(
      `SELECT d.* FROM documents d
       WHERE d.deleted_at IS NULL
         AND (
           d.owner_id = $1
           OR (d.shared_with_tenant = TRUE AND EXISTS (
             SELECT 1 FROM leases l WHERE l.id = d.lease_id AND l.tenant_id = $2 AND l.deleted_at IS NULL
           ))
         )
       ORDER BY d.created_at DESC`,
      [ownerId, req.user.id]
    );
    const enriched = rows.map((r) => ({
      ...r,
      signedUrl: `/api/files/signed/${createSignedFileToken(r.storage_key)}`,
    }));
    res.json(enriched);
  })
);

router.post(
  "/",
  validate({ body: createDocSchema }),
  asyncHandler(async (req, res) => {
    const { name, category, propertyId, leaseId, fileBase64, sharedWithTenant, reuseInApplications } = req.body;
    let storageKey = `placeholder/${name}`;
    let mimeType = "application/pdf";
    let sizeBytes = 0;

    if (fileBase64) {
      const saved = saveValidatedFile({ base64Data: fileBase64, folder: "documents" });
      storageKey = saved.storageKey;
      mimeType = saved.mimeType;
      sizeBytes = saved.sizeBytes;
    }

    const ownerId = req.scope?.landlordId || req.user.id;
    const { rows } = await pool.query(
      `INSERT INTO documents (owner_id, property_id, lease_id, name, category, mime_type, size_bytes, storage_key, shared_with_tenant, reuse_in_applications)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [ownerId, propertyId || null, leaseId || null, name, category, mimeType, sizeBytes, storageKey, sharedWithTenant, reuseInApplications]
    );
    res.status(201).json(rows[0]);
  })
);

router.patch(
  "/:id",
  requirePermission("edit_properties"),
  asyncHandler(async (req, res) => {
    const ownerId = req.scope?.landlordId || req.user.id;
    const { name, sharedWithTenant, reuseInApplications } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE documents
       SET name = COALESCE($1, name),
           shared_with_tenant = COALESCE($2, shared_with_tenant),
           reuse_in_applications = COALESCE($3, reuse_in_applications),
           updated_at = NOW()
       WHERE id = $4 AND owner_id = $5 AND deleted_at IS NULL
       RETURNING *`,
      [name ?? null, sharedWithTenant ?? null, reuseInApplications ?? null, req.params.id, ownerId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Document not found." });
    res.json(rows[0]);
  })
);

router.delete(
  "/:id",
  requirePermission("edit_properties"),
  asyncHandler(async (req, res) => {
    const ownerId = req.scope?.landlordId || req.user.id;
    const { rowCount } = await pool.query(
      `UPDATE documents SET deleted_at = NOW(), deleted_by = $1, delete_reason = $2
       WHERE id = $3 AND owner_id = $4 AND deleted_at IS NULL`,
      [req.user.id, req.body?.reason || "Deleted by owner", req.params.id, ownerId]
    );
    if (rowCount === 0) return res.status(404).json({ error: "Document not found." });
    res.json({ ok: true });
  })
);

export default router;

