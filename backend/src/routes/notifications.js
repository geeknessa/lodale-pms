import express from "express";
import { z } from "zod";
import { getNotifications, markAsRead, createNotification, deleteNotification } from "../controllers/notificationController.js";
import { requireAuth, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createNotificationSchema, idParamSchema } from "../utils/validationSchemas.js";
import { pool } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { dispatchNotification, inferCategoryFromType } from "../services/notificationDispatcher.js";

const router = express.Router();
router.use(requireAuth);

const ROLE_ROUTE_BY_CATEGORY = {
  tenant: {
    search: "/dashboard/tenant/search",
    applications: "/dashboard/tenant/applications",
    documents: "/dashboard/tenant/documents",
    maintenance: "/dashboard/tenant/maintenance",
    chat: "/dashboard/tenant/chat",
    finance: "/dashboard/tenant/receipts",
    payments: "/dashboard/tenant/receipts",
    profile: "/dashboard/tenant/profile",
    reviews: "/dashboard/tenant/profile",
  },
  landlord: {
    listings: "/dashboard/landlord/properties",
    applications: "/dashboard/landlord/applications",
    documents: "/dashboard/landlord/documents",
    maintenance: "/dashboard/landlord/maintenance",
    finance: "/dashboard/landlord/finance/receipts",
    payments: "/dashboard/landlord/finance/receipts",
    managers: "/dashboard/landlord/managers",
    chat: "/dashboard/landlord/chat",
    profile: "/dashboard/landlord/profile",
    reviews: "/dashboard/landlord/profile",
  },
  manager: {
    listings: "/dashboard/manager/properties",
    applications: "/dashboard/manager/applications",
    documents: "/dashboard/manager/documents",
    maintenance: "/dashboard/manager/maintenance",
    finance: "/dashboard/manager/finance/receipts",
    payments: "/dashboard/manager/finance/receipts",
    chat: "/dashboard/manager/chat",
  },
  admin: {
    users: "/admin/users",
    listings: "/admin/listings",
    reviews: "/admin/reviews",
    support: "/admin/support",
    finance: "/admin/payments",
    payments: "/admin/payments",
  },
};

