import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { optionalAuth, requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { saveValidatedFile } from "../services/storageService.js";

const router = express.Router();

const altIdSchema = z.object({
  documentType: z.string().min(1).default("Passport"),
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  reason: z.string().optional(),
  fullName: z.string().optional(),
});

const handleAlternativeId = asyncHandler(async (req, res) => {
  const { documentType, fileBase64, fileName, reason, fullName } = req.body;

  let storageKey = fileName || "uploaded-id-pending";
  if (fileBase64) {
    const saved = saveValidatedFile({ base64Data: fileBase64, folder: "verifications" });
    storageKey = saved.storageKey;
  }

  const userId = req.user?.id || null;
  const created = await withTransaction(async (tx) => {
    const { rows } = await tx.query(
      `INSERT INTO verification_requests (user_id, type, document_type, document_url, requested_name, reason, status)
       VALUES ($1, 'alternative_id', $2, $3, $4, $5, 'pending')
       RETURNING id, user_id, type, document_type, status, submitted_at`,
      [userId, documentType, storageKey, fullName || null, reason || null]
    );
    if (userId) {
      await tx.query(
        `UPDATE users SET id_verification_status = 'pending' WHERE id = $1`,
        [userId]
      );
    }
    return rows[0];
  });

  res.status(201).json({
    id: created.id,
    status: "pending",
    type: created.type,
    documentType: created.document_type,
    submittedAt: created.submitted_at,
  });
});

router.post("/alternative-id", requireAuth, validate({ body: altIdSchema }), handleAlternativeId);
router.post("/request", optionalAuth, validate({ body: altIdSchema }), handleAlternativeId);

export default router;

