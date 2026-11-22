import express from "express";
import { z } from "zod";
import { getNotifications, markAsRead, createNotification, deleteNotification } from "../controllers/notificationController.js";
import { requireAuth, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createNotificationSchema, idParamSchema } from "../utils/validationSchemas.js";
import { pool } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { inferCategoryFromType } from "../services/notificationDispatcher.js";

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
  },
  landlord: {
    listings: "/dashboard/landlord/properties",
    applications: "/dashboard/landlord/applications",
    documents: "/dashboard/landlord/documents",
    maintenance: "/dashboard/landlord/maintenance",
    finance: "/dashboard/landlord/finance/receipts",
    managers: "/dashboard/landlord/managers",
    chat: "/dashboard/landlord/chat",
  },
  manager: {
    listings: "/dashboard/manager/properties",
    applications: "/dashboard/manager/applications",
    documents: "/dashboard/manager/documents",
    maintenance: "/dashboard/manager/maintenance",
    finance: "/dashboard/manager/finance/receipts",
    chat: "/dashboard/manager/chat",
  },
  admin: {
    users: "/admin/users",
    listings: "/admin/listings",
    reviews: "/admin/reviews",
    support: "/admin/support",
    finance: "/admin/payments",
  },
};

router.get(
  "/indicators",
  resolveScope,
  asyncHandler(async (req, res) => {
    const role = String(req.user.role || req.user.primary_role || "tenant").toLowerCase();
    const { rows } = await pool.query(
      `SELECT id, type, event_type, kind, category, link, is_read, seen_at, resolved_at
       FROM notifications
       WHERE user_id = $1
         AND resolved_at IS NULL
         AND (snoozed_until IS NULL OR snoozed_until <= NOW())
         AND (kind = 'action' OR (is_read = FALSE AND seen_at IS NULL))`,
      [req.user.id]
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

    // For admin, also include live pending queue counts if no notification row was created yet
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
      totalUnread,
      totalAction,
      byCategory,
      byRoute,
    });
  })
);

router.patch(
  "/seen",
  validate({
    body: z.object({
      category: z.string().optional(),
      route: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const role = String(req.user.role || req.user.primary_role || "tenant").toLowerCase();
    let category = req.body.category || null;
    if (!category && req.body.route) {
      const routeMap = ROLE_ROUTE_BY_CATEGORY[role] || {};
      const entry = Object.entries(routeMap).find(([, r]) => req.body.route.startsWith(r));
      if (entry) category = entry[0];
    }

    if (category) {
      // Stop pulse for ALL items in this category; resolve/read UPDATE items immediately, keep ACTION items unresolved until completed
      await pool.query(
        `UPDATE notifications
         SET seen_at = COALESCE(seen_at, NOW()),
             is_read = CASE WHEN kind <> 'action' THEN TRUE ELSE is_read END,
             resolved_at = CASE WHEN kind <> 'action' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END
         WHERE user_id = $1
           AND resolved_at IS NULL
           AND (category = $2 OR LOWER(COALESCE(type, '')) LIKE '%' || $2 || '%')`,
        [req.user.id, category]
      );
    } else if (!req.body.route) {
      await pool.query(
        `UPDATE notifications
         SET seen_at = COALESCE(seen_at, NOW()),
             is_read = CASE WHEN kind <> 'action' THEN TRUE ELSE is_read END,
             resolved_at = CASE WHEN kind <> 'action' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END
         WHERE user_id = $1 AND resolved_at IS NULL`,
        [req.user.id]
      );
    }

    res.json({ ok: true, category });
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
