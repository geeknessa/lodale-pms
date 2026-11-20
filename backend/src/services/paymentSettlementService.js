import crypto from "node:crypto";
import { dispatchNotification } from "./notificationDispatcher.js";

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

/**
 * Idempotent payment settlement path used by BOTH:
 * - POST /api/webhooks/paystack
 * - GET /api/payments/:reference/status (when Paystack Verify reports success)
 * - Dev fake checkout completion
 */
export async function applyPaymentSettlement(
  tx,
  { reference, amountKobo, currency = "NGN", channel = "paystack", providerRef = null }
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
      `SELECT id, receipt_number, verification_code FROM receipts WHERE transaction_id = $1 LIMIT 1`,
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

  await tx.query(
    `UPDATE payment_transactions
     SET status = 'success', channel = $1, provider_ref = COALESCE($2, provider_ref), verified_at = NOW(), updated_at = NOW()
     WHERE id = $3`,
    [channel, providerRef, txn.id]
  );

  // Apply to invoices (oldest due_date first)
  let remainingKobo = Number(txn.amount_kobo);
  const { rows: invRows } = await tx.query(
    `SELECT * FROM rent_invoices WHERE id = ANY($1::uuid[]) ORDER BY due_date ASC FOR UPDATE`,
    [txn.invoice_ids]
  );

  let primaryInvoiceId = invRows[0]?.id || null;
  for (const inv of invRows) {
    if (remainingKobo <= 0) break;
    const dueKobo = Math.max(0, Number(inv.amount_kobo) - Number(inv.paid_amount_kobo || 0));
    const applyKobo = Math.min(remainingKobo, dueKobo);
    const nextPaid = Number(inv.paid_amount_kobo || 0) + applyKobo;
    const nextStatus = nextPaid >= Number(inv.amount_kobo) ? "paid" : "part-paid";

    await tx.query(
      `UPDATE rent_invoices
       SET paid_amount_kobo = $1, status = $2::text, paid_at = CASE WHEN $2::text = 'paid' THEN NOW() ELSE paid_at END, updated_at = NOW()
       WHERE id = $3`,
      [nextPaid, nextStatus, inv.id]
    );
    remainingKobo -= applyKobo;
  }

  // Create gapless sequential receipt
  const receiptNumber = await nextReceiptNumber(tx, txn.landlord_id);
  const verificationCode = generateVerificationCode();

  const { rows: rcpRows } = await tx.query(
    `INSERT INTO receipts (
       id, receipt_number, verification_code, invoice_id, transaction_id,
       tenant_id, landlord_id, amount_kobo, payment_method, confirmation_status, paid_at, created_at
     )
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, 'confirmed', NOW(), NOW())
     RETURNING id, receipt_number, verification_code, amount_kobo, paid_at`,
    [
      receiptNumber,
      verificationCode,
      primaryInvoiceId,
      txn.id,
      txn.tenant_id,
      txn.landlord_id,
      txn.amount_kobo,
      channel,
    ]
  );

  const receipt = rcpRows[0];

  await dispatchNotification(
    {
      userId: txn.tenant_id,
      type: "payment_receipt",
      eventType: "payment_received",
      title: `Payment confirmed (${receiptNumber})`,
      body: `Your payment of ₦${(Number(txn.amount_kobo) / 100).toLocaleString()} has been confirmed.`,
      link: "/dashboard/tenant/receipts",
      referenceType: "receipt",
      referenceId: receipt.id,
    },
    tx
  );

  await dispatchNotification(
    {
      userId: txn.landlord_id,
      landlordId: txn.landlord_id,
      type: "payment_received",
      eventType: "payment_received",
      title: `Rent payment received (${receiptNumber})`,
      body: `Received ₦${(Number(txn.amount_kobo) / 100).toLocaleString()}.`,
      link: "/dashboard/landlord/finance/receipts",
      referenceType: "receipt",
      referenceId: receipt.id,
    },
    tx
  );

  return { found: true, status: "success", receipt };
}

