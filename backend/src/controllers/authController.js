import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool, withTransaction } from "../db/db.js";
import { UserModel } from "../models/userModel.js";
import { ProfileModel } from "../models/profileModel.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { verifyAndConsumeIdentityToken } from "../services/identityProvider.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";
import { invalidateUserStatusCache } from "../middlewares/authMiddleware.js";
import { getActiveFeeSettings } from "../services/paymentSettlementService.js";

const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
if (!JWT_SECRET) {
  console.error("[FATAL] JWT_SECRET environment variable is required.");
  process.exit(1);
}

const ACCESS_TTL = process.env.NODE_ENV === "production" ? "15m" : "1h";

function sha256(val) {
  return crypto.createHash("sha256").update(String(val)).digest("hex");
}

export function sanitizeUser(u) {
  if (!u) return null;
  const {
    password_hash,
    nin_ciphertext,
    nin_hash,
    two_factor_secret_enc,
    ...safe
  } = u;
  return {
    ...safe,
    role: safe.primary_role || safe.role,
  };
}

function signAccessToken(user, sessionId = null) {
  const role = String(user.primary_role || user.role || "tenant").toLowerCase();
  return jwt.sign(
    {
      sub: user.id,
      id: user.id,
      email: user.email,
      role,
      primary_role: role,
      tv: Number(user.token_version || 0),
      sid: sessionId || "default",
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TTL }
  );
}

