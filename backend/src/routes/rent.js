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
import { audit } from "../utils/audit.js";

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

// Manual overdue / due rent reminder (landlord or authorized manager, scoped to allowedPropertyIds)
router.post(
  "/invoices/:id/remind",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_invoices"),
  validate({
    params: idParamSchema,
    body: z.object({
      note: z.string().max(500).optional(),
    }).optional(),
  }),
  asyncHandler(async (req, res) => {
    const landlordId = req.scope.landlordId;
    const allowedProps = req.scope.allowedPropertyIds;
    const { rows } = await pool.query(
      `SELECT ri.*, p.title AS property_title, u.email AS tenant_email, u.phone AS tenant_phone
       FROM rent_invoices ri
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN users u ON u.id = ri.tenant_id
       WHERE ri.id = $1 AND ri.landlord_id = $2
         AND ($3::uuid[] IS NULL OR ri.property_id = ANY($3::uuid[]))`,
      [req.params.id, landlordId, allowedProps]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Invoice not found or outside your managed properties." });
    }
    const inv = rows[0];
    if (["paid", "void"].includes(String(inv.status || "").toLowerCase())) {
      return res.status(400).json({ error: "Cannot send a reminder for a paid or void invoice." });
    }

    const amountNaira = Math.round(Number(inv.amount_kobo || 0) / 100).toLocaleString("en-NG");
    const customNote = req.body?.note ? ` ${String(req.body.note).trim()}` : "";
    const stageKey = `manual_${Date.now()}`;

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO reminder_logs (id, invoice_id, offset_days, reminder_stage, channel)
         VALUES (gen_random_uuid(), $1, 0, $2, 'in_app')`,
        [inv.id, stageKey]
      );
      await dispatchNotification(
        {
          userId: inv.tenant_id,
          email: inv.tenant_email,
          phone: inv.tenant_phone,
          channels: ["in_app", "email"],
          type: "rent_reminder",
          eventType: "rent_reminder",
          kind: "action",
          category: "payments",
          title: `Rent reminder: ${inv.property_title || "Your tenancy"}`,
          body: `Invoice of ₦${amountNaira} is awaiting payment through Lodale.${customNote}`,
          link: "/dashboard/tenant/receipts",
          entityType: "invoice",
          entityId: inv.id,
        },
        tx
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.role,
        action: "Send invoice reminder",
        target: inv.id,
        reason: req.body?.note || null,
      });
    });

    res.json({ ok: true, invoiceId: inv.id, remindedAt: new Date().toISOString() });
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
  "/record-payment",
  requireAuth,
  (_req, res) => {
    return res.status(410).json({
      error: {
        code: "OFFLINE_PAYMENTS_DISABLED",
        message: "All rent and tenancy fees must be paid through Lodale. Offline or cash payment recording is disabled.",
      },
      code: "OFFLINE_PAYMENTS_DISABLED",
    });
  }
);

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
