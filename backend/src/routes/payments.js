import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole, requireVerified } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { calculateFee, estimatePaystackProcessingFeeKobo } from "../utils/fees.js";
import { getActiveFeeSettings, getInvoiceLinesForInvoices } from "../services/billingService.js";
import { initializeTransaction, verifyTransaction } from "../services/paystackClient.js";
import { applyPaymentSettlement } from "../services/paymentSettlementService.js";
import { logWarn } from "../utils/logger.js";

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

    // Reject any client attempt to request partial payment
    if (req.body.partial || req.body.amount || req.body.amountKobo) {
      return res.status(400).json({
        error: "Online payments are always for whole invoices. Partial payment is not supported.",
        code: "PARTIAL_PAYMENT_NOT_SUPPORTED",
      });
    }

    const { rows: invs } = await pool.query(
      `SELECT id, landlord_id, tenant_id, invoice_type, amount_kobo, paid_amount_kobo, status, items, notes
       FROM rent_invoices
       WHERE id = ANY($1::uuid[])`,
      [invoiceIds]
    );

    if (invs.length !== invoiceIds.length) {
      return res.status(404).json({ error: "One or more invoices were not found." });
    }

    const landlordIds = new Set();
    for (const inv of invs) {
      if (String(inv.tenant_id) !== String(req.user.id)) {
        return res.status(403).json({ error: "Forbidden: Invoice belongs to another tenant." });
      }
      if (["paid", "void"].includes(String(inv.status).toLowerCase())) {
        return res.status(400).json({ error: "One or more selected invoices are already paid or void." });
      }
      if (Number(inv.paid_amount_kobo || 0) > 0) {
        return res.status(400).json({ error: "Online payments must settle whole unpaid invoices." });
      }
      landlordIds.add(String(inv.landlord_id));
    }

    if (landlordIds.size !== 1) {
      return res.status(400).json({ error: "Selected invoices must belong to the same landlord." });
    }

    // Prevent double-payment if a prior pending Paystack checkout for any of these invoices already succeeded
    const { rows: priorPending } = await pool.query(
      `SELECT reference FROM payment_transactions
       WHERE tenant_id = $1 AND status IN ('pending', 'initiated') AND invoice_ids && $2::uuid[]
       ORDER BY created_at DESC LIMIT 3`,
      [req.user.id, invoiceIds]
    );
    for (const p of priorPending) {
      const verified = await verifyTransaction(p.reference).catch(() => null);
      if (verified && verified.status === "success") {
        const paystackFeeKobo = verified.fees !== undefined ? Number(verified.fees) : null;
        const settled = await withTransaction((tx) =>
          applyPaymentSettlement(tx, {
            reference: p.reference,
            amountKobo: Number(verified.amount),
            currency: verified.currency || "NGN",
            channel: verified.channel || "paystack",
            providerRef: String(verified.id || verified.reference || ""),
            paystackFeeKobo,
          })
        );
        if (settled.status === "success") {
          return res.status(409).json({
            error: {
              code: "ALREADY_PAID",
              message: `This invoice has already been paid (${settled.receipt?.receipt_number || "receipt issued"}).`,
            },
            code: "ALREADY_PAID",
            receiptNumber: settled.receipt?.receipt_number || null,
          });
        }
      }
    }

    const landlordId = [...landlordIds][0];

    // Snapshot active fee settings AT THIS MOMENT
    const feeSettings = await getActiveFeeSettings(pool);
    const linesByInvoice = await getInvoiceLinesForInvoices(pool, invoiceIds);

    const allLines = [];
    for (const inv of invs) {
      const dbLines = linesByInvoice.get(inv.id);
      if (dbLines && dbLines.length > 0) {
        allLines.push(...dbLines);
      } else {
        // Fallback to invoice_type & full amount_kobo from DB if invoice_lines rows were not populated
        allLines.push({
          invoiceId: inv.id,
          lineType: String(inv.invoice_type || "rent").toLowerCase(),
          description: inv.notes || "Invoice charge",
          amountKobo: Number(inv.amount_kobo),
        });
      }
    }

    const feeCalc = calculateFee({
      lines: allLines,
      bps: feeSettings.platform_fee_bps,
      lineTypes: feeSettings.fee_line_types,
    });

    if (feeCalc.totalKobo <= 0) {
      return res.status(400).json({ error: "Total invoice amount must be greater than zero." });
    }

    const expectedProcessingFeeKobo = estimatePaystackProcessingFeeKobo(feeCalc.totalKobo);
    const feeBelowProcessingCost =
      feeSettings.paystack_fee_bearer === "account" && feeCalc.feeKobo < expectedProcessingFeeKobo;

    if (feeBelowProcessingCost) {
      logWarn("payments.fee_below_processing_cost", {
        landlordId,
        tenantId: req.user.id,
        totalKobo: feeCalc.totalKobo,
        platformFeeKobo: feeCalc.feeKobo,
        expectedProcessingFeeKobo,
        bearer: feeSettings.paystack_fee_bearer,
      });
    }

    const reference = `LDL-PSK-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const { rows: payoutRows } = await pool.query(
      `SELECT paystack_subaccount_code FROM payout_accounts
       WHERE landlord_id = $1 AND is_active = TRUE AND paystack_subaccount_code IS NOT NULL
       LIMIT 1`,
      [landlordId]
    );
    const subaccount = payoutRows[0]?.paystack_subaccount_code || null;

    if (!subaccount && process.env.NODE_ENV === "production") {
      return res.status(400).json({
        error:
          "This landlord has not configured a verified payout account yet. Please ask the landlord to add their payout account in Settings > Fees and payouts.",
        code: "PAYOUT_ACCOUNT_REQUIRED",
      });
    }

    const splitSkipped = !subaccount;

    const psData = await initializeTransaction({
      email: req.user.email,
      amountKobo: feeCalc.totalKobo,
      reference,
      callbackUrl: callbackUrl || process.env.PAYSTACK_CALLBACK_URL || "http://localhost:5173/payments/callback",
      metadata: {
        invoiceIds,
        tenantId: req.user.id,
        landlordId,
        feeSettingsVersion: feeSettings.version,
        platformFeeBps: feeSettings.platform_fee_bps,
        platformFeeKobo: feeCalc.feeKobo,
        landlordNetKobo: feeCalc.netKobo,
      },
      channels,
      subaccount,
      transactionCharge: subaccount ? feeCalc.feeKobo : undefined,
      bearer: feeSettings.paystack_fee_bearer,
    });

    await pool.query(
      `INSERT INTO payment_transactions (
         reference, tenant_id, landlord_id, invoice_ids, amount_kobo,
         platform_fee_bps, fee_basis_kobo, platform_fee_kobo, landlord_net_kobo,
         fee_settings_version, paystack_fee_bearer, fee_below_processing_cost,
         channel, provider, access_code, authorization_url, split_skipped, status, metadata
       )
       VALUES ($1, $2, $3, $4::uuid[], $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'pending', $18)`,
      [
        reference,
        req.user.id,
        landlordId,
        invoiceIds,
        feeCalc.totalKobo,
        feeSettings.platform_fee_bps,
        feeCalc.basisKobo,
        feeCalc.feeKobo,
        feeCalc.netKobo,
        feeSettings.version,
        feeSettings.paystack_fee_bearer,
        feeBelowProcessingCost,
        (channels && channels[0]) || "card",
        process.env.PAYMENTS_PROVIDER || "paystack",
        psData.access_code,
        psData.authorization_url,
        splitSkipped,
        JSON.stringify({
          invoiceIds,
          lineBreakdowns: feeCalc.lineBreakdowns,
          expectedProcessingFeeKobo,
        }),
      ]
    );

    const responsePayload = {
      reference,
      authorizationUrl: psData.authorization_url,
      accessCode: psData.access_code,
      amountKobo: feeCalc.totalKobo,
      splitSkipped,
    };

    if (req.user.role !== "tenant") {
      responsePayload.feeBasisKobo = feeCalc.basisKobo;
      responsePayload.platformFeeBps = feeSettings.platform_fee_bps;
      responsePayload.platformFeeKobo = feeCalc.feeKobo;
      responsePayload.landlordNetKobo = feeCalc.netKobo;
      responsePayload.feeSettingsVersion = feeSettings.version;
      responsePayload.paystackFeeBearer = feeSettings.paystack_fee_bearer;
      responsePayload.feeBelowProcessingCost = feeBelowProcessingCost;
    }

    res.status(201).json(responsePayload);
  })
);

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
        const paystackFeeKobo = verified.fees !== undefined ? Number(verified.fees) : null;
        const reportedSubaccountShareKobo =
          verified.split?.shares?.subaccounts?.[0]?.amount ??
          verified.subaccount_share ??
          null;
        const reportedPlatformShareKobo =
          verified.split?.shares?.integration ??
          null;

        const settled = await withTransaction((tx) =>
          applyPaymentSettlement(tx, {
            reference,
            amountKobo: Number(verified.amount),
            currency: verified.currency || "NGN",
            channel: verified.channel || "paystack",
            providerRef: String(verified.id || verified.reference || ""),
            paystackFeeKobo,
            reportedSubaccountShareKobo,
            reportedPlatformShareKobo,
          })
        );
        return res.json({
          reference,
          status: settled.status,
          receiptId: settled.receipt?.id || null,
          receiptNumber: settled.receipt?.receipt_number || null,
          ...(req.user.role !== "tenant" ? { breakdown: settled.breakdown || null } : {}),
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

// Test-only checkout completion helper (never available in development or production)
if (process.env.NODE_ENV === "test") {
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
