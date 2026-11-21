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

// Offline cash/transfer payment recording is disabled: all rent and tenancy fees must be paid through Lodale
router.post(
  "/invoices/:id/offline-payment",
  requireAuth,
  (_req, res) => {
    return res.status(410).json({
      error: "All rent and tenancy fees must be paid through Lodale. Offline or cash payment recording is disabled.",
      code: "OFFLINE_PAYMENTS_DISABLED",
    });
  }
);

router.post(
  "/receipts/:id/confirm",
  requireAuth,
  (_req, res) => {
    return res.status(410).json({
      error: "All rent and tenancy fees must be paid through Lodale. Offline payment confirmation is disabled.",
      code: "OFFLINE_PAYMENTS_DISABLED",
    });
  }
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

// Direct / offline invoice payment endpoint is disabled: all payments go through /api/payments/initialize
router.post(
  "/pay/:invoiceId",
  requireAuth,
  (_req, res) => {
    return res.status(410).json({
      error: "All rent and tenancy fees must be paid through Lodale checkout (/api/payments/initialize). Direct or offline payment recording is disabled.",
      code: "OFFLINE_PAYMENTS_DISABLED",
    });
  }
);

export default router;
