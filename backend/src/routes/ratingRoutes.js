import express from "express";
import { z } from "zod";
import { pool } from "../db/db.js";
import { optionalAuth, requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";

const router = express.Router();

// Double-blind visibility: visible only if both sides rated that lease OR 14 days passed.
// G8 privacy: Tenant reviews are NEVER public — only visible to the tenant themselves, admins,
// or landlords/managers who have received an application or active lease from that tenant.
router.get(
  "/user/:userId",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { rows: targetRows } = await pool.query(
      `SELECT id, primary_role FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [req.params.userId]
    );
    if (targetRows.length === 0) return res.status(404).json({ error: "User not found." });
    const targetRole = String(targetRows[0].primary_role || "").toLowerCase();

    if (targetRole === "tenant") {
      if (!req.user) {
        return res.status(401).json({ error: "Tenant reviews are private and require authentication." });
      }
      const isSelfOrAdmin = req.user.role === "admin" || String(req.user.id) === String(req.params.userId);
      if (!isSelfOrAdmin) {
        const { rows: rel } = await pool.query(
          `SELECT 1 FROM property_applications pa
           JOIN properties p ON p.id = pa.property_id
           WHERE pa.tenant_id = $1 AND p.landlord_id = $2
           UNION
           SELECT 1 FROM leases l WHERE l.tenant_id = $1 AND l.landlord_id = $2
           LIMIT 1`,
          [req.params.userId, req.user.id]
        );
        if (rel.length === 0) {
          return res.status(403).json({ error: "Forbidden: Tenant reviews are only visible to landlords they applied to or leased from." });
        }
      }
    }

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

const createRatingSchema = z
  .object({
    leaseId: z.string().uuid().optional(),
    lease_id: z.string().uuid().optional(),
    rateeId: z.string().uuid().optional(),
    reviewee_id: z.string().uuid().optional(),
    rating: z.number().int().min(1).max(5).optional(),
    overall_rating: z.number().int().min(1).max(5).optional(),
    comment: z.string().max(2000).optional(),
  })
  .passthrough();

router.post(
  "/",
  requireAuth,
  validate({ body: createRatingSchema }),
  asyncHandler(async (req, res) => {
    const leaseId = req.body.leaseId || req.body.lease_id;
    const rateeId = req.body.rateeId || req.body.reviewee_id;
    const rating = req.body.rating ?? req.body.overall_rating;
    const comment = req.body.comment;

    if (!leaseId || !rateeId || !rating) {
      return res.status(400).json({ error: "leaseId, rateeId, and rating (1-5) are required." });
    }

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
    const { rows: existing } = await pool.query(
      `SELECT id, rater_id, ratee_id FROM ratings WHERE id = $1`,
      [req.params.id]
    );
    if (existing.length === 0) return res.status(404).json({ error: "Review not found." });
    const rev = existing[0];
    if (req.user.role !== "admin" && String(rev.ratee_id) !== String(req.user.id) && String(rev.rater_id) !== String(req.user.id)) {
      return res.status(403).json({ error: "Forbidden: You can only flag reviews you are a party to." });
    }

    const { rows } = await pool.query(
      `UPDATE ratings SET flagged_reason = $1, flagged_at = NOW() WHERE id = $2 RETURNING id, flagged_at`,
      [req.body.reason, req.params.id]
    );

    const { rows: admins } = await pool.query(`SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL`);
    for (const adm of admins) {
      await dispatchNotification({
        userId: adm.id,
        type: "review_flagged",
        eventType: "review_flagged",
        kind: "action",
        category: "reviews",
        title: "Flagged review awaiting moderation",
        body: `Reason: ${req.body.reason}`,
        link: "/admin/reviews",
        entityType: "rating",
        entityId: rev.id,
      });
    }
    res.json(rows[0]);
  })
);

export default router;
