import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { optionalAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";
import { sanitizeUser } from "../controllers/authController.js";

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;

export function hashInviteToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

// Admin invite inspection (no NIN required)
router.get(
  "/admin/:token",
  asyncHandler(async (req, res) => {
    const tokenHash = hashInviteToken(req.params.token);
    const { rows } = await pool.query(
      `SELECT it.id, it.role, it.email, it.invited_name, it.role_level, it.metadata,
              it.expires_at, it.accepted_at, it.declined_at,
              u.first_name AS inviter_first, u.last_name AS inviter_last
       FROM invite_tokens it
       JOIN users u ON u.id = it.inviter_id
       WHERE it.token_hash = $1 AND it.role = 'admin'`,
      [tokenHash]
    );
    if (rows.length === 0) return res.status(404).json({ valid: false, error: "Admin invitation not found." });
    const inv = rows[0];
    if (inv.accepted_at || inv.declined_at) return res.status(400).json({ valid: false, error: "Invitation has already been used." });
    if (new Date(inv.expires_at) < new Date()) return res.status(400).json({ valid: false, error: "Invitation has expired." });

    res.json({
      valid: true,
      role: "admin",
      email: inv.email,
      invitedName: inv.invited_name || "",
      roleLevel: inv.role_level || inv.metadata?.roleLevel || "support",
      inviterName: `${inv.inviter_first || ""} ${inv.inviter_last || ""}`.trim() || "Administrator",
      expiresAt: inv.expires_at,
    });
  })
);

// Admin invite acceptance — creates admin account with NO NIN required
router.post(
  "/admin/:token/accept",
  validate({
    body: z.object({
      password: z.string().min(8, "Password must be at least 8 characters"),
      firstName: z.string().optional(),
      lastName: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const tokenHash = hashInviteToken(req.params.token);
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM invite_tokens WHERE token_hash = $1 AND role = 'admin' FOR UPDATE`,
        [tokenHash]
      );
      if (rows.length === 0) {
        const err = new Error("Admin invitation not found.");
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

      const cleanEmail = String(inv.email).trim().toLowerCase();
      const { rows: existing } = await tx.query(`SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL`, [cleanEmail]);
      if (existing.length > 0) {
        const err = new Error("An account with this email already exists.");
        err.statusCode = 409;
        throw err;
      }

      const meta = inv.metadata || {};
      const nameParts = String(inv.invited_name || "").trim().split(/\s+/);
      const firstName = (req.body.firstName || meta.firstName || nameParts[0] || "Admin").trim();
      const lastName = (req.body.lastName || meta.lastName || nameParts.slice(1).join(" ") || "User").trim();
      const roleLevel = inv.role_level || meta.roleLevel || "support";
      const passwordHash = await bcrypt.hash(req.body.password, 12);

      const { rows: uRows } = await tx.query(
        `INSERT INTO users (
           id, first_name, last_name, email, password_hash, role, primary_role,
           admin_role_level, id_verification_status, verified_full_name, account_status, two_factor_enabled, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'admin', 'admin', $5, 'verified', $6, 'active', TRUE, NOW())
         RETURNING *`,
        [firstName, lastName, cleanEmail, passwordHash, roleLevel, `${firstName} ${lastName}`]
      );
      const user = uRows[0];

      await tx.query(
        `UPDATE invite_tokens SET accepted_at = NOW(), accepted_by_id = $1 WHERE id = $2`,
        [user.id, inv.id]
      );

      const token = jwt.sign(
        { sub: user.id, id: user.id, email: user.email, role: "admin", primary_role: "admin", tv: 0, sid: crypto.randomUUID() },
        JWT_SECRET,
        { expiresIn: "1h" }
      );
      return { user: sanitizeUser(user), token };
    });

    res.status(201).json(result);
  })
);

router.get(
  "/:token",
  asyncHandler(async (req, res) => {
    const tokenHash = hashInviteToken(req.params.token);
    const { rows } = await pool.query(
      `SELECT it.id, it.role, it.email, it.phone, it.invited_name, it.property_id, it.unit_id, it.metadata,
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

    const { rows: existingUser } = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL LIMIT 1`,
      [inv.email]
    );

    res.json({
      valid: true,
      token: req.params.token,
      role: inv.role,
      email: inv.email,
      phone: inv.phone || inv.metadata?.phone || "",
      invitedName: inv.invited_name || inv.metadata?.name || "",
      existingAccount: existingUser.length > 0,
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
        if (inv.role === "manager") {
          await tx.query(
            `UPDATE manager_access SET status = 'REMOVED'::"ManagerAccessStatus", removed_at = NOW(), updated_at = NOW()
             WHERE landlord_id = $1 AND LOWER(invited_email) = LOWER($2) AND deleted_at IS NULL`,
            [inv.inviter_id, inv.email]
          ).catch(() => { });
        }
        await dispatchNotification(
          {
            userId: inv.inviter_id,
            landlordId: inv.inviter_id,
            type: "invite_declined",
            eventType: "invite_declined",
            kind: "update",
            category: inv.role === "manager" ? "managers" : "applications",
            title: "Invitation declined",
            body: `${inv.email} declined your ${inv.role} invitation.`,
            link: inv.role === "manager" ? "/dashboard/landlord/managers" : "/dashboard/landlord/tenants",
          },
          tx
        );
        return { status: "declined" };
      }

      if (!req.user?.id) {
        const err = new Error("Please sign in or complete sign-up to accept this invitation.");
        err.statusCode = 401;
        throw err;
      }
      if (String(req.user.email || "").toLowerCase() !== String(inv.email || "").toLowerCase()) {
        const err = new Error("This invitation belongs to a different email address.");
        err.statusCode = 403;
        throw err;
      }

      if (inv.role === "manager") {
        const { rows: excl } = await tx.query(
          `SELECT id FROM manager_access
           WHERE (manager_user_id = $1 OR LOWER(invited_email) = LOWER($2))
             AND LOWER(status::text) = 'active' AND exclusive = TRUE AND landlord_id <> $3 AND deleted_at IS NULL`,
          [req.user.id, inv.email, inv.inviter_id]
        );
        if (excl.length > 0) {
          const err = new Error("You have an exclusive agreement with another landlord.");
          err.statusCode = 409;
          throw err;
        }
        await tx.query(
          `UPDATE manager_access
           SET manager_user_id = $1, status = 'ACTIVE'::"ManagerAccessStatus", accepted_at = NOW(), updated_at = NOW()
           WHERE landlord_id = $2 AND LOWER(invited_email) = LOWER($3) AND deleted_at IS NULL`,
          [req.user.id, inv.inviter_id, inv.email]
        );
      }

      await tx.query(
        `UPDATE invite_tokens SET accepted_at = NOW(), accepted_by_id = $2 WHERE id = $1`,
        [inv.id, req.user.id]
      );

      await dispatchNotification(
        {
          userId: inv.inviter_id,
          landlordId: inv.inviter_id,
          type: "invite_accepted",
          eventType: "invite_accepted",
          kind: "update",
          category: inv.role === "manager" ? "managers" : "applications",
          title: "Invitation accepted",
          body: `${req.user.name || req.user.email} accepted your ${inv.role} invitation.`,
          link: inv.role === "manager" ? "/dashboard/landlord/managers" : "/dashboard/landlord/tenants",
        },
        tx
      );

      return { status: "accepted", role: inv.role };
    });

    res.json({ ok: true, ...result });
  })
);

export default router;
