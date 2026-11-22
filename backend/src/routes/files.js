import express from "express";
import { z } from "zod";
import { pool } from "../db/db.js";
import { requireAuth } from "../middlewares/authMiddleware.js";
import { idempotencyMiddleware } from "../middlewares/idempotencyMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  PURPOSE_CONFIG,
  createSignedFileToken,
  saveValidatedFile,
} from "../services/storageService.js";
import { audit } from "../utils/audit.js";

const router = express.Router();

const uploadSchema = z.object({
  purpose: z.string().min(1).default("documents"),
  fileBase64: z.string().min(10),
  fileName: z.string().max(255).optional(),
});

// POST /api/files — upload with purpose, size, magic-byte & virus-scan checks
router.post(
  "/",
  requireAuth,
  idempotencyMiddleware,
  validate({ body: uploadSchema }),
  asyncHandler(async (req, res) => {
    const purpose = String(req.body.purpose || "documents").toLowerCase();
    if (!PURPOSE_CONFIG[purpose]) {
      return res.status(422).json({
        error: { code: "VALIDATION_ERROR", message: `Unsupported file purpose "${purpose}".`, details: { purpose } },
        code: "VALIDATION_ERROR",
      });
    }

    const saved = saveValidatedFile({
      base64Data: req.body.fileBase64,
      purpose,
    });

    const { rows } = await pool.query(
      `INSERT INTO files (
         id, owner_id, purpose, mime, size, size_bytes, storage_key,
         original_name, sha256, visibility, scan_status, created_at
       )
       VALUES (gen_random_uuid(), $1, $2, $3, $4::int, $4::bigint, $5, $6, $7, $8, 'clean', NOW())
       RETURNING id, owner_id AS "ownerId", purpose, storage_key AS "storageKey",
                 original_name AS "originalName", mime, size_bytes AS "sizeBytes",
                 sha256, visibility, scan_status AS "scanStatus", created_at AS "createdAt"`,
      [
        req.user.id,
        saved.purpose,
        saved.mimeType,
        saved.sizeBytes,
        saved.storageKey,
        req.body.fileName || null,
        saved.sha256,
        saved.visibility,
      ]
    );

    const fileRow = rows[0];
    const url =
      fileRow.visibility === "public"
        ? `/uploads/${fileRow.storageKey}`
        : `/api/files/signed/${createSignedFileToken(fileRow.storageKey, 300, {
            userId: req.user.id,
            fileId: fileRow.id,
          })}`;

    res.status(201).json({
      ...fileRow,
      sizeBytes: Number(fileRow.sizeBytes),
      url,
    });
  })
);

// GET /api/files/:id/signed-url — access-checked short-lived URL bound to requester
router.get(
  "/:id/signed-url",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, owner_id, purpose, storage_key, visibility, deleted_at
       FROM files
       WHERE id = $1 AND deleted_at IS NULL`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "File not found.", details: {} },
        code: "NOT_FOUND",
      });
    }
    const f = rows[0];
    const isOwner = String(f.owner_id) === String(req.user.id);
    const isAdmin = req.user.role === "admin";

    // Strict visibility check: id-documents are admin-only (or uploader); private files require owner/admin
    if (f.purpose === "id-documents") {
      if (!isAdmin && !isOwner) {
        return res.status(404).json({
          error: { code: "NOT_FOUND", message: "File not found.", details: {} },
          code: "NOT_FOUND",
        });
      }
      if (isAdmin) {
        await audit.record(pool, {
          actorId: req.user.id,
          actorRole: "admin",
          action: "ADMIN_VIEWED_ID_DOCUMENT",
          entity: "file",
          entityId: f.id,
          ip: req.ip,
        });
      }
    } else if (f.visibility === "private" && !isOwner && !isAdmin) {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "File not found.", details: {} },
        code: "NOT_FOUND",
      });
    }

    const token = createSignedFileToken(f.storage_key, 300, {
      userId: req.user.id,
      fileId: f.id,
    });
    res.json({
      fileId: f.id,
      signedUrl: `/api/files/signed/${token}`,
      expiresInSeconds: 300,
    });
  })
);

// DELETE /api/files/:id — soft delete (never financial records or signed leases)
router.delete(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, owner_id, purpose, deleted_at FROM files WHERE id = $1 AND deleted_at IS NULL`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "File not found.", details: {} },
        code: "NOT_FOUND",
      });
    }
    const f = rows[0];
    if (String(f.owner_id) !== String(req.user.id) && req.user.role !== "admin") {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "File not found.", details: {} },
        code: "NOT_FOUND",
      });
    }
    if (["receipts", "leases", "invoices"].includes(String(f.purpose || "").toLowerCase())) {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Financial records and signed legal documents cannot be deleted.", details: {} },
        code: "FORBIDDEN",
      });
    }
    await pool.query(
      `UPDATE files SET deleted_at = NOW(), deleted_by = $2, delete_reason = $3 WHERE id = $1`,
      [f.id, req.user.id, req.body?.reason || "user_deleted"]
    );
    res.json({ ok: true, id: f.id, softDeleted: true });
  })
);

export default router;
