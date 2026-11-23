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
import { audit } from "../utils/audit.js";
import { acceptTenantInvitation } from "../services/tenantInviteService.js";
import { buildOtpAuthUri, decryptSecret, encryptSecret, generateTotpSecret, verifyTotpCode } from "../utils/totp.js";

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
      consent,
      consentAccepted = true,
      consentPolicyVersion = "2026-v1",
      over18,
      over18Confirmed = true,
    } = req.body;
    const isConsentAccepted = consent !== undefined ? Boolean(consent) : Boolean(consentAccepted);
    const isOver18Confirmed = over18 !== undefined ? Boolean(over18) : Boolean(over18Confirmed);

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
      const idPayload = await verifyAndConsumeIdentityToken(identityToken, pool);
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
          isConsentAccepted ? new Date() : null,
          consentPolicyVersion,
          isOver18Confirmed ? new Date() : null,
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
        } else if (invitedRecord.role === "tenant") {
          await acceptTenantInvitation(tx, { invite: invitedRecord, tenantUser: u });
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
      await pool.query(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1`, [user.id]);
    } else {
      await pool.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [user.id]);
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
    if (!enabled && String(req.user.primary_role || req.user.role).toLowerCase() === "admin") {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Two-factor authentication cannot be disabled for administrator accounts.", details: {} },
        code: "FORBIDDEN",
        message: "Two-factor authentication cannot be disabled for administrator accounts.",
      });
    }
    await pool.query(`UPDATE users SET two_factor_enabled = $1 WHERE id = $2`, [enabled, req.user.id]);
    invalidateUserStatusCache(req.user.id);
    res.json({ ok: true, twoFactorEnabled: enabled });
  }),

  adminLogin: asyncHandler(async (req, res) => {
    const { email, password, totpCode } = req.body || {};
    const genericErr = {
      error: { code: "UNAUTHENTICATED", message: "Invalid email or password.", details: {} },
      code: "UNAUTHENTICATED",
      message: "Invalid email or password.",
    };
    const user = await UserModel.findByEmail(email);
    if (!user || user.deleted_at) return res.status(401).json(genericErr);

    const primaryRole = String(user.primary_role || user.role || "").toLowerCase();
    // Strict login separation: non-admin accounts rejected with identical generic message
    if (primaryRole !== "admin") return res.status(401).json(genericErr);

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(429).json({
        error: { code: "RATE_LIMITED", message: "Too many failed login attempts. Please try again later.", details: {} },
        code: "RATE_LIMITED",
      });
    }

    const isMatch = user.password_hash ? await bcrypt.compare(password, user.password_hash).catch(() => false) : false;
    if (!isMatch) {
      const attempts = Number(user.failed_login_attempts || 0) + 1;
      const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await pool.query(`UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3`, [attempts, lockUntil, user.id]);
      return res.status(401).json(genericErr);
    }

    const status = String(user.account_status || "active").toLowerCase();
    if (status !== "active") {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Account is not active.", details: {} },
        code: "FORBIDDEN",
      });
    }

    // If admin has a configured TOTP secret, enforce 2FA challenge unless valid totpCode supplied inline
    if (user.two_factor_secret_enc) {
      const secret = decryptSecret(user.two_factor_secret_enc);
      if (!totpCode || !verifyTotpCode(secret, totpCode)) {
        const challengeToken = jwt.sign(
          { typ: "admin_2fa_challenge", sub: user.id, email: user.email },
          JWT_SECRET,
          { expiresIn: "5m" }
        );
        return res.status(200).json({
          requiresTwoFactor: true,
          challengeToken,
          message: "Enter the 6-digit code from your authenticator app.",
        });
      }
    }

    await pool.query(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1`, [user.id]);
    const { rawToken: refreshToken, familyId } = await withTransaction((tx) => issueRefreshToken(tx, user.id, req));
    const token = jwt.sign(
      {
        sub: user.id,
        id: user.id,
        email: user.email,
        role: "admin",
        primary_role: "admin",
        tv: Number(user.token_version || 0),
        sid: familyId,
        tfaVerified: true,
      },
      JWT_SECRET,
      { expiresIn: ACCESS_TTL }
    );
    res.json({
      user: sanitizeUser(user),
      token,
      refreshToken,
      feeAckRequired: false,
      twoFactorVerified: true,
    });
  }),

  setup2fa: asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found.", details: {} } });
    const secret = generateTotpSecret();
    const enc = encryptSecret(secret);
    await pool.query(`UPDATE users SET two_factor_secret_enc = $1 WHERE id = $2`, [enc, user.id]);
    res.json({
      secret,
      otpauthUrl: buildOtpAuthUri(user.email, secret),
    });
  }),

  enable2fa: asyncHandler(async (req, res) => {
    const { code } = req.body || {};
    const { rows } = await pool.query(`SELECT id, two_factor_secret_enc FROM users WHERE id = $1 AND deleted_at IS NULL`, [req.user.id]);
    const user = rows[0];
    if (!user || !user.two_factor_secret_enc) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Run 2FA setup before enabling.", details: {} },
        code: "VALIDATION_ERROR",
      });
    }
    const secret = decryptSecret(user.two_factor_secret_enc);
    if (!verifyTotpCode(secret, code)) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid 6-digit verification code.", details: {} },
        code: "VALIDATION_ERROR",
      });
    }
    await pool.query(`UPDATE users SET two_factor_enabled = TRUE WHERE id = $1`, [user.id]);
    invalidateUserStatusCache(user.id);
    await audit.record(pool, {
      actorId: user.id,
      actorRole: req.user.role,
      action: "TWO_FACTOR_ENABLED",
      entity: "user",
      entityId: user.id,
      ip: req.ip,
    });
    res.json({ ok: true, twoFactorEnabled: true });
  }),

  disable2fa: asyncHandler(async (req, res) => {
    if (String(req.user.primary_role || req.user.role).toLowerCase() === "admin") {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Two-factor authentication cannot be disabled for admins.", details: {} },
        code: "FORBIDDEN",
      });
    }
    await pool.query(`UPDATE users SET two_factor_enabled = FALSE, two_factor_secret_enc = NULL WHERE id = $1`, [req.user.id]);
    invalidateUserStatusCache(req.user.id);
    await audit.record(pool, {
      actorId: req.user.id,
      actorRole: req.user.role,
      action: "TWO_FACTOR_DISABLED",
      entity: "user",
      entityId: req.user.id,
      ip: req.ip,
    });
    res.json({ ok: true, twoFactorEnabled: false });
  }),

  verify2fa: asyncHandler(async (req, res) => {
    const { challengeToken, code } = req.body || {};
    let decoded;
    try {
      decoded = jwt.verify(challengeToken, JWT_SECRET);
    } catch {
      return res.status(401).json({
        error: { code: "TOKEN_EXPIRED", message: "Two-factor challenge expired. Sign in again.", details: {} },
        code: "TOKEN_EXPIRED",
      });
    }
    if (decoded.typ !== "admin_2fa_challenge" || !decoded.sub) {
      return res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Invalid two-factor challenge.", details: {} },
        code: "UNAUTHENTICATED",
      });
    }
    const { rows: uRows } = await pool.query(`SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL`, [decoded.sub]);
    const user = uRows[0];
    if (!user || !user.two_factor_secret_enc) {
      return res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Invalid two-factor challenge.", details: {} },
        code: "UNAUTHENTICATED",
      });
    }
    const secret = decryptSecret(user.two_factor_secret_enc);
    if (!verifyTotpCode(secret, code)) {
      return res.status(401).json({
        error: { code: "TWO_FACTOR_REQUIRED", message: "Invalid 6-digit verification code.", details: {} },
        code: "TWO_FACTOR_REQUIRED",
      });
    }
    await pool.query(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1`, [user.id]);
    const { rawToken: refreshToken, familyId } = await withTransaction((tx) => issueRefreshToken(tx, user.id, req));
    const role = String(user.primary_role || user.role || "admin").toLowerCase();
    const token = jwt.sign(
      {
        sub: user.id,
        id: user.id,
        email: user.email,
        role,
        primary_role: role,
        tv: Number(user.token_version || 0),
        sid: familyId,
        tfaVerified: true,
      },
      JWT_SECRET,
      { expiresIn: ACCESS_TTL }
    );
    res.json({
      user: sanitizeUser(user),
      token,
      refreshToken,
      feeAckRequired: false,
      twoFactorVerified: true,
    });
  }),

  resendEmailVerification: asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found.", details: {} } });
    if (user.email_verified_at) {
      return res.json({ ok: true, alreadyVerified: true });
    }
    const rawToken = crypto.randomBytes(32).toString("hex");
    await pool.query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
      [user.id, sha256(rawToken)]
    );
    await dispatchNotification({
      userId: user.id,
      email: user.email,
      channels: ["email"],
      type: "email_verification",
      title: "Verify your Lodale email",
      body: `Verify your email address (valid 24 hours): /verify-email?token=${rawToken}`,
      metadata: { emailVerifyToken: rawToken },
    });
    res.json({ ok: true, message: "Verification email sent." });
  }),

  verifyEmail: asyncHandler(async (req, res) => {
    const { token } = req.body || {};
    const tokenHash = sha256(token);
    const outcome = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM email_verifications WHERE token_hash = $1 FOR UPDATE`,
        [tokenHash]
      );
      if (rows.length === 0 || rows[0].used_at || new Date(rows[0].expires_at) < new Date()) {
        return { error: "Invalid or expired verification token." };
      }
      await tx.query(`UPDATE email_verifications SET used_at = NOW() WHERE id = $1`, [rows[0].id]);
      await tx.query(`UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1`, [rows[0].user_id]);
      return { ok: true };
    });
    if (outcome.error) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: outcome.error, details: {} }, code: "VALIDATION_ERROR" });
    }
    res.json({ ok: true, verified: true });
  }),

  changePassword: asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const user = await UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found.", details: {} } });
    const match = user.password_hash ? await bcrypt.compare(currentPassword, user.password_hash).catch(() => false) : false;
    if (!match) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Current password is incorrect.", details: {} },
        code: "VALIDATION_ERROR",
      });
    }
    const hashed = await bcrypt.hash(newPassword, 12);
    const currentFamily = req.user.sid || null;
    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2`,
        [hashed, user.id]
      );
      await tx.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'password_change'
         WHERE user_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR family_id::text <> $2)`,
        [user.id, currentFamily]
      );
      await audit.record(tx, {
        actorId: user.id,
        actorRole: req.user.role,
        action: "PASSWORD_CHANGED",
        entity: "user",
        entityId: user.id,
        ip: req.ip,
      });
      await dispatchNotification(
        {
          userId: user.id,
          email: user.email,
          channels: ["in_app", "email"],
          type: "password_changed",
          eventType: "password_changed",
          kind: "update",
          category: "security",
          title: "Your password was changed",
          body: "Your Lodale account password was updated. All other sessions were signed out.",
        },
        tx
      );
    });
    invalidateUserStatusCache(user.id);
    res.json({ ok: true, message: "Password updated and other sessions revoked." });
  }),

  listSessions: asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (family_id)
              family_id AS id, ip, user_agent, created_at, expires_at
       FROM refresh_tokens
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY family_id, created_at DESC`,
      [req.user.id]
    );
    const currentSid = String(req.user.sid || "");
    const items = rows.map((r) => ({
      id: r.id,
      ip: r.ip,
      userAgent: r.user_agent,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      current: String(r.id) === currentSid,
    }));
    res.json({ items, nextCursor: null, total: items.length });
  }),

  revokeSession: asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), revoked_reason = 'user_revoked'
       WHERE user_id = $1 AND family_id::text = $2 AND revoked_at IS NULL`,
      [req.user.id, req.params.id]
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Session not found.", details: {} }, code: "NOT_FOUND" });
    }
    res.json({ ok: true, revoked: true });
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

    let managerLinks = [];
    if (user.primary_role === "manager") {
      const { rows: mRows } = await pool.query(
        `SELECT ma.id, ma.landlord_id AS "landlordId", ma.status, ma.exclusive,
                CONCAT(u.first_name, ' ', u.last_name) AS "landlordName"
         FROM manager_access ma
         JOIN users u ON u.id = ma.landlord_id
         WHERE ma.manager_user_id = $1 AND LOWER(ma.status::text) = 'active' AND ma.deleted_at IS NULL`,
        [user.id]
      );
      managerLinks = mRows;
    }

    const { rows: unreadRows } = await pool.query(
      `SELECT COALESCE(category, 'system') AS category, COUNT(*)::int AS cnt
       FROM notifications
       WHERE user_id = $1 AND deleted_at IS NULL AND resolved_at IS NULL AND (is_read = FALSE OR kind = 'action')
       GROUP BY COALESCE(category, 'system')`,
      [user.id]
    );
    const unreadCounts = { total: 0 };
    for (const r of unreadRows) {
      unreadCounts[r.category] = r.cnt;
      unreadCounts.total += r.cnt;
    }

    const safeUser = {
      ...sanitizeUser(user),
      feeAckRequired,
      feeSettingsVersion: feeVersion,
    };
    res.json({ user: safeUser, feeAckRequired, feeSettingsVersion: feeVersion, managerLinks, unreadCounts });
  }),
};
