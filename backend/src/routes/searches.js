import express from "express";
import { z } from "zod";
import { pool } from "../db/db.js";
import { requireAuth, requireRole } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();
router.use(requireAuth, requireRole("tenant"));

const createSearchSchema = z.object({
  name: z.string().min(1).max(120),
  filters: z.record(z.any()).default({}),
  alertsEnabled: z.boolean().default(true),
  channels: z.array(z.enum(["in_app", "email", "sms", "whatsapp"])).default(["in_app"]),
  frequency: z.enum(["instant", "daily"]).default("daily"),
});

const updateSearchSchema = createSearchSchema.partial().extend({
  paused: z.boolean().optional(),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, name, filters, alerts_enabled, channels, frequency, paused_at, pause_reason, last_active_at, created_at
       FROM saved_searches
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  })
);

router.post(
  "/",
  validate({ body: createSearchSchema }),
  asyncHandler(async (req, res) => {
    const { rows: cntRows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM saved_searches WHERE user_id = $1`,
      [req.user.id]
    );
    if (cntRows[0].n >= 10) {
      return res.status(400).json({ error: "Maximum of 10 saved searches allowed per tenant." });
    }
    const { name, filters, alertsEnabled, channels, frequency } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO saved_searches (user_id, name, filters, alerts_enabled, channels, frequency, action_token, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, gen_random_uuid()::text, NOW())
       RETURNING id, name, filters, alerts_enabled, channels, frequency, paused_at, created_at`,
      [req.user.id, name, JSON.stringify(filters), alertsEnabled, channels, frequency]
    );
    res.status(201).json(rows[0]);
  })
);

router.patch(
  "/:id",
  validate({ body: updateSearchSchema }),
  asyncHandler(async (req, res) => {
    const { name, filters, alertsEnabled, channels, frequency, paused } = req.body;
    const { rows } = await pool.query(
      `UPDATE saved_searches
       SET name = COALESCE($1, name),
           filters = COALESCE($2, filters),
           alerts_enabled = COALESCE($3, alerts_enabled),
           channels = COALESCE($4, channels),
           frequency = COALESCE($5, frequency),
           paused_at = CASE WHEN $6::boolean IS TRUE THEN NOW() WHEN $6::boolean IS FALSE THEN NULL ELSE paused_at END,
           last_active_at = NOW(),
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8
       RETURNING *`,
      [
        name ?? null,
        filters ? JSON.stringify(filters) : null,
        alertsEnabled ?? null,
        channels ?? null,
        frequency ?? null,
        paused ?? null,
        req.params.id,
        req.user.id,
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Saved search not found." });
    res.json(rows[0]);
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query(
      `DELETE FROM saved_searches WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: "Saved search not found." });
    res.json({ ok: true });
  })
);

export default router;