const getUnreadCountsHandler = asyncHandler(async (req, res) => {
  const role = String(req.user.role || req.user.primary_role || "tenant").toLowerCase();
  const actingFor = role === "manager" && (req.scope?.landlordId || req.headers["x-acting-for"])
    ? String(req.scope?.landlordId || req.headers["x-acting-for"]).trim()
    : null;
  const params = actingFor ? [req.user.id, actingFor] : [req.user.id];
  const { rows } = await pool.query(
    `SELECT id, type, event_type, kind, category, link, is_read, seen_at, resolved_at
     FROM notifications
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND resolved_at IS NULL
       AND is_read = FALSE
       AND (snoozed_until IS NULL OR snoozed_until <= NOW())
       AND (kind = 'action' OR seen_at IS NULL)
       ${actingFor ? "AND (landlord_id IS NULL OR landlord_id::text = $2)" : ""}`,
    params
  );

  const byCategory = {};
  const byRoute = {};
  let totalUnread = 0;
  let totalAction = 0;
  const routeMap = ROLE_ROUTE_BY_CATEGORY[role] || {};

  for (const n of rows) {
    const cat = n.category || inferCategoryFromType(n.type || n.event_type, n.link);
    const isAction = n.kind === "action";
    const isUnseen = !n.seen_at && !n.is_read;

    if (!byCategory[cat]) {
      byCategory[cat] = { count: 0, actionCount: 0, updateCount: 0, hasUnseen: false };
    }
    byCategory[cat].count += 1;
    if (isAction) {
      byCategory[cat].actionCount += 1;
      totalAction += 1;
    } else {
      byCategory[cat].updateCount += 1;
    }
    if (isUnseen) {
      byCategory[cat].hasUnseen = true;
      totalUnread += 1;
    }

    const route = routeMap[cat];
    if (route) {
      byRoute[route] = { ...byCategory[cat] };
    }
  }

  if (role === "admin") {
    const { rows: flagged } = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM properties WHERE deleted_at IS NULL AND LOWER(COALESCE(status,'')) IN ('pending_review', 'in_review', 'flagged', 'pending')`
    );
    if (flagged[0]?.cnt > 0) {
      const cur = byRoute["/admin/listings"] || { count: 0, actionCount: 0, updateCount: 0, hasUnseen: true };
      byRoute["/admin/listings"] = {
        ...cur,
        count: Math.max(cur.count, flagged[0].cnt),
        actionCount: Math.max(cur.actionCount, flagged[0].cnt),
      };
    }
  }

  res.json({
    role,
    total: rows.length,
    totalUnread,
    totalAction,
    byCategory,
    byRoute,
  });
});

router.get("/unread-counts", resolveScope, getUnreadCountsHandler);
router.get("/indicators", resolveScope, getUnreadCountsHandler);

const seenSchema = z.object({
  category: z.string().optional(),
  route: z.string().optional(),
});

const markSeenHandler = asyncHandler(async (req, res) => {
  const role = String(req.user.role || req.user.primary_role || "tenant").toLowerCase();
  let category = req.body.category || null;
  if (!category && req.body.route) {
    const routeMap = ROLE_ROUTE_BY_CATEGORY[role] || {};
    const entry = Object.entries(routeMap).find(([, r]) => req.body.route.startsWith(r));
    if (entry) category = entry[0];
  }

  if (category) {
    await pool.query(
      `UPDATE notifications
       SET seen_at = COALESCE(seen_at, NOW()),
           is_read = CASE WHEN kind <> 'action' THEN TRUE ELSE is_read END,
           read_at = CASE WHEN kind <> 'action' THEN COALESCE(read_at, NOW()) ELSE read_at END,
           resolved_at = CASE WHEN kind <> 'action' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND resolved_at IS NULL
         AND (category = $2 OR LOWER(COALESCE(type, '')) LIKE '%' || $2 || '%')`,
      [req.user.id, category]
    );
  } else if (!req.body.route) {
    await pool.query(
      `UPDATE notifications
       SET seen_at = COALESCE(seen_at, NOW()),
           is_read = CASE WHEN kind <> 'action' THEN TRUE ELSE is_read END,
           read_at = CASE WHEN kind <> 'action' THEN COALESCE(read_at, NOW()) ELSE read_at END,
           resolved_at = CASE WHEN kind <> 'action' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END
       WHERE user_id = $1 AND deleted_at IS NULL AND resolved_at IS NULL`,
      [req.user.id]
    );
  }

  res.json({ ok: true, category });
});

router.post("/seen", validate({ body: seenSchema }), markSeenHandler);
router.patch("/seen", validate({ body: seenSchema }), markSeenHandler);

router.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    const role = String(req.user.role || req.user.primary_role || "").toLowerCase();
    const actingFor = role === "manager" && req.headers["x-acting-for"] ? String(req.headers["x-acting-for"]).trim() : null;
    const params = actingFor ? [req.user.id, actingFor] : [req.user.id];
    await pool.query(
      `UPDATE notifications
       SET is_read = TRUE,
           read_at = COALESCE(read_at, NOW()),
           seen_at = COALESCE(seen_at, NOW()),
           resolved_at = COALESCE(resolved_at, NOW())
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND (is_read = FALSE OR resolved_at IS NULL)
         ${actingFor ? "AND (landlord_id IS NULL OR landlord_id::text = $2)" : ""}`,
      params
    );
    res.json({ ok: true });
  })
);

router.post(
  "/entity-read",
  validate({
    body: z.object({
      entityType: z.string().min(1),
      entityId: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { entityType, entityId } = req.body;
    const { rowCount } = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE,
           read_at = COALESCE(read_at, NOW()),
           seen_at = COALESCE(seen_at, NOW()),
           resolved_at = COALESCE(resolved_at, NOW())
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND (is_read = FALSE OR resolved_at IS NULL)
         AND (
           (LOWER(COALESCE(entity_type, '')) = LOWER($2) AND entity_id::text = $3)
           OR (LOWER(COALESCE(reference_type, '')) = LOWER($2) AND reference_id::text = $3)
         )`,
      [req.user.id, String(entityType), String(entityId)]
    );
    res.json({ ok: true, updated: rowCount });
  })
);

router.get(
  "/preferences",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [req.user.id]);
    res.json(
      rows[0] || {
        user_id: req.user.id,
        channels: { in_app: true, email: true, sms: false, whatsapp: false },
        events: {},
        quiet_hours_start: "21:00",
        quiet_hours_end: "07:00",
        chat_digest: true,
        sound: true,
      }
    );
  })
);

