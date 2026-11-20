import express from "express";
import { z } from "zod";
import { getMyInvoices, getInvoiceByApplication, createInvoice, recordPayment } from "../controllers/rentController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { createInvoiceSchema, idParamSchema, recordPaymentSchema } from "../utils/validationSchemas.js";

const invoiceIdParamSchema = z.object({ invoiceId: z.string().min(1) });
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { generateVerificationCode, nextReceiptNumber } from "../services/paymentSettlementService.js";
import { dispatchNotification } from "../services/notificationDispatcher.js";

const router = express.Router();

router.get("/invoices", requireAuth, resolveScope, getMyInvoices);
router.get("/invoice/application/:applicationId", requireAuth, getInvoiceByApplication);

router.post(
  "/invoice",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_invoices"),
  validate({ body: createInvoiceSchema }),
  createInvoice
);

// Void invoice (keeps record with reason)
router.post(
  "/invoices/:id/void",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE rent_invoices SET status = 'void', void_reason = $1, updated_at = NOW()
       WHERE id = $2 AND landlord_id = $3 AND status <> 'paid'
       RETURNING *`,
      [req.body.reason, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Invoice not found or already paid." });
    res.json(rows[0]);
  })
);

// Dispute invoice (tenant)
router.post(
  "/invoices/:id/dispute",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE rent_invoices SET status = 'disputed', dispute_reason = $1, updated_at = NOW()
       WHERE id = $2 AND tenant_id = $3
       RETURNING *`,
      [req.body.reason, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Invoice not found." });
    res.json(rows[0]);
  })
);

// Offline cash/transfer payment recorded by landlord/manager -> pending tenant confirmation
router.post(
  "/invoices/:id/offline-payment",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_invoices"),
  validate({
    params: idParamSchema,
    body: z.object({
      amountKobo: z.number().int().positive(),
      paymentMethod: z.enum(["cash", "transfer", "bank_transfer"]).default("transfer"),
      reference: z.string().optional(),
      notes: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const receipt = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM rent_invoices WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Invoice not found");
        err.statusCode = 404;
        throw err;
      }
      const inv = rows[0];
      if (String(inv.landlord_id) !== String(req.scope.landlordId)) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }

      const nextPaid = Number(inv.paid_amount_kobo || 0) + req.body.amountKobo;
      const nextStatus = nextPaid >= Number(inv.amount_kobo) ? "paid" : "part-paid";
      await tx.query(
        `UPDATE rent_invoices SET paid_amount_kobo = $1, status = $2::text, paid_at = CASE WHEN $2::text = 'paid' THEN NOW() ELSE paid_at END, updated_at = NOW() WHERE id = $3`,
        [nextPaid, nextStatus, inv.id]
      );

      const receiptNumber = await nextReceiptNumber(tx, inv.landlord_id);
      const verificationCode = generateVerificationCode();
      const { rows: rRows } = await tx.query(
        `INSERT INTO receipts (
           id, receipt_number, verification_code, invoice_id, tenant_id, landlord_id,
           amount_kobo, payment_method, recorded_by, confirmation_status, paid_at, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, 'pending_tenant_confirmation', NOW(), NOW())
         RETURNING *`,
        [receiptNumber, verificationCode, inv.id, inv.tenant_id, inv.landlord_id, req.body.amountKobo, req.body.paymentMethod, req.user.id]
      );

      await dispatchNotification(
        {
          userId: inv.tenant_id,
          type: "offline_payment_confirm",
          title: `Confirm offline payment (${receiptNumber})`,
          body: `Your landlord recorded a ${req.body.paymentMethod} payment of ₦${(req.body.amountKobo / 100).toLocaleString()}.`,
          link: "/dashboard/tenant/receipts",
        },
        tx
      );
      return rRows[0];
    });
    res.status(201).json(receipt);
  })
);

router.post(
  "/receipts/:id/confirm",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ decision: z.enum(["confirmed", "disputed"]) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE receipts SET confirmation_status = $1 WHERE id = $2 AND tenant_id = $3 RETURNING *`,
      [req.body.decision, req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Receipt not found." });
    res.json(rows[0]);
  })
);

// Dedicated Virtual Account (behind PAYSTACK_DVA_ENABLED)
router.get(
  "/virtual-account",
  requireAuth,
  requireRole("tenant"),
  asyncHandler(async (req, res) => {
    if (process.env.PAYSTACK_DVA_ENABLED !== "true") {
      return res.json({ available: false, reason: "Dedicated virtual accounts are not enabled." });
    }
    const { rows } = await pool.query(
      `SELECT bank_name, account_number, account_name FROM virtual_accounts WHERE tenant_id = $1 AND is_active = TRUE LIMIT 1`,
      [req.user.id]
    );
    if (rows.length === 0) return res.json({ available: false, reason: "No virtual account assigned yet." });
    res.json({ available: true, ...rows[0] });
  })
);

// Legacy pay endpoint: blocked unless PAYMENTS_PROVIDER=fake AND NODE_ENV !== production
router.post(
  "/pay/:invoiceId",
  requireAuth,
  validate({ params: invoiceIdParamSchema, body: recordPaymentSchema }),
  (req, res, next) => {
    if (process.env.NODE_ENV === "production" || (process.env.PAYMENTS_PROVIDER || "fake").toLowerCase() !== "fake") {
      return res.status(403).json({
        error: "Direct invoice payment is disabled. Use /api/payments/initialize via Paystack.",
        code: "LEGACY_PAY_DISABLED",
      });
    }
    return recordPayment(req, res, next);
  }
);

export default router;
