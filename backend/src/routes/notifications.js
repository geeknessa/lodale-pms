import express from "express";
import { z } from "zod";
import { getNotifications, markAsRead, createNotification, deleteNotification } from "../controllers/notificationController.js";
import { requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createNotificationSchema, idParamSchema } from "../utils/validationSchemas.js";
import { pool } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();
router.use(requireAuth);

router.get(
  "/preferences",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [req.user.id]);
    res.json(
      rows[0] || {
        user_id: req.user.id,
        channels: { in_app: true, email: true, sms: false, whatsapp: false },
        events: {},
      }
    );
  })
);

router.put(
  "/preferences",
  validate({ body: z.object({ channels: z.record(z.boolean()).optional(), events: z.record(z.boolean()).optional() }) }),
  asyncHandler(async (req, res) => {
    const { channels, events } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO notification_preferences (user_id, channels, events, updated_at)
       VALUES ($1, COALESCE($2, '{"in_app":true,"email":true,"sms":false,"whatsapp":false}'::jsonb), COALESCE($3, '{}'::jsonb), NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET channels = COALESCE($2, notification_preferences.channels),
           events = COALESCE($3, notification_preferences.events),
           updated_at = NOW()
       RETURNING *`,
      [req.user.id, channels ? JSON.stringify(channels) : null, events ? JSON.stringify(events) : null]
    );
    res.json(rows[0]);
  })
);

router.post(
  "/:id/snooze",
  validate({ params: idParamSchema, body: z.object({ hours: z.number().int().positive().max(168).default(24) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE notifications SET snoozed_until = NOW() + ($1 || ' hours')::interval WHERE id = $2 AND user_id = $3 RETURNING *`,
      [String(req.body.hours), req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Notification not found." });
    res.json(rows[0]);
  })
);

router.get("/", getNotifications);
router.patch("/:id/read", validate({ params: idParamSchema }), markAsRead);
router.delete("/:id", validate({ params: idParamSchema }), deleteNotification);
router.post("/", validate({ body: createNotificationSchema }), createNotification);

export default router;
