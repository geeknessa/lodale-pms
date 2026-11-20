import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole, requireVerified } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { calcPlatformFeeKobo } from "../utils/money.js";
import { initializeTransaction, verifyTransaction } from "../services/paystackClient.js";
import { applyPaymentSettlement } from "../services/paymentSettlementService.js";

const router = express.Router();

const initSchema = z.object({
  invoiceIds: z.array(z.string().uuid()).min(1),
  channels: z.array(z.enum(["card", "bank_transfer", "ussd"])).optional(),
  callbackUrl: z.string().optional(),
});

router.post(
  "/initialize",
  requireAuth,
  requireRole("tenant"),
  requireVerified,
  validate({ body: initSchema }),
  asyncHandler(async (req, res) => {
    const { invoiceIds, channels, callbackUrl } = req.body;

    const { rows: invs } = await pool.query(
      `SELECT id, landlord_id, tenant_id, amount_kobo, paid_amount_kobo, status
       FROM rent_invoices
       WHERE id = ANY($1::uuid[])`,
      [invoiceIds]
    );

    if (invs.length !== invoiceIds.length) {
      return res.status(404).json({ error: "One or more invoices were not found." });
    }

    let totalDueKobo = 0;
    const landlordIds = new Set();
    for (const inv of invs) {
      if (String(inv.tenant_id) !== String(req.user.id)) {
        return res.status(403).json({ error: "Forbidden: Invoice belongs to another tenant." });
      }
      if (["paid", "void"].includes(String(inv.status).toLowerCase())) {
        return res.status(400).json({ error: "One or more selected invoices are already paid or void." });
      }
      const due = Math.max(0, Number(inv.amount_kobo) - Number(inv.paid_amount_kobo || 0));
      totalDueKobo += due;
      landlordIds.add(String(inv.landlord_id));
    }

    if (landlordIds.size !== 1 || totalDueKobo <= 0) {
      return res.status(400).json({ error: "Invoices must share one landlord and have a positive balance." });
    }

    const landlordId = [...landlordIds][0];
    const platformFeeKobo = calcPlatformFeeKobo(totalDueKobo);
    const reference = `LDL-PSK-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const { rows: payoutRows } = await pool.query(
      `SELECT paystack_subaccount_code FROM payout_accounts
       WHERE landlord_id = $1 AND is_active = TRUE AND paystack_subaccount_code IS NOT NULL
       LIMIT 1`,
      [landlordId]
    );
    const subaccount = payoutRows[0]?.paystack_subaccount_code || null;

    // ADDITION 2: Production requires landlord subaccount; non-production falls back with split_skipped=true
    if (!subaccount && process.env.NODE_ENV === "production") {
      return res.status(400).json({
        error: "This landlord has not configured a payout account yet. Please contact the landlord to add a payout bank account before paying.",
        code: "PAYOUT_ACCOUNT_REQUIRED",
      });
    }

    const splitSkipped = !subaccount;

    const psData = await initializeTransaction({
      email: req.user.email,
      amountKobo: totalDueKobo,
      reference,
      callbackUrl: callbackUrl || process.env.PAYSTACK_CALLBACK_URL || "http://localhost:5173/payments/callback",
      metadata: { invoiceIds, tenantId: req.user.id, landlordId },
      channels,
      subaccount,
      transactionCharge: subaccount ? platformFeeKobo : undefined,
    });

    await pool.query(
      `INSERT INTO payment_transactions (
         reference, tenant_id, landlord_id, invoice_ids, amount_kobo, platform_fee_kobo,
         channel, provider, access_code, authorization_url, split_skipped, status, metadata
       )
       VALUES ($1, $2, $3, $4::uuid[], $5, $6, $7, $8, $9, $10, $11, 'pending', $12)`,
      [
        reference,
        req.user.id,
        landlordId,
        invoiceIds,
        totalDueKobo,
        platformFeeKobo,
        (channels && channels[0]) || "card",
        process.env.PAYMENTS_PROVIDER || "paystack",
        psData.access_code,
        psData.authorization_url,
        splitSkipped,
        JSON.stringify({ invoiceIds }),
      ]
    );

    res.status(201).json({
      reference,
      authorizationUrl: psData.authorization_url,
      accessCode: psData.access_code,
      amountKobo: totalDueKobo,
      splitSkipped,
    });
  })
);

// ADDITION 1: Verify with Paystack if still pending and run idempotent settlement
router.get(
  "/:reference/status",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { reference } = req.params;
    const { rows } = await pool.query(`SELECT * FROM payment_transactions WHERE reference = $1`, [reference]);
    if (rows.length === 0) return res.status(404).json({ error: "Payment transaction not found." });

    const txn = rows[0];
    if (
      req.user.role !== "admin" &&
      String(txn.tenant_id) !== String(req.user.id) &&
      String(txn.landlord_id) !== String(req.user.id)
    ) {
      return res.status(403).json({ error: "Forbidden" });
    }

    if (txn.status === "pending" || txn.status === "initiated") {
      const verified = await verifyTransaction(reference).catch(() => null);
      if (verified && verified.status === "success") {
        const settled = await withTransaction((tx) =>
          applyPaymentSettlement(tx, {
            reference,
            amountKobo: Number(verified.amount),
            currency: verified.currency || "NGN",
            channel: verified.channel || "paystack",
            providerRef: String(verified.id || verified.reference || ""),
          })
        );
        return res.json({
          reference,
          status: settled.status,
          receiptId: settled.receipt?.id || null,
          receiptNumber: settled.receipt?.receipt_number || null,
        });
      }
      if (verified && ["failed", "abandoned"].includes(String(verified.status).toLowerCase())) {
        await pool.query(
          `UPDATE payment_transactions SET status = 'failed', failure_reason = $1, updated_at = NOW() WHERE id = $2`,
          [verified.gateway_response || "Payment failed", txn.id]
        );
        return res.json({ reference, status: "failed" });
      }
    }

    const { rows: rcpRows } = await pool.query(
      `SELECT id, receipt_number FROM receipts WHERE transaction_id = $1 LIMIT 1`,
      [txn.id]
    );
    res.json({
      reference,
      status: txn.status,
      receiptId: rcpRows[0]?.id || null,
      receiptNumber: rcpRows[0]?.receipt_number || null,
    });
  })
);

// Dev-only fake checkout completion (runs SAME idempotent settlement path as webhook)
if (process.env.NODE_ENV !== "production") {
  router.post(
    "/:reference/fake-complete",
    requireAuth,
    asyncHandler(async (req, res) => {
      const { reference } = req.params;
      const { rows } = await pool.query(`SELECT * FROM payment_transactions WHERE reference = $1`, [reference]);
      if (rows.length === 0) return res.status(404).json({ error: "Payment not found." });
      const txn = rows[0];
      if (String(txn.tenant_id) !== String(req.user.id)) return res.status(403).json({ error: "Forbidden" });

      const settled = await withTransaction((tx) =>
        applyPaymentSettlement(tx, {
          reference,
          amountKobo: Number(txn.amount_kobo),
          currency: "NGN",
          channel: "paystack",
          providerRef: `FAKE-${reference}`,
        })
      );
      res.json({ ok: true, ...settled });
    })
  );
}

export default router;

