import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { invalidateUserStatusCache, requireAuth, requireRole } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";

const router = express.Router();

// GET /api/profiles/:userId/public — role-gated public profile (G8 privacy)
router.get(
  "/profiles/:userId/public",
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetId = req.params.userId;
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, primary_role, id_verification_status, avatar_url, created_at
       FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [targetId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Profile not found.", details: {} } });
    }
    const target = rows[0];
    const targetRole = String(target.primary_role || "").toLowerCase();

    // Tenant profile/score only visible to self, admin, or landlords who received an application/lease from this tenant
    if (targetRole === "tenant" && String(req.user.id) !== String(targetId) && req.user.role !== "admin") {
      if (req.user.role !== "landlord" && req.user.role !== "manager") {
        return res.status(403).json({ error: { code: "FORBIDDEN", message: "Tenant profile is private.", details: {} } });
      }
      const { rows: rel } = await pool.query(
        `SELECT 1 FROM property_applications pa
         JOIN properties p ON p.id = pa.property_id
         WHERE pa.tenant_id = $1 AND p.landlord_id = $2
         UNION ALL
         SELECT 1 FROM leases WHERE tenant_id = $1 AND landlord_id = $2
         LIMIT 1`,
        [targetId, req.user.id]
      );
      if (rel.length === 0) {
        return res.status(403).json({ error: { code: "FORBIDDEN", message: "Tenant profile is visible only after an application.", details: {} } });
      }
    }

    const { rows: ratingRows } = await pool.query(
      `SELECT AVG(rating)::numeric(3,1) AS avg_rating, COUNT(*)::int AS review_count
       FROM ratings WHERE ratee_id = $1 AND COALESCE(is_hidden, FALSE) = FALSE`,
      [targetId]
    );

    res.json({
      id: target.id,
      fullName: `${target.first_name || ""} ${target.last_name || ""}`.trim(),
      role: targetRole,
      verificationStatus: target.id_verification_status,
      avatarUrl: target.avatar_url || null,
      memberSince: target.created_at,
      score: ratingRows[0]?.review_count > 0 ? Number(ratingRows[0].avg_rating) : null,
      scoreLabel: ratingRows[0]?.review_count > 0 ? `${ratingRows[0].avg_rating} (${ratingRows[0].review_count})` : "New · ID Verified",
      reviewCount: ratingRows[0]?.review_count || 0,
    });
  })
);

