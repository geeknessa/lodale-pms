import crypto from "node:crypto";
import { dispatchNotification } from "./notificationDispatcher.js";
import { calculateRefundFeeReversalKobo } from "../utils/fees.js";
export { getActiveFeeSettings } from "./billingService.js";

/**
 * Generates a gapless per-landlord sequential receipt number inside an active DB transaction.
 */
export async function nextReceiptNumber(tx, landlordId) {
  await tx.query(
    `INSERT INTO receipt_counters (landlord_id, last_number) VALUES ($1, 0) ON CONFLICT (landlord_id) DO NOTHING`,
    [landlordId]
  );
  const { rows } = await tx.query(
    `UPDATE receipt_counters SET last_number = last_number + 1, updated_at = NOW()
     WHERE landlord_id = $1
     RETURNING last_number`,
    [landlordId]
  );
  const seq = String(rows[0].last_number).padStart(4, "0");
  const year = new Date().getFullYear();
  return `RCP-${year}-${seq}`;
}

export function generateVerificationCode() {
  return `LD-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

function formatNairaFromKobo(kobo) {
  const naira = Math.round(Number(kobo || 0) / 100);
  return `₦${naira.toLocaleString("en-NG")}`;
}

/**
 * Idempotent payment settlement path used by:
 * - POST /api/webhooks/paystack
 * - GET /api/payments/:reference/status (when Paystack Verify reports success)
 * - Dev fake checkout completion
 */
export async function applyPaymentSettlement(
  tx,
  {
    reference,
    amountKobo,
    currency = "NGN",
    channel = "paystack",
    providerRef = null,
    paystackFeeKobo = null,
    reportedSubaccountShareKobo = null,
    reportedPlatformShareKobo = null,
  }
) {
  const { rows: txnRows } = await tx.query(
    `SELECT * FROM payment_transactions WHERE reference = $1 FOR UPDATE`,
    [reference]
  );
  if (txnRows.length === 0) {
    return { found: false };
  }
  const txn = txnRows[0];

  if (txn.status === "success") {
    const { rows: existingRcp } = await tx.query(
      `SELECT id, receipt_number, verification_code, amount_kobo, platform_fee_kobo, landlord_net_kobo
       FROM receipts
       WHERE transaction_id = $1
       LIMIT 1`,
      [txn.id]
    );
    return {
      found: true,
      alreadySettled: true,
      status: "success",
      receipt: existingRcp[0] || null,
    };
  }

  // Verify currency & amount match DB
  if (
    String(currency).toUpperCase() !== "NGN" ||
    Number(amountKobo) !== Number(txn.amount_kobo)
  ) {
    await tx.query(
      `UPDATE payment_transactions
       SET status = 'needs_review', failure_reason = $1, provider_ref = COALESCE($2, provider_ref), updated_at = NOW()
       WHERE id = $3`,
      [
        `Amount/currency mismatch: expected ${txn.amount_kobo} NGN, got ${amountKobo} ${currency}`,
        providerRef,
        txn.id,
      ]
    );
    return { found: true, status: "needs_review" };
  }

  const grossKobo = Number(txn.amount_kobo);
  const feeKobo = Number(txn.platform_fee_kobo || 0);
  const netKobo = Number(txn.landlord_net_kobo ?? (grossKobo - feeKobo));
  const feeBps = Number(txn.platform_fee_bps ?? 300);
  const basisKobo = Number(txn.fee_basis_kobo ?? grossKobo);
  const feeVersion = Number(txn.fee_settings_version ?? 1);

  // Verify Paystack's reported split if present when split was not skipped
  if (!txn.split_skipped) {
    if (
      reportedPlatformShareKobo !== null &&
      reportedPlatformShareKobo !== undefined &&
      Number(reportedPlatformShareKobo) !== feeKobo
    ) {
      await tx.query(
        `UPDATE payment_transactions
         SET status = 'needs_review', failure_reason = $1, provider_ref = COALESCE($2, provider_ref), updated_at = NOW()
         WHERE id = $3`,
        [
          `Paystack split mismatch: expected platform fee ${feeKobo} kobo, Paystack reported ${reportedPlatformShareKobo} kobo`,
          providerRef,
          txn.id,
        ]
      );
      return { found: true, status: "needs_review" };
    }
    if (
      reportedSubaccountShareKobo !== null &&
      reportedSubaccountShareKobo !== undefined &&
      Number(reportedSubaccountShareKobo) !== netKobo
    ) {
      await tx.query(
        `UPDATE payment_transactions
         SET status = 'needs_review', failure_reason = $1, provider_ref = COALESCE($2, provider_ref), updated_at = NOW()
         WHERE id = $3`,
        [
          `Paystack subaccount share mismatch: expected landlord net ${netKobo} kobo, Paystack reported ${reportedSubaccountShareKobo} kobo`,
          providerRef,
          txn.id,
        ]
      );
      return { found: true, status: "needs_review" };
    }
  }

  await tx.query(
    `UPDATE payment_transactions
     SET status = 'success',
         channel = $1,
         provider_ref = COALESCE($2, provider_ref),
         paystack_fee_kobo = COALESCE($3, paystack_fee_kobo),
         landlord_net_kobo = $4,
         verified_at = NOW(),
         updated_at = NOW()
     WHERE id = $5`,
    [channel, providerRef, paystackFeeKobo !== null ? Number(paystackFeeKobo) : null, netKobo, txn.id]
  );

  // Write append-only platform_fee_ledger entry (idempotent per payment_id for status='earned')
  const { rows: existingLedger } = await tx.query(
    `SELECT id FROM platform_fee_ledger WHERE payment_id = $1 AND status = 'earned' LIMIT 1`,
    [txn.id]
  );
  if (existingLedger.length === 0) {
    await tx.query(
      `INSERT INTO platform_fee_ledger (id, payment_id, landlord_id, fee_kobo, status, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 'earned', NOW())`,
      [txn.id, txn.landlord_id, feeKobo]
    );
  }

  // Apply to invoices (whole-invoice settlement)
  let remainingKobo = grossKobo;
  const { rows: invRows } = await tx.query(
    `SELECT * FROM rent_invoices WHERE id = ANY($1::uuid[]) ORDER BY due_date ASC FOR UPDATE`,
    [txn.invoice_ids]
  );

  const primaryInvoiceId = invRows[0]?.id || null;
  for (const inv of invRows) {
    if (remainingKobo <= 0) break;
    const dueKobo = Math.max(0, Number(inv.amount_kobo) - Number(inv.paid_amount_kobo || 0));
    const applyKobo = Math.min(remainingKobo, dueKobo);
    const nextPaid = Number(inv.paid_amount_kobo || 0) + applyKobo;
    const nextStatus = nextPaid >= Number(inv.amount_kobo) ? "paid" : "part-paid";

    await tx.query(
      `UPDATE rent_invoices
       SET paid_amount_kobo = $1,
           status = $2::text,
           paid_at = CASE WHEN $2::text = 'paid' THEN NOW() ELSE paid_at END,
           updated_at = NOW()
       WHERE id = $3`,
      [nextPaid, nextStatus, inv.id]
    );
    remainingKobo -= applyKobo;
  }

  // Create gapless sequential receipt with gross, fee, and net breakdown
  const receiptNumber = await nextReceiptNumber(tx, txn.landlord_id);
  const verificationCode = generateVerificationCode();

  const { rows: rcpRows } = await tx.query(
    `INSERT INTO receipts (
       id, receipt_number, verification_code, invoice_id, transaction_id,
       tenant_id, landlord_id, amount_kobo, platform_fee_bps, fee_basis_kobo,
       platform_fee_kobo, landlord_net_kobo, fee_settings_version,
       payment_method, confirmation_status, paid_at, created_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4,
       $5, $6, $7, $8, $9,
       $10, $11, $12,
       $13, 'confirmed', NOW(), NOW()
     )
     RETURNING id, receipt_number, verification_code, amount_kobo, platform_fee_bps, fee_basis_kobo, platform_fee_kobo, landlord_net_kobo, paid_at`,
    [
      receiptNumber,
      verificationCode,
      primaryInvoiceId,
      txn.id,
      txn.tenant_id,
      txn.landlord_id,
      grossKobo,
      feeBps,
      basisKobo,
      feeKobo,
      netKobo,
      feeVersion,
      channel,
    ]
  );

  const receipt = rcpRows[0];

  // Tenant notification shows only the amount paid
  await dispatchNotification(
    {
      userId: txn.tenant_id,
      type: "payment_receipt",
      eventType: "payment_received",
      title: `Payment confirmed (${receiptNumber})`,
      body: `Your payment of ${formatNairaFromKobo(grossKobo)} has been confirmed. Paid securely through Lodale.`,
      link: `/dashboard/tenant/receipts?open=receipt:${receipt.id}`,
      referenceType: "receipt",
      referenceId: receipt.id,
    },
    tx
  );

  // Landlord notification shows gross, Lodale fee, and net amount received
  await dispatchNotification(
    {
      userId: txn.landlord_id,
      landlordId: txn.landlord_id,
      type: "payment_received",
      eventType: "payment_received",
      title: `Payment received (${receiptNumber})`,
      body: `Payment received: ${formatNairaFromKobo(grossKobo)}. Lodale fee ${formatNairaFromKobo(feeKobo)}. You receive ${formatNairaFromKobo(netKobo)}.`,
      link: `/dashboard/landlord/finance/receipts?open=receipt:${receipt.id}`,
      referenceType: "receipt",
      referenceId: receipt.id,
    },
    tx
  );

  return {
    found: true,
    status: "success",
    receipt,
    breakdown: {
      grossKobo,
      basisKobo,
      feeKobo,
      netKobo,
      feeBps,
    },
  };
}

/**
 * Appends a proportional 'reversed' row to platform_fee_ledger when a payment is refunded.
 */
export async function reverseFeeForRefund(
  tx,
  { reference = null, transactionId = null, refundAmountKobo = null, reason = "Payment refunded" }
) {
  const { rows } = await tx.query(
    reference
      ? `SELECT * FROM payment_transactions WHERE reference = $1 FOR UPDATE`
      : `SELECT * FROM payment_transactions WHERE id = $1 FOR UPDATE`,
    [reference || transactionId]
  );
  if (rows.length === 0) return { found: false };
  const txn = rows[0];

  const actualRefundKobo =
    refundAmountKobo !== null && refundAmountKobo !== undefined
      ? Number(refundAmountKobo)
      : Number(txn.amount_kobo);

  const reversalFeeKobo = calculateRefundFeeReversalKobo({
    refundAmountKobo: actualRefundKobo,
    paymentAmountKobo: Number(txn.amount_kobo),
    originalFeeKobo: Number(txn.platform_fee_kobo || 0),
  });

  await tx.query(
    `UPDATE payment_transactions
     SET status = 'refunded', refund_status = 'processed', updated_at = NOW()
     WHERE id = $1`,
    [txn.id]
  );

  if (reversalFeeKobo > 0) {
    const { rows: reversedRows } = await tx.query(
      `INSERT INTO platform_fee_ledger (id, payment_id, landlord_id, fee_kobo, status, created_at, reversed_at, reason)
       VALUES (gen_random_uuid(), $1, $2, $3, 'reversed', NOW(), NOW(), $4)
       RETURNING *`,
      [txn.id, txn.landlord_id, reversalFeeKobo, reason]
    );
    return {
      found: true,
      reversedFeeKobo: reversalFeeKobo,
      ledgerEntry: reversedRows[0],
    };
  }

  return { found: true, reversedFeeKobo: 0, ledgerEntry: null };
}
