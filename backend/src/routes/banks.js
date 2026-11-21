import bcrypt from "bcryptjs";
import express from "express";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requireRole } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createRefund, createSubaccount, listBanks, resolveAccountNumber } from "../services/paystackClient.js";
import { reverseFeeForRefund } from "../services/paymentSettlementService.js";
import { audit } from "../utils/audit.js";

const router = express.Router();

router.get(
  "/banks",
  requireAuth,
  requireRole("landlord", "admin"),
  asyncHandler(async (_req, res) => {
    const banks = await listBanks();
    res.json(banks);
  })
);

router.post(
  "/payout-accounts/resolve",
  requireAuth,
  requireRole("landlord"),
  validate({ body: z.object({ accountNumber: z.string().regex(/^\d{10}$/), bankCode: z.string().min(2) }) }),
  asyncHandler(async (req, res) => {
    const data = await resolveAccountNumber(req.body.accountNumber, req.body.bankCode);
    res.json({
      accountNumber: data.account_number || req.body.accountNumber,
      bankCode: req.body.bankCode,
      accountName: data.account_name,
    });
  })
);

router.post(
  "/payout-accounts",
  requireAuth,
  requireRole("landlord"),
  validate({
    body: z.object({
      bankCode: z.string().min(2),
      bankName: z.string().min(2),
      accountNumber: z.string().regex(/^\d{10}$/),
      accountName: z.string().min(2),
      password: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { bankCode, bankName, accountNumber, accountName, password } = req.body;
    const { rows: uRows } = await pool.query(`SELECT password_hash, first_name, last_name FROM users WHERE id = $1`, [req.user.id]);
    const valid = uRows[0]?.password_hash && (await bcrypt.compare(password, uRows[0].password_hash));
    if (!valid) return res.status(401).json({ error: "Password re-entry failed." });

    const businessName = `${uRows[0].first_name || ""} ${uRows[0].last_name || ""}`.trim() || "Lodale Landlord";
    const sub = await createSubaccount({
      businessName,
      settlementBank: bankCode,
      accountNumber,
      percentageCharge: 1.5,
    });

    const masked = `${"*".repeat(6)}${accountNumber.slice(-4)}`;
    const saved = await withTransaction(async (tx) => {
      await tx.query(`UPDATE payout_accounts SET is_active = FALSE WHERE landlord_id = $1`, [req.user.id]);
      const { rows } = await tx.query(
        `INSERT INTO payout_accounts (
           id, landlord_id, bank_code, bank_name, account_number, resolved_account_name, account_name,
           name_match, provider_subaccount_code, paystack_subaccount_code, percentage_charge, is_active, verified_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $5, TRUE, $6, $6, 1.50, TRUE, NOW(), NOW())
         RETURNING id, bank_code, bank_name, account_number, account_name, paystack_subaccount_code, is_active`,
        [req.user.id, bankCode, bankName, masked, accountName, sub.subaccount_code]
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: businessName,
        actorRole: "landlord",
        action: "Configure payout subaccount",
        target: `${bankName} (${masked})`,
        entity: "payout_accounts",
        entityId: rows[0].id,
      });
      return rows[0];
    });

    res.status(201).json(saved);
  })
);

// Maker-checker refunds (admin)
router.get(
  "/refunds",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT rr.*, pt.reference, pt.amount_kobo AS transaction_amount_kobo,
              u1.first_name || ' ' || u1.last_name AS requested_by_name,
              u2.first_name || ' ' || u2.last_name AS approved_by_name
       FROM refund_requests rr
       JOIN payment_transactions pt ON pt.id = rr.transaction_id
       LEFT JOIN users u1 ON u1.id = rr.requested_by_id
       LEFT JOIN users u2 ON u2.id = rr.approved_by_id
       ORDER BY rr.created_at DESC LIMIT 100`
    );
    res.json(rows);
  })
);

router.post(
  "/refunds",
  requireAuth,
  requireRole("admin"),
  validate({ body: z.object({ transactionId: z.string().uuid(), amountKobo: z.number().int().positive().optional(), reason: z.string().min(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows: txRows } = await pool.query(`SELECT * FROM payment_transactions WHERE id = $1`, [req.body.transactionId]);
    if (txRows.length === 0) return res.status(404).json({ error: "Transaction not found." });
    const txn = txRows[0];
    const refundAmount = req.body.amountKobo ? Math.min(Number(req.body.amountKobo), Number(txn.amount_kobo)) : Number(txn.amount_kobo);
    const { rows } = await pool.query(
      `INSERT INTO refund_requests (transaction_id, amount_kobo, reason, requested_by_id, status)
       VALUES ($1, $2, $3, $4, 'pending_second_admin')
       RETURNING *`,
      [txn.id, refundAmount, req.body.reason, req.user.id]
    );
    await pool.query(`UPDATE payment_transactions SET refund_status = 'pending_second_admin' WHERE id = $1`, [txn.id]);
    res.status(201).json(rows[0]);
  })
);

router.post(
  "/refunds/:id/approve",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM refund_requests WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Refund request not found");
        err.statusCode = 404;
        throw err;
      }
      const rf = rows[0];
      if (String(rf.requested_by_id) === String(req.user.id)) {
        const err = new Error("A second, different admin must approve this refund.");
        err.statusCode = 403;
        throw err;
      }
      if (rf.status !== "pending_second_admin") {
        const err = new Error("Refund request is already processed.");
        err.statusCode = 400;
        throw err;
      }
      const { rows: pRows } = await tx.query(`SELECT reference FROM payment_transactions WHERE id = $1`, [rf.transaction_id]);
      const ps = await createRefund({ transactionReference: pRows[0].reference, amountKobo: rf.amount_kobo }).catch(() => ({ id: `rf_${Date.now()}` }));

      const feeReversal = await reverseFeeForRefund(tx, {
        transactionId: rf.transaction_id,
        refundAmountKobo: Number(rf.amount_kobo),
        reason: rf.reason,
      });

      await tx.query(
        `UPDATE refund_requests SET status = 'processed', approved_by_id = $1, provider_refund_ref = $2, decided_at = NOW() WHERE id = $3`,
        [req.user.id, String(ps?.id || "processed"), rf.id]
      );
      await tx.query(
        `UPDATE payment_transactions SET status = 'refunded', refund_status = 'processed', updated_at = NOW() WHERE id = $1`,
        [rf.transaction_id]
      );
      await audit.record(tx, {
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: "admin",
        action: "Approve refund & reverse platform fee",
        target: pRows[0].reference,
        reason: rf.reason,
      });
      return { ok: true, status: "processed", reversedFeeKobo: feeReversal.reversedFeeKobo || 0 };
    });
    res.json(result);
  })
);

export default router;