// PUT /api/tenant/passport-details
router.put(
  "/tenant/passport-details",
  requireAuth,
  requireRole("tenant"),
  validate({
    body: z.object({
      occupation: z.string().max(120).optional().nullable(),
      employer: z.string().max(160).optional().nullable(),
      monthlyIncomeKobo: z.number().int().nonnegative().optional().nullable(),
      guarantorName: z.string().max(160).optional().nullable(),
      guarantorPhone: z.string().max(40).optional().nullable(),
      guarantorEmail: z.string().email().optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { occupation, employer, monthlyIncomeKobo, guarantorName, guarantorPhone, guarantorEmail } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO tenant_profiles (
         user_id, occupation, employer, employer_name, monthly_income_kobo,
         guarantor_name, guarantor_phone, guarantor_email, updated_at
       )
       VALUES ($1, $2, $3, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET occupation = COALESCE($2, tenant_profiles.occupation),
           employer = COALESCE($3, tenant_profiles.employer),
           employer_name = COALESCE($3, tenant_profiles.employer_name),
           monthly_income_kobo = COALESCE($4, tenant_profiles.monthly_income_kobo),
           guarantor_name = COALESCE($5, tenant_profiles.guarantor_name),
           guarantor_phone = COALESCE($6, tenant_profiles.guarantor_phone),
           guarantor_email = COALESCE($7, tenant_profiles.guarantor_email),
           updated_at = NOW()
       RETURNING user_id AS "userId", occupation, employer, monthly_income_kobo AS "monthlyIncomeKobo",
                 guarantor_name AS "guarantorName", guarantor_phone AS "guarantorPhone", guarantor_email AS "guarantorEmail"`,
      [
        req.user.id,
        occupation ?? null,
        employer ?? null,
        monthlyIncomeKobo ?? null,
        guarantorName ?? null,
        guarantorPhone ?? null,
        guarantorEmail ?? null,
      ]
    );
    res.json({ ok: true, passport: rows[0] });
  })
);

// GET /api/landlord/rent-rules & PUT /api/landlord/rent-rules
router.get(
  "/landlord/rent-rules",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT due_day AS "dueDay", grace_days AS "graceDays",
              late_fee_type AS "lateFeeType", late_fee_value AS "lateFeeValue"
       FROM landlord_rent_rules WHERE landlord_id = $1`,
      [req.user.id]
    );
    res.json(
      rows[0] || {
        dueDay: 1,
        graceDays: 3,
        lateFeeType: "none",
        lateFeeValue: 0,
      }
    );
  })
);

router.put(
  "/landlord/rent-rules",
  requireAuth,
  requireRole("landlord"),
  validate({
    body: z.object({
      dueDay: z.number().int().min(1).max(28).default(1),
      graceDays: z.number().int().min(0).max(30).default(3),
      lateFeeType: z.enum(["none", "flat", "percent"]).default("none"),
      lateFeeValue: z.number().int().min(0).default(0),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { dueDay, graceDays, lateFeeType, lateFeeValue } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO landlord_rent_rules (landlord_id, due_day, grace_days, late_fee_type, late_fee_value)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (landlord_id) DO UPDATE
       SET due_day = EXCLUDED.due_day,
           grace_days = EXCLUDED.grace_days,
           late_fee_type = EXCLUDED.late_fee_type,
           late_fee_value = EXCLUDED.late_fee_value,
           updated_at = NOW()
       RETURNING due_day AS "dueDay", grace_days AS "graceDays",
                 late_fee_type AS "lateFeeType", late_fee_value AS "lateFeeValue"`,
      [req.user.id, dueDay, graceDays, lateFeeType, lateFeeValue]
    );
    res.json({ ok: true, rules: { ...rows[0], lateFeeValue: Number(rows[0].lateFeeValue) } });
  })
);

// GET /api/landlord/invoice-branding & PUT /api/landlord/invoice-branding
router.get(
  "/landlord/invoice-branding",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT logo_file_id AS "logoFileId", signature_file_id AS "signatureFileId", footer_text AS "footerText"
       FROM invoice_branding WHERE landlord_id = $1`,
      [req.user.id]
    );
    res.json(rows[0] || { logoFileId: null, signatureFileId: null, footerText: "" });
  })
);

router.put(
  "/landlord/invoice-branding",
  requireAuth,
  requireRole("landlord"),
  validate({
    body: z.object({
      logoFileId: z.string().uuid().optional().nullable(),
      signatureFileId: z.string().uuid().optional().nullable(),
      footerText: z.string().max(400).optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { logoFileId, signatureFileId, footerText } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO invoice_branding (landlord_id, logo_file_id, signature_file_id, footer_text)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (landlord_id) DO UPDATE
       SET logo_file_id = COALESCE($2, invoice_branding.logo_file_id),
           signature_file_id = COALESCE($3, invoice_branding.signature_file_id),
           footer_text = COALESCE($4, invoice_branding.footer_text),
           updated_at = NOW()
       RETURNING logo_file_id AS "logoFileId", signature_file_id AS "signatureFileId", footer_text AS "footerText"`,
      [req.user.id, logoFileId ?? null, signatureFileId ?? null, footerText ?? null]
    );
    res.json({ ok: true, branding: rows[0] });
  })
);

// GET /api/payout-accounts — view own payout account (never returns full account number)
router.get(
  "/payout-accounts",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, bank_code AS "bankCode", bank_name AS "bankName",
              account_number_last4 AS "accountLast4", account_name AS "accountName",
              paystack_subaccount_code AS "paystackSubaccountCode",
              is_verified AS "verified", created_at AS "createdAt"
       FROM payout_accounts
       WHERE landlord_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json({ items: rows, active: rows[0] || null });
  })
);

// GET /api/me/export — NDPA 2023 personal data export (never leaks password/token/NIN hashes)
router.get(
  "/me/export",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows: uRows } = await pool.query(
      `SELECT id, email, first_name, last_name, phone_number, primary_role,
              id_verification_status, nin_last4, consent_accepted_at, consent_policy_version,
              over_18_confirmed_at, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const { rows: notifRows } = await pool.query(
      `SELECT id, category, title, body, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [req.user.id]
    );
    const { rows: leaseRows } = await pool.query(
      `SELECT id, status, start_date, end_date, created_at FROM leases WHERE tenant_id = $1 OR landlord_id = $1`,
      [req.user.id]
    );
    res.json({
      exportedAt: new Date().toISOString(),
      user: uRows[0] || null,
      leases: leaseRows,
      notifications: notifRows,
    });
  })
);

// DELETE /api/me — self-service deletion/anonymization (blocked with active tenancy or lease)
router.delete(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows: activeLeases } = await pool.query(
      `SELECT id FROM leases
       WHERE (tenant_id = $1 OR landlord_id = $1)
         AND deleted_at IS NULL
         AND LOWER(COALESCE(status, '')) IN ('active', 'fully_signed', 'signed', 'ready_for_move_in')
       LIMIT 1`,
      [req.user.id]
    );
    if (activeLeases.length > 0) {
      return res.status(409).json({
        error: {
          code: "INVALID_STATE",
          message: "Account cannot be deleted while you have an active tenancy or signed lease.",
          details: {},
        },
        code: "INVALID_STATE",
      });
    }

    await withTransaction(async (tx) => {
      const anonymizedEmail = `deleted+${req.user.id}@anonymized.lodale.invalid`;
      await tx.query(
        `UPDATE users
         SET account_status = 'deactivated',
             deleted_at = NOW(),
             deleted_by = $1,
             delete_reason = $2,
             email = $3,
             phone = NULL,
             phone_number = NULL,
             avatar_url = NULL,
             token_version = token_version + 1,
             updated_at = NOW()
         WHERE id = $1`,
        [req.user.id, req.body?.reason || "user_requested", anonymizedEmail]
      );
      await tx.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), revoked_reason = 'account_deleted' WHERE user_id = $1 AND revoked_at IS NULL`,
        [req.user.id]
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "ACCOUNT_DELETED_BY_USER",
        entity: "user",
        entityId: req.user.id,
        reason: req.body?.reason || "user_requested",
        ip: req.ip,
      });
    });

    invalidateUserStatusCache(req.user.id);
    res.json({ ok: true, deleted: true });
  })
);

export default router;