async function issueRefreshToken(tx, userId, req, familyId = null) {
  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(raw);
  const fam = familyId || crypto.randomUUID();
  await tx.query(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, expires_at, user_agent, ip)
     VALUES (gen_random_uuid(), $1, $2, $3, NOW() + INTERVAL '7 days', $4, $5)`,
    [userId, tokenHash, fam, req.headers["user-agent"] || null, req.ip || null]
  );
  return { rawToken: raw, familyId: fam };
}

export const authController = {
  register: asyncHandler(async (req, res) => {
    const {
      email,
      password,
      firstName,
      lastName,
      role,
      primary_role,
      phone = "",
      identityToken,
      inviteToken = null,
      consentAccepted = true,
      consentPolicyVersion = "2026-v1",
      over18Confirmed = true,
    } = req.body;

    let finalEmail = String(email || "").trim().toLowerCase();
    let finalPhone = String(phone || "").trim();
    let requestedRole = String(primary_role || role || "tenant").toLowerCase();
    let invitedRecord = null;

    if (inviteToken) {
      const tokenHash = sha256(inviteToken);
      const { rows: invRows } = await pool.query(
        `SELECT * FROM invite_tokens WHERE token_hash = $1 LIMIT 1`,
        [tokenHash]
      );
      if (invRows.length === 0) {
        return res.status(404).json({ error: "Invitation not found." });
      }
      const inv = invRows[0];
      if (inv.accepted_at || inv.declined_at) {
        return res.status(400).json({ error: "Invitation has already been used." });
      }
      if (new Date(inv.expires_at) < new Date()) {
        return res.status(400).json({ error: "Invitation has expired." });
      }
      if (inv.role === "admin") {
        return res.status(400).json({ error: "Admin invitations must be completed on /invite/admin/:token." });
      }
      invitedRecord = inv;
      requestedRole = String(inv.role).toLowerCase();
      finalEmail = String(inv.email || finalEmail).trim().toLowerCase();
      if (inv.phone && !finalPhone) {
        finalPhone = String(inv.phone).trim();
      }
    }

    if (requestedRole === "admin") {
      return res.status(400).json({ error: "Admin accounts cannot be self-registered." });
    }
    const safeRole = ["tenant", "landlord", "manager"].includes(requestedRole) ? requestedRole : "tenant";

    let finalFirst = String(firstName || "").trim();
    let finalLast = String(lastName || "").trim();
    let verifiedFullName = null;
    let ninHash = null;
    let ninLast4 = null;
    let idVerStatus = "unverified";
    let verifiedAt = null;

    if (identityToken) {
      const idPayload = verifyAndConsumeIdentityToken(identityToken);
      verifiedFullName = idPayload.fullName;
      ninHash = idPayload.ninHash;
      ninLast4 = idPayload.ninLast4;
      idVerStatus = "verified";
      verifiedAt = new Date();
      // Lock name to NIMC-verified name, ignoring client-supplied name
      const parts = String(idPayload.fullName).trim().split(/\s+/);
      finalFirst = parts[0] || finalFirst || "Verified";
      finalLast = parts.slice(1).join(" ") || finalLast || "User";
    }

    if (!finalFirst || !finalLast) {
      return res.status(400).json({ error: "First name and last name are required." });
    }

    const existingEmail = await UserModel.findByEmail(finalEmail);
    if (existingEmail) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    if (ninHash) {
      const { rows: dupNin } = await pool.query(
        `SELECT id FROM users WHERE nin_hash = $1 AND primary_role = $2 AND deleted_at IS NULL`,
        [ninHash, safeRole]
      );
      if (dupNin.length > 0) {
        return res.status(409).json({ error: `An account with this NIN already exists for the ${safeRole} role.` });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const { createdUser, refreshToken, familyId } = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO users (
           id, first_name, last_name, email, password_hash, phone_number, phone,
           role, primary_role, id_verification_status, nin_hash, nin_last4,
           verified_full_name, verified_at, name_locked_at,
           consent_accepted_at, consent_policy_version, over_18_confirmed_at, account_status
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5::text, $5::text,
           $6::text, $6::text, $7::text, $8::text, $9::text,
           $10::text, $11::timestamptz, $11::timestamptz,
           $12::timestamptz, $13::text, $14::timestamptz, 'active'
         )
         RETURNING *`,
        [
          finalFirst,
          finalLast,
          finalEmail,
          hashedPassword,
          finalPhone || null,
          safeRole,
          idVerStatus,
          ninHash,
          ninLast4,
          verifiedFullName,
          verifiedAt,
          consentAccepted ? new Date() : null,
          consentPolicyVersion,
          over18Confirmed ? new Date() : null,
        ]
      );
      const u = rows[0];
      if (safeRole === "landlord") {
        await tx.query(`INSERT INTO landlord_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u.id]);
      } else if (safeRole === "tenant") {
        await tx.query(`INSERT INTO tenant_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u.id]);
      }

      if (invitedRecord) {
        await tx.query(
          `UPDATE invite_tokens SET accepted_at = NOW(), accepted_by_id = $1 WHERE id = $2 AND accepted_at IS NULL`,
          [u.id, invitedRecord.id]
        );
        if (invitedRecord.role === "manager") {
          await tx.query(
            `UPDATE manager_access
             SET manager_user_id = $1, status = 'ACTIVE'::"ManagerAccessStatus", accepted_at = NOW(), updated_at = NOW()
             WHERE landlord_id = $2 AND LOWER(invited_email) = LOWER($3) AND deleted_at IS NULL`,
            [u.id, invitedRecord.inviter_id, invitedRecord.email]
          );
          await dispatchNotification(
            {
              userId: invitedRecord.inviter_id,
              landlordId: invitedRecord.inviter_id,
              type: "manager_invite_accepted",
              eventType: "manager_invite_accepted",
              kind: "update",
              category: "managers",
              title: "Manager invitation accepted",
              body: `${finalFirst} ${finalLast} (${finalEmail}) accepted your property manager invitation.`,
              link: "/dashboard/landlord/managers",
              entityType: "manager_invite",
              entityId: invitedRecord.id,
            },
            tx
          );
        }
      }

      const { rawToken, familyId: fam } = await issueRefreshToken(tx, u.id, req);
      return { createdUser: u, refreshToken: rawToken, familyId: fam };
    });

    const feeSettings = await getActiveFeeSettings(pool);
    const feeVersion = Number(feeSettings.version || 1);
    const feeAckRequired = safeRole === "landlord";
    const token = signAccessToken(createdUser, familyId);
    const safeUser = {
      ...sanitizeUser(createdUser),
      feeAckRequired,
      feeSettingsVersion: feeVersion,
    };
    res.status(201).json({
      user: safeUser,
      token,
      refreshToken,
      feeAckRequired,
      feeSettingsVersion: feeVersion,
    });
  }),

  login: asyncHandler(async (req, res) => {
    const { email, password, portal } = req.body;
    const user = await UserModel.findByEmail(email);

    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(429).json({ error: "Too many failed login attempts. Please try again later." });
    }

    const status = String(user.account_status || "active").toLowerCase();
    if (status === "suspended") {
      return res.status(403).json({ error: "Your account has been suspended. Contact support for assistance." });
    }
    if (["deleted_by_user", "deactivated", "archived", "deleted"].includes(status)) {
      return res.status(403).json({
        error: "Your account is deactivated/closed. If you wish to reactivate your account, contact admin for account restoration.",
        isDeactivated: true,
        email: user.email,
      });
    }

    const isMatch = user.password_hash ? await bcrypt.compare(password, user.password_hash).catch(() => false) : false;
    if (!isMatch) {
      const attempts = Number(user.failed_login_attempts || 0) + 1;
      const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await pool.query(
        `UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3`,
        [attempts, lockUntil, user.id]
      );
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const primaryRole = String(user.primary_role || user.role || "").toLowerCase();
    if (portal === "admin" && primaryRole !== "admin") {
      return res.status(403).json({
        error: "Administrator credentials are required here. Please use the standard sign-in page.",
        code: "WRONG_PORTAL",
      });
    }
    if (portal === "public" && primaryRole === "admin") {
      return res.status(403).json({
        error: "Administrators must sign in through the Admin Console login page (/login/admin).",
        code: "WRONG_PORTAL",
      });
    }

    if (Number(user.failed_login_attempts || 0) > 0 || user.locked_until) {
      await pool.query(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1`, [user.id]);
    }

    const { rawToken: refreshToken, familyId } = await withTransaction((tx) => issueRefreshToken(tx, user.id, req));
    const token = signAccessToken(user, familyId);
    const feeSettings = await getActiveFeeSettings(pool);
    const feeVersion = Number(feeSettings.version || 1);
    const feeAckRequired = primaryRole === "landlord";
    const safeUser = {
      ...sanitizeUser(user),
      feeAckRequired,
      feeSettingsVersion: feeVersion,
    };

    if (status === "pending_restoration_fee") {
      const fee = Number(user.restoration_fee_kobo || 0) > 0
        ? Math.round(Number(user.restoration_fee_kobo) / 100)
        : Number(user.restoration_fee_amount || 5000);
      return res.status(402).json({
        error: `Account restoration fee of ₦${fee.toLocaleString()} is required before accessing your account.`,
        requiresRestorationFee: true,
        restorationFeeAmount: fee,
        user: safeUser,
        token,
        refreshToken,
        feeAckRequired,
        feeSettingsVersion: feeVersion,
      });
    }

    res.json({
      user: safeUser,
      token,
      refreshToken,
      feeAckRequired,
      feeSettingsVersion: feeVersion,
      isInvited: status === "invited",
    });
  }),

  refresh: asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: "refreshToken is required." });
    }
    const tokenHash = sha256(refreshToken);

    const outcome = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
        [tokenHash]
      );
      if (rows.length === 0) {
        return { error: "Invalid refresh token.", status: 401 };
      }
      const rt = rows[0];
      if (rt.revoked_at) {
        // Reuse detected: revoke entire family
        await tx.query(
          `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'reuse_detected'
           WHERE family_id = $1 AND revoked_at IS NULL`,
          [rt.family_id]
        );
        return { error: "Refresh token reuse detected. Session revoked.", status: 401 };
      }
      if (new Date(rt.expires_at) < new Date()) {
        return { error: "Refresh token expired.", status: 401 };
      }

      const { rows: uRows } = await tx.query(`SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL`, [rt.user_id]);
      if (uRows.length === 0) {
        return { error: "User not found.", status: 401 };
      }
      const user = uRows[0];

      const { rawToken: nextRaw } = await issueRefreshToken(tx, user.id, req, rt.family_id);
      await tx.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'rotated' WHERE id = $1`,
        [rt.id]
      );

      return { token: signAccessToken(user, rt.family_id), refreshToken: nextRaw };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    res.json(outcome);
  }),

  logout: asyncHandler(async (req, res) => {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      await pool.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'logout' WHERE token_hash = $1`,
        [sha256(refreshToken)]
      );
    } else if (req.user?.id) {
      await pool.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'logout' WHERE user_id = $1 AND revoked_at IS NULL`,
        [req.user.id]
      );
    }
    res.json({ ok: true });
  }),

  forgotPassword: asyncHandler(async (req, res) => {
    const { email } = req.body;
    const neutral = { ok: true, message: "If an account exists with that email, a password reset link has been sent." };
    if (!email) return res.json(neutral);

    const user = await UserModel.findByEmail(email);
    if (user && !user.deleted_at) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
        [user.id, tokenHash]
      );
      await dispatchNotification({
        userId: user.id,
        email: user.email,
        channels: ["email"],
        type: "password_reset",
        title: "Reset your Lodale password",
        body: `Use this link to reset your password (valid for 1 hour): /reset-password?token=${rawToken}`,
        link: `/reset-password?token=${rawToken}`,
        metadata: { resetToken: rawToken },
      });
    }
    res.json(neutral);
  }),

  resetPassword: asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body;
    const tokenHash = sha256(token);

    const outcome = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM password_reset_tokens WHERE token_hash = $1 FOR UPDATE`,
        [tokenHash]
      );
      if (rows.length === 0) return { error: "Invalid or expired reset token." };
      const rec = rows[0];
      if (rec.used_at || new Date(rec.expires_at) < new Date()) {
        return { error: "Invalid or expired reset token." };
      }

      const hashed = await bcrypt.hash(newPassword, 12);
      await tx.query(
        `UPDATE users SET password_hash = $1, token_version = token_version + 1, failed_login_attempts = 0, locked_until = NULL WHERE id = $2`,
        [hashed, rec.user_id]
      );
      await tx.query(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`, [rec.id]);
      await tx.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'password_reset' WHERE user_id = $1 AND revoked_at IS NULL`,
        [rec.user_id]
      );
      invalidateUserStatusCache(rec.user_id);
      return { ok: true };
    });

    if (outcome.error) return res.status(400).json({ error: outcome.error });
    res.json({ ok: true, message: "Password has been reset successfully." });
  }),

  sendOtp: asyncHandler(async (req, res) => {
    const { phone } = req.body;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = sha256(code);

    await pool.query(
      `INSERT INTO otp_verifications (user_id, phone, code_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
      [req.user?.id || null, phone, codeHash]
    );

    await dispatchNotification({
      userId: req.user?.id || null,
      phone,
      channels: ["sms"],
      type: "phone_otp",
      title: "Lodale Verification Code",
      body: `Your Lodale verification code is ${code}. It expires in 10 minutes.`,
      metadata: { otpCode: code },
    });

    res.json({ ok: true, message: "Verification code sent." });
  }),

  verifyOtp: asyncHandler(async (req, res) => {
    const { phone, code } = req.body;
    const codeHash = sha256(code);

    const outcome = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM otp_verifications
         WHERE phone = $1 AND verified_at IS NULL
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [phone]
      );
      if (rows.length === 0) return { status: 400, error: "No pending OTP found for this phone." };
      const rec = rows[0];
      if (new Date(rec.expires_at) < new Date()) {
        return { status: 400, error: "OTP has expired." };
      }
      if (rec.attempts >= rec.max_attempts) {
        return { status: 429, error: "Maximum OTP verification attempts exceeded." };
      }
      if (rec.code_hash !== codeHash) {
        await tx.query(`UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1`, [rec.id]);
        return { status: 400, error: "Invalid verification code." };
      }
      await tx.query(`UPDATE otp_verifications SET verified_at = NOW() WHERE id = $1`, [rec.id]);
      return { ok: true, verified: true };
    });

    if (outcome.error) return res.status(outcome.status).json({ error: outcome.error });
    res.json(outcome);
  }),

  toggle2fa: asyncHandler(async (req, res) => {
    const enabled = Boolean(req.body.enabled);
    await pool.query(`UPDATE users SET two_factor_enabled = $1 WHERE id = $2`, [enabled, req.user.id]);
    invalidateUserStatusCache(req.user.id);
    res.json({ ok: true, twoFactorEnabled: enabled });
  }),

  getMe: asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    const feeSettings = await getActiveFeeSettings(pool);
    const feeVersion = Number(feeSettings.version || 1);
    let feeAckRequired = false;
    if (user.primary_role === "landlord") {
      await ProfileModel.createEmptyLandlordProfile(user.id);
      const sessionId = String(req.user.sid || "default");
      const { rows } = await pool.query(
        `SELECT 1 FROM landlord_fee_acknowledgements
         WHERE user_id = $1 AND session_id = $2 AND fee_version = $3
         LIMIT 1`,
        [user.id, sessionId, feeVersion]
      );
      feeAckRequired = rows.length === 0;
    } else if (user.primary_role === "tenant") {
      await ProfileModel.createEmptyTenantProfile(user.id);
    }
    const safeUser = {
      ...sanitizeUser(user),
      feeAckRequired,
      feeSettingsVersion: feeVersion,
    };
    res.json({ user: safeUser, feeAckRequired, feeSettingsVersion: feeVersion });
  }),
};
