import express from "express";
import { z } from "zod";
import { getConversations, getMessages, sendMessage, deleteConversation } from "../controllers/chatController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { sendMessageSchema } from "../utils/validationSchemas.js";
import { requireAuth, requireRole } from "../middlewares/authMiddleware.js";
import { pool } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { emitUserEvent } from "./events.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";
import { createSignedFileToken, saveValidatedFile } from "../services/storageService.js";

const router = express.Router();
const partnerIdParamSchema = z.object({ partnerId: z.string().min(1) });

function withAttachmentUrl(row) {
  if (!row) return row;
  if (!row.attachment_storage_key) return row;
  return {
    ...row,
    attachment_url: `/api/files/signed/${createSignedFileToken(row.attachment_storage_key, 3600)}`,
  };
}

router.use(requireAuth);

router.get("/conversations", getConversations);

// Genuine chat attachment upload (validates magic bytes & max 10MB, stores in backend storage)
router.post(
  "/attachments",
  validate({
    body: z.object({
      fileBase64: z.string().min(10),
      fileName: z.string().min(1).max(255),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { fileBase64, fileName } = req.body;
    const saved = saveValidatedFile({
      base64Data: fileBase64,
      maxBytes: 10 * 1024 * 1024,
      folder: "chat",
    });
    res.status(201).json({
      storageKey: saved.storageKey,
      signedUrl: `/api/files/signed/${createSignedFileToken(saved.storageKey, 3600)}`,
      fileName: String(fileName).trim(),
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      sha256: saved.sha256,
    });
  })
);

// Polling fallback (?since=ISO)
router.get(
  "/poll",
  asyncHandler(async (req, res) => {
    const since = req.query.since ? new Date(String(req.query.since)) : new Date(Date.now() - 60000);
    const { rows } = await pool.query(
      `SELECT * FROM chat_messages
       WHERE (receiver_id = $1 OR sender_id = $1)
         AND created_at > $2
         AND (is_manager_private = FALSE OR sender_id = $1 OR receiver_id = $1 OR landlord_added_at IS NOT NULL)
       ORDER BY created_at ASC`,
      [req.user.id, since]
    );
    res.json(rows.map(withAttachmentUrl));
  })
);

// Private manager-tenant messages: if sender/receiver is manager & tenant, mark is_manager_private=true
router.post(
  "/",
  validate({ body: sendMessageSchema }),
  asyncHandler(async (req, res, next) => {
    const { receiverId, attachmentStorageKey, attachmentName, attachmentMime, attachmentSizeBytes } = req.body;
    const textBody = (req.body.message || "").trim() || (attachmentName ? `Attachment: ${attachmentName}` : "");
    req.body.message = textBody;
    const { rows: uRows } = await pool.query(`SELECT primary_role FROM users WHERE id = $1`, [receiverId]);
    const recRole = uRows[0]?.primary_role;
    const isMgrTenant =
      (req.user.role === "manager" && recRole === "tenant") ||
      (req.user.role === "tenant" && recRole === "manager");

    emitUserEvent(receiverId, "chat:message", { from: req.user.id, message: textBody });

    const targetLink = recRole === "tenant" ? "/dashboard/tenant/chat" : recRole === "manager" ? "/dashboard/manager/chat" : "/dashboard/landlord/chat";
    await dispatchNotification({
      userId: receiverId,
      type: "chat_message",
      eventType: "chat_message",
      kind: "update",
      category: "chat",
      title: `New message from ${req.user.name || "User"}`,
      body: textBody.slice(0, 120),
      link: targetLink,
      entityType: "chat",
      entityId: req.user.id,
    }).catch(() => {});

    if (isMgrTenant) {
      const { rows } = await pool.query(
        `INSERT INTO chat_messages (
           id, sender_id, receiver_id, property_id, message, is_manager_private,
           attachment_storage_key, attachment_name, attachment_mime, attachment_size_bytes, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, TRUE, $5, $6, $7, $8, NOW())
         RETURNING *`,
        [
          req.user.id,
          receiverId,
          req.body.propertyId || null,
          textBody,
          attachmentStorageKey || null,
          attachmentName || null,
          attachmentMime || null,
          attachmentSizeBytes || null,
        ]
      );
      return res.status(201).json(withAttachmentUrl(rows[0]));
    }
    return sendMessage(req, res, next);
  })
);

// Enforce that landlords CANNOT read private manager-tenant threads unless landlord_added_at IS NOT NULL
router.get(
  "/thread/:userA/:userB",
  asyncHandler(async (req, res) => {
    const { userA, userB } = req.params;
    const isParticipant = String(req.user.id) === String(userA) || String(req.user.id) === String(userB);
    if (!isParticipant) {
      if (req.user.role === "landlord") {
        const { rows: added } = await pool.query(
          `SELECT * FROM chat_messages
           WHERE ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))
             AND landlord_added_at IS NOT NULL
           ORDER BY created_at ASC`,
          [userA, userB]
        );
        if (added.length > 0) {
          return res.json(added.map(withAttachmentUrl));
        }
      }
      return res.status(403).json({ error: "Forbidden: Private manager-tenant messages cannot be read by landlords." });
    }
    const { rows } = await pool.query(
      `SELECT * FROM chat_messages
       WHERE ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))
       ORDER BY created_at ASC`,
      [userA, userB]
    );
    res.json(rows.map(withAttachmentUrl));
  })
);

router.post(
  "/:partnerId/add-landlord",
  requireRole("tenant"),
  validate({ params: partnerIdParamSchema }),
  asyncHandler(async (req, res) => {
    await pool.query(
      `UPDATE chat_messages SET landlord_added_at = NOW()
       WHERE ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))
         AND is_manager_private = TRUE AND landlord_added_at IS NULL`,
      [req.user.id, req.params.partnerId]
    );
    res.json({ ok: true });
  })
);

router.post(
  "/:partnerId/mute",
  validate({ params: partnerIdParamSchema }),
  asyncHandler(async (req, res) => {
    await pool.query(
      `UPDATE chat_messages SET muted_by = array_append(muted_by, $1::uuid)
       WHERE ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))
         AND NOT ($1::uuid = ANY(muted_by))`,
      [req.user.id, req.params.partnerId]
    );
    res.json({ ok: true });
  })
);

router.post(
  "/:partnerId/report",
  validate({ params: partnerIdParamSchema }),
  asyncHandler(async (req, res) => {
    await pool.query(
      `UPDATE chat_messages SET reported_by = $1
       WHERE ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))`,
      [req.user.id, req.params.partnerId]
    );
    res.json({ ok: true });
  })
);

router.get("/:partnerId", validate({ params: partnerIdParamSchema }), getMessages);
router.delete("/:partnerId", validate({ params: partnerIdParamSchema }), deleteConversation);

export default router;