router.put(
  "/preferences",
  validate({
    body: z.object({
      channels: z.record(z.boolean()).optional(),
      events: z.record(z.boolean()).optional(),
      quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      chatDigest: z.boolean().optional(),
      sound: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { channels, events, quietHoursStart, quietHoursEnd, chatDigest, sound } = req.body;
    const safeChannels = channels ? { ...channels, in_app: true } : null;
    const { rows } = await pool.query(
      `INSERT INTO notification_preferences (
         user_id, channels, events, quiet_hours_start, quiet_hours_end, chat_digest, sound, updated_at
       )
       VALUES (
         $1,
         COALESCE($2::jsonb, '{"in_app":true,"email":true,"sms":false,"whatsapp":false}'::jsonb),
         COALESCE($3::jsonb, '{}'::jsonb),
         COALESCE($4, '21:00'),
         COALESCE($5, '07:00'),
         COALESCE($6, TRUE),
         COALESCE($7, TRUE),
         NOW()
       )
       ON CONFLICT (user_id) DO UPDATE
       SET channels = COALESCE($2::jsonb, notification_preferences.channels),
           events = COALESCE($3::jsonb, notification_preferences.events),
           quiet_hours_start = COALESCE($4, notification_preferences.quiet_hours_start),
           quiet_hours_end = COALESCE($5, notification_preferences.quiet_hours_end),
           chat_digest = COALESCE($6, notification_preferences.chat_digest),
           sound = COALESCE($7, notification_preferences.sound),
           updated_at = NOW()
       RETURNING *`,
      [
        req.user.id,
        safeChannels ? JSON.stringify(safeChannels) : null,
        events ? JSON.stringify(events) : null,
        quietHoursStart || null,
        quietHoursEnd || null,
        chatDigest ?? null,
        sound ?? null,
      ]
    );
    res.json(rows[0]);
  })
);

router.get(
  "/snooze",
  requireRole("landlord", "manager"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, title, category, snoozed_until AS "snoozedUntil"
       FROM notifications
       WHERE user_id = $1 AND deleted_at IS NULL AND snoozed_until > NOW()
       ORDER BY snoozed_until ASC`,
      [req.user.id]
    );
    res.json({ items: rows, nextCursor: null, total: rows.length });
  })
);

router.post(
  "/snooze",
  requireRole("landlord", "manager"),
  validate({
    body: z.object({
      notificationId: z.string().uuid().optional(),
      category: z.string().optional(),
      hours: z.number().int().positive().max(168).default(24),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { notificationId, category, hours } = req.body;
    if (notificationId) {
      const { rows } = await pool.query(
        `UPDATE notifications SET snoozed_until = NOW() + ($1 || ' hours')::interval
         WHERE id = $2 AND user_id = $3 RETURNING id, snoozed_until AS "snoozedUntil"`,
        [String(hours), notificationId, req.user.id]
      );
      if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Notification not found.", details: {} } });
      return res.json({ ok: true, ...rows[0] });
    }
    if (category) {
      const { rowCount } = await pool.query(
        `UPDATE notifications SET snoozed_until = NOW() + ($1 || ' hours')::interval
         WHERE user_id = $2 AND category = $3 AND resolved_at IS NULL`,
        [String(hours), req.user.id, category]
      );
      return res.json({ ok: true, snoozedCount: rowCount });
    }
    return res.status(422).json({ error: { code: "VALIDATION_ERROR", message: "Provide notificationId or category.", details: {} } });
  })
);

router.post(
  "/test",
  asyncHandler(async (req, res) => {
    const { rows: pRows } = await pool.query(`SELECT channels FROM notification_preferences WHERE user_id = $1`, [req.user.id]);
    const chMap = pRows[0]?.channels || { in_app: true, email: true, sms: false, whatsapp: false };
    const enabled = ["in_app", "email", "sms", "whatsapp"].filter((ch) => ch === "in_app" || chMap[ch] === true);
    const result = await dispatchNotification({
      userId: req.user.id,
      actorId: req.user.id,
      allowSelf: true,
      type: "test_notification",
      eventKey: "test_notification",
      kind: "update",
      category: "system",
      priority: "urgent",
      title: "Lodale test notification",
      body: "Your enabled Lodale notification channels are working.",
      channels: enabled,
    });
    res.json({ ok: true, channels: enabled, result });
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

router.post("/:id/read", validate({ params: idParamSchema }), markAsRead);
router.get("/", getNotifications);
router.patch("/:id/read", validate({ params: idParamSchema }), markAsRead);
router.delete("/:id", validate({ params: idParamSchema }), deleteNotification);
router.post("/", validate({ body: createNotificationSchema }), createNotification);

export default router;
