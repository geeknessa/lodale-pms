import express from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool } from "../db/db.js";
import { requireAuth, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { koboToNaira } from "../utils/money.js";

const router = express.Router();
const receiptIdParamSchema = z.object({ id: z.string().uuid() });

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification attempts. Please try again later." },
});

// Public receipt verification — NEVER exposes PII (only receipt number, amount, date, property name)
router.get(
  "/verify/:code",
  verifyLimiter,
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const { rows } = await pool.query(
      `SELECT r.receipt_number, r.verification_code, r.amount_kobo, r.paid_at, p.title AS property_name
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       LEFT JOIN properties p ON p.id = ri.property_id
       WHERE UPPER(r.verification_code) = $1
       LIMIT 1`,
      [code]
    );
    if (rows.length === 0) {
      return res.json({ found: false });
    }
    const r = rows[0];
    res.json({
      found: true,
      receipt: {
        code: r.verification_code,
        receiptNumber: r.receipt_number,
        amount: koboToNaira(r.amount_kobo),
        amountKobo: Number(r.amount_kobo),
        date: r.paid_at,
        propertyName: r.property_name || "Lodale Verified Property",
      },
    });
  })
);

router.get(
  "/",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    if (req.user.role === "tenant") {
      const { rows } = await pool.query(
        `SELECT r.id, r.receipt_number, r.verification_code, r.invoice_id, r.transaction_id,
                r.tenant_id, r.landlord_id, r.amount_kobo, r.payment_method,
                r.confirmation_status, r.paid_at, r.created_at,
                p.title AS property_title,
                l.settings_json->'invoice_branding' AS landlord_branding
         FROM receipts r
         LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
         LEFT JOIN properties p ON p.id = ri.property_id
         LEFT JOIN users l ON l.id = r.landlord_id
         WHERE r.tenant_id = $1
         ORDER BY r.paid_at DESC`,
        [req.user.id]
      );
      return res.json(rows);
    }
    const landlordId = req.scope?.landlordId || req.user.id;
    const allowedProps = req.scope?.allowedPropertyIds;
    const { rows } = await pool.query(
      `SELECT r.*, p.title AS property_title, u.first_name, u.last_name,
              l.settings_json->'invoice_branding' AS landlord_branding
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN users u ON u.id = r.tenant_id
       LEFT JOIN users l ON l.id = r.landlord_id
       WHERE r.landlord_id = $1
         AND ($2::uuid[] IS NULL OR ri.property_id = ANY($2::uuid[]))
       ORDER BY r.paid_at DESC`,
      [landlordId, allowedProps]
    );
    res.json(rows);
  })
);

// Ownership- & scope-protected single receipt retrieval (for print & detail views)
router.get(
  "/:id",
  requireAuth,
  resolveScope,
  validate({ params: receiptIdParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const role = req.user.role;

    if (role === "tenant") {
      const { rows } = await pool.query(
        `SELECT r.id, r.receipt_number, r.verification_code, r.invoice_id, r.transaction_id,
                r.tenant_id, r.landlord_id, r.amount_kobo, r.payment_method,
                r.confirmation_status, r.paid_at, r.created_at,
                ri.property_id, ri.due_date, ri.invoice_type, ri.notes AS invoice_notes,
                p.title AS property_title, p.address AS property_address,
                t.first_name AS tenant_first_name, t.last_name AS tenant_last_name, t.email AS tenant_email,
                l.first_name AS landlord_first_name, l.last_name AS landlord_last_name,
                l.settings_json->'invoice_branding' AS landlord_branding
         FROM receipts r
         LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
         LEFT JOIN properties p ON p.id = ri.property_id
         LEFT JOIN users t ON t.id = r.tenant_id
         LEFT JOIN users l ON l.id = r.landlord_id
         WHERE r.id = $1 AND r.tenant_id = $2
         LIMIT 1`,
        [id, req.user.id]
      );
      if (rows.length === 0) return res.status(404).json({ error: "Receipt not found." });
      return res.json(rows[0]);
    }

    if (role === "admin") {
      const { rows } = await pool.query(
        `SELECT r.*, ri.property_id, ri.due_date, ri.invoice_type, ri.notes AS invoice_notes,
                p.title AS property_title, p.address AS property_address,
                t.first_name AS tenant_first_name, t.last_name AS tenant_last_name, t.email AS tenant_email,
                l.first_name AS landlord_first_name, l.last_name AS landlord_last_name,
                l.settings_json->'invoice_branding' AS landlord_branding
         FROM receipts r
         LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
         LEFT JOIN properties p ON p.id = ri.property_id
         LEFT JOIN users t ON t.id = r.tenant_id
         LEFT JOIN users l ON l.id = r.landlord_id
         WHERE r.id = $1
         LIMIT 1`,
        [id]
      );
      if (rows.length === 0) return res.status(404).json({ error: "Receipt not found." });
      return res.json(rows[0]);
    }

    const landlordId = req.scope?.landlordId || req.user.id;
    const allowedProps = req.scope?.allowedPropertyIds;
    const { rows } = await pool.query(
      `SELECT r.*, ri.property_id, ri.due_date, ri.invoice_type, ri.notes AS invoice_notes,
              p.title AS property_title, p.address AS property_address,
              t.first_name AS tenant_first_name, t.last_name AS tenant_last_name, t.email AS tenant_email,
              l.first_name AS landlord_first_name, l.last_name AS landlord_last_name,
              l.settings_json->'invoice_branding' AS landlord_branding
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN users t ON t.id = r.tenant_id
       LEFT JOIN users l ON l.id = r.landlord_id
       WHERE r.id = $1 AND r.landlord_id = $2
         AND ($3::uuid[] IS NULL OR ri.property_id = ANY($3::uuid[]))
       LIMIT 1`,
      [id, landlordId, allowedProps]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Receipt not found." });
    res.json(rows[0]);
  })
);

export default router;

