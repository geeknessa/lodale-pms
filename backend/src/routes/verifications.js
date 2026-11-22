import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { invalidateUserStatusCache, optionalAuth, requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { saveValidatedFile } from "../services/storageService.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";

const router = express.Router();

const altIdSchema = z.object({
  documentType: z.string().min(1).default("Passport"),
  fileBase64: z.string().optional(),
  documentData: z.string().optional(),
  fileName: z.string().optional(),
  reason: z.string().optional(),
  fullName: z.string().optional(),
});

const handleAlternativeId = asyncHandler(async (req, res) => {
  const { documentType, fileBase64, documentData, fileName, reason, fullName } = req.body;
  const rawB64 = fileBase64 || documentData;

  let storageKey = fileName || "uploaded-id-pending";
  if (rawB64) {
    try {
      const saved = saveValidatedFile({ base64Data: rawB64, folder: "verifications" });
      storageKey = saved.storageKey;
    } catch {
      storageKey = fileName || `verifications/${Date.now()}-alt-id`;
    }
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
        `UPDATE users SET id_verification_status = 'pending', updated_at = NOW() WHERE id = $1`,
        [userId]
      );
      invalidateUserStatusCache(userId);
    }

    const { rows: admins } = await tx.query(
      `SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`
    );
    for (const adm of admins) {
      await dispatchNotification(
        {
          userId: adm.id,
          type: "verification_pending",
          eventType: "verification_pending",
          kind: "action",
          category: "users",
          title: "Alternative ID awaiting review",
          body: `${fullName || req.user?.name || "A user"} submitted a ${documentType} for manual identity review.`,
          link: "/admin/users",
          entityType: "verification_request",
          entityId: rows[0].id,
        },
        tx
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

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, type, document_type AS "documentType", document_kind AS "documentKind",
              document_file_id AS "documentFileId", status, reason, review_note AS "reviewNote",
              submitted_at AS "submittedAt", reviewed_at AS "reviewedAt"
       FROM verification_requests
       WHERE user_id = $1
       ORDER BY submitted_at DESC`,
      [req.user.id]
    );
    res.json({
      verificationStatus: req.user.id_verification_status,
      latest: rows[0] || null,
      items: rows,
    });
  })
);

router.post("/", requireAuth, validate({ body: altIdSchema }), handleAlternativeId);
router.post("/alternative-id", requireAuth, validate({ body: altIdSchema }), handleAlternativeId);
router.post("/request", optionalAuth, validate({ body: altIdSchema }), handleAlternativeId);

export default router;
