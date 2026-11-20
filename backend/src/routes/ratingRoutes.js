import express from "express";
import { z } from "zod";
import { pool } from "../db/db.js";
import { requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

// Double-blind visibility: visible only if both sides rated that lease OR 14 days passed
router.get(
  "/user/:userId",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT r.*,
              EXISTS (
                SELECT 1 FROM ratings r2
                WHERE r2.lease_id = r.lease_id AND r2.rater_id <> r.rater_id
              ) AS counterpart_submitted
       FROM ratings r
       WHERE r.ratee_id = $1 AND r.is_hidden = FALSE
       ORDER BY r.created_at DESC`,
      [req.params.userId]
    );
    const fourteenDaysAgo = Date.now() - 14 * 86400000;
    const visible = rows.filter(
      (r) => r.counterpart_submitted || new Date(r.created_at).getTime() <= fourteenDaysAgo
    );
    const avg = visible.length
      ? Number((visible.reduce((s, r) => s + Number(r.rating || 0), 0) / visible.length).toFixed(1))
      : 0;
    res.json({ ratings: visible, averageRating: avg, count: visible.length });
  })
);

router.post(
  "/",
  requireAuth,
  validate({
    body: z.object({
      leaseId: z.string().uuid(),
      rateeId: z.string().uuid(),
      rating: z.number().int().min(1).max(5),
      comment: z.string().max(2000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { leaseId, rateeId, rating, comment } = req.body;
    const { rows: lRows } = await pool.query(
      `SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`,
      [leaseId]
    );
    if (lRows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = lRows[0];
    if (!["terminated", "ended", "expired", "completed"].includes(String(l.status || "").toLowerCase())) {
      return res.status(400).json({ error: "Reviews can only be submitted for ended leases." });
    }
    if (String(l.tenant_id) !== String(req.user.id) && String(l.landlord_id) !== String(req.user.id)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const ratingType = String(l.tenant_id) === String(req.user.id) ? "tenant_rates_landlord" : "landlord_rates_tenant";
    try {
      const { rows } = await pool.query(
        `INSERT INTO ratings (id, lease_id, rater_id, ratee_id, rating_type, rating, comment)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [leaseId, req.user.id, rateeId, ratingType, rating, comment || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "You have already submitted a review for this lease." });
      }
      throw err;
    }
  })
);

router.post(
  "/:id/reply",
  requireAuth,
  validate({ body: z.object({ replyText: z.string().min(1).max(1000) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE ratings
       SET reply_text = $1, replied_at = NOW()
       WHERE id = $2 AND ratee_id = $3 AND reply_text IS NULL
       RETURNING *`,
      [req.body.replyText, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Review not found or already replied." });
    res.json(rows[0]);
  })
);

router.post(
  "/:id/flag",
  requireAuth,
  validate({ body: z.object({ reason: z.string().min(3).max(500) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE ratings SET flagged_reason = $1, flagged_at = NOW() WHERE id = $2 RETURNING id, flagged_at`,
      [req.body.reason, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Review not found." });
    res.json(rows[0]);
  })
);

export default router;
