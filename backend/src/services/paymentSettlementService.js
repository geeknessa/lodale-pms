import crypto from "node:crypto";
import { dispatchNotification } from "./notificationDispatcher.js";
import { calculateRefundFeeReversalKobo } from "../utils/fees.js";
import { getNow } from "../utils/clock.js";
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
       SET status = 'needs_review',
           failure_reason = $1,
           needs_review_reason = $1,
           provider_ref = COALESCE($2, provider_ref),
           updated_at = NOW()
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
    await tx.query(
      `INSERT INTO payment_invoices (payment_id, invoice_id, amount_kobo)
       VALUES ($1, $2, $3)
       ON CONFLICT (payment_id, invoice_id) DO NOTHING`,
      [txn.id, inv.id, applyKobo]
    );
    // If this was a move_in invoice and now paid, advance application & tenancy/lease (§7.3.6 & §7.9)
    if (nextStatus === "paid" && String(inv.invoice_type || "").toLowerCase() === "move_in") {
      const lagosToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(getNow());
      let startOnOrBeforeToday = false;
      if (inv.lease_id) {
        const { rows: lDateRows } = await tx.query(`SELECT start_date, tenancy_id, unit_id FROM leases WHERE id = $1`, [inv.lease_id]);
        const lRow = lDateRows[0];
        if (lRow?.start_date) {
          const sDate = lRow.start_date instanceof Date
            ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(lRow.start_date)
            : String(lRow.start_date).slice(0, 10);
          startOnOrBeforeToday = sDate <= lagosToday;
        }
        if (startOnOrBeforeToday) {
          await tx.query(
            `UPDATE leases SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW() WHERE id = $1`,
            [inv.lease_id]
          );
          if (lRow?.tenancy_id) {
            await tx.query(
              `UPDATE tenancies SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW()
               WHERE id = $1 AND LOWER(status) IN ('pending', 'awaiting_payment', 'ready')`,
              [lRow.tenancy_id]
            );
          }
          if (lRow?.unit_id) {
            await tx.query(`UPDATE property_units SET status = 'occupied', occupancy = 'occupied' WHERE id = $1`, [lRow.unit_id]);
          }
        } else {
          await tx.query(
            `UPDATE leases SET status = 'ready_for_move_in', updated_at = NOW()
             WHERE id = $1 AND LOWER(COALESCE(status, '')) IN ('fully_signed', 'signed', 'executed', 'sent')`,
            [inv.lease_id]
          );
          await tx.query(
            `UPDATE tenancies SET status = 'ready', updated_at = NOW()
             WHERE id IN (SELECT tenancy_id FROM leases WHERE id = $1 AND tenancy_id IS NOT NULL)
               AND LOWER(status) IN ('pending', 'awaiting_payment')`,
            [inv.lease_id]
          );
        }
      }
      if (inv.application_id) {
        await tx.query(
          `UPDATE property_applications SET status = $2, updated_at = NOW()
           WHERE id = $1 AND LOWER(status) IN ('awaiting_move_in_payment', 'lease_in_progress', 'ready_for_move_in')`,
          [inv.application_id, startOnOrBeforeToday ? "active" : "ready_for_move_in"]
        );
      }
    }
    if (nextStatus === "paid") {
      try {
        await tx.query("SAVEPOINT sp_resolve_inv_notif");
        await tx.query(
          `UPDATE notifications
           SET resolved_at = COALESCE(resolved_at, NOW()),
               is_read = TRUE,
               read_at = COALESCE(read_at, NOW())
           WHERE user_id = $1
             AND deleted_at IS NULL
             AND resolved_at IS NULL
             AND (
               (entity_type = 'invoice' AND entity_id::text = $2::text)
               OR (reference_type = 'invoice' AND reference_id::text = $2::text)
               OR ($3::text IS NOT NULL AND entity_type = 'lease' AND entity_id::text = $3::text AND category IN ('finance', 'payments'))
               OR type IN ('lease_fully_signed', 'invoice_due', 'invoice_overdue', 'invoice_created')
             )`,
          [txn.tenant_id, inv.id, inv.lease_id || null]
        );
        await tx.query("RELEASE SAVEPOINT sp_resolve_inv_notif");
      } catch {
        await tx.query("ROLLBACK TO SAVEPOINT sp_resolve_inv_notif").catch(() => { });
      }
    }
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

  // Notify active assigned managers with view_financials permission
  const { rows: mgrRows } = await tx.query(
    `SELECT manager_user_id, permissions, property_ids
     FROM manager_access
     WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL`,
    [txn.landlord_id]
  ).catch(() => ({ rows: [] }));
  for (const m of mgrRows) {
    if (m.permissions && m.permissions.view_financials === false) continue;
    await dispatchNotification(
      {
        userId: m.manager_user_id,
        landlordId: txn.landlord_id,
        type: "payment_received",
        eventType: "payment_received",
        title: `Payment received (${receiptNumber})`,
        body: `Rent payment confirmed: ${formatNairaFromKobo(grossKobo)}.`,
        link: `/dashboard/manager/finance/receipts?open=receipt:${receipt.id}`,
        referenceType: "receipt",
        referenceId: receipt.id,
      },
      tx
    );
  }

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

  let ledgerEntry = null;
  if (reversalFeeKobo > 0) {
    const { rows: reversedRows } = await tx.query(
      `INSERT INTO platform_fee_ledger (id, payment_id, landlord_id, fee_kobo, status, created_at, reversed_at, reason)
       VALUES (gen_random_uuid(), $1, $2, $3, 'reversed', NOW(), NOW(), $4)
       RETURNING *`,
      [txn.id, txn.landlord_id, reversalFeeKobo, reason]
    );
    ledgerEntry = reversedRows[0] || null;
  }

  // Create immutable reversal receipt row referencing original receipt (§5.3 / §7.3)
  const { rows: origRcp } = await tx.query(
    `SELECT * FROM receipts WHERE transaction_id = $1 AND reversal_of IS NULL ORDER BY created_at ASC LIMIT 1`,
    [txn.id]
  );
  if (origRcp[0]) {
    const revNum = await nextReceiptNumber(tx, txn.landlord_id);
    const revCode = generateVerificationCode();
    const revNetKobo = Math.max(0, actualRefundKobo - reversalFeeKobo);
    await tx.query(
      `INSERT INTO receipts (
         id, receipt_number, verification_code, invoice_id, transaction_id,
         tenant_id, landlord_id, amount_kobo, platform_fee_bps, fee_basis_kobo,
         platform_fee_kobo, landlord_net_kobo, fee_settings_version,
         payment_method, confirmation_status, reversal_of, reversal_of_id, paid_at, created_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4,
         $5, $6, $7, $8, $9,
         $10, $11, $12,
         'refund', 'reversed', $13, $13, NOW(), NOW()
       )`,
      [
        revNum,
        revCode,
        origRcp[0].invoice_id,
        txn.id,
        origRcp[0].tenant_id,
        origRcp[0].landlord_id,
        actualRefundKobo,
        origRcp[0].platform_fee_bps,
        actualRefundKobo,
        reversalFeeKobo,
        revNetKobo,
        origRcp[0].fee_settings_version,
        origRcp[0].id,
      ]
    );
  }

  return { found: true, reversedFeeKobo: reversalFeeKobo, ledgerEntry };
}
