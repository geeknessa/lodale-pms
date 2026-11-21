import express from "express";
import rateLimit from "express-rate-limit";
import { pool } from "../db/db.js";
import { requireAuth, resolveScope } from "../middlewares/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { koboToNaira } from "../utils/money.js";

const router = express.Router();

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
                p.title AS property_title
         FROM receipts r
         LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
         LEFT JOIN properties p ON p.id = ri.property_id
         WHERE r.tenant_id = $1
         ORDER BY r.paid_at DESC`,
        [req.user.id]
      );
      return res.json(rows);
    }
    const landlordId = req.scope?.landlordId || req.user.id;
    const allowedProps = req.scope?.allowedPropertyIds;
    const { rows } = await pool.query(
      `SELECT r.*, p.title AS property_title, u.first_name, u.last_name
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN users u ON u.id = r.tenant_id
       WHERE r.landlord_id = $1
         AND ($2::uuid[] IS NULL OR ri.property_id = ANY($2::uuid[]))
       ORDER BY r.paid_at DESC`,
      [landlordId, allowedProps]
    );
    res.json(rows);
  })
);

export default router;

