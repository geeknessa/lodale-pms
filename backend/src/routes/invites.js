import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { optionalAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

export function hashInviteToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

router.get(
  "/:token",
  asyncHandler(async (req, res) => {
    const tokenHash = hashInviteToken(req.params.token);
    const { rows } = await pool.query(
      `SELECT it.id, it.role, it.email, it.property_id, it.unit_id, it.metadata,
              it.expires_at, it.accepted_at, it.declined_at,
              u.first_name AS inviter_first, u.last_name AS inviter_last
       FROM invite_tokens it
       JOIN users u ON u.id = it.inviter_id
       WHERE it.token_hash = $1`,
      [tokenHash]
    );

    if (rows.length === 0) {
      return res.status(404).json({ valid: false, error: "Invitation not found." });
    }
    const inv = rows[0];
    if (inv.accepted_at || inv.declined_at) {
      return res.status(400).json({ valid: false, error: "Invitation has already been used." });
    }
    if (new Date(inv.expires_at) < new Date()) {
      return res.status(400).json({ valid: false, error: "Invitation has expired." });
    }

    res.json({
      valid: true,
      token: req.params.token,
      role: inv.role,
      email: inv.email,
      landlordName: `${inv.inviter_first || ""} ${inv.inviter_last || ""}`.trim() || "Landlord",
      properties: inv.metadata?.propertyIds || (inv.property_id ? [inv.property_id] : []),
      expiresAt: inv.expires_at,
    });
  })
);

const respondSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
});

router.post(
  "/:token/respond",
  optionalAuth,
  validate({ body: respondSchema }),
  asyncHandler(async (req, res) => {
    const tokenHash = hashInviteToken(req.params.token);
    const { decision } = req.body;

    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM invite_tokens WHERE token_hash = $1 FOR UPDATE`,
        [tokenHash]
      );
      if (rows.length === 0) {
        const err = new Error("Invitation not found.");
        err.statusCode = 404;
        throw err;
      }
      const inv = rows[0];
      if (inv.accepted_at || inv.declined_at) {
        const err = new Error("Invitation has already been used.");
        err.statusCode = 400;
        throw err;
      }
      if (new Date(inv.expires_at) < new Date()) {
        const err = new Error("Invitation has expired.");
        err.statusCode = 400;
        throw err;
      }

      if (decision === "declined") {
        await tx.query(`UPDATE invite_tokens SET declined_at = NOW() WHERE id = $1`, [inv.id]);
        return { status: "declined" };
      }

      await tx.query(
        `UPDATE invite_tokens SET accepted_at = NOW(), accepted_by_id = $2 WHERE id = $1`,
        [inv.id, req.user?.id || null]
      );

      if (inv.role === "manager" && req.user?.id) {
        await tx.query(
          `UPDATE manager_access
           SET manager_user_id = $1, status = 'active', accepted_at = NOW()
           WHERE landlord_id = $2 AND LOWER(invited_email) = LOWER($3)`,
          [req.user.id, inv.inviter_id, inv.email]
        );
      }

      return { status: "accepted", role: inv.role };
    });

    res.json({ ok: true, ...result });
  })
);

export default router;

