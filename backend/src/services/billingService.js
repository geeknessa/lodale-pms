import { pool } from "../db/db.js";
import { calcPlatformFeeKobo, koboToNaira, splitRentByPlan } from "../utils/money.js";

/**
 * Generates rent invoices idempotently for a lease based on its payment_plan.
 */
export async function generateInvoicesForLease(tx, lease) {
  const plan = String(lease.payment_plan || "annual").toLowerCase();
  const annualKobo = Number(lease.annual_rent_kobo || lease.rent_kobo || 0);
  if (annualKobo <= 0) return [];

  const installments = splitRentByPlan(annualKobo, plan);
  const monthsPerStep = 12 / installments.length;
  const startDate = new Date(lease.start_date || new Date());
  const created = [];

  for (let idx = 0; idx < installments.length; idx++) {
    const amountKobo = installments[idx];
    const feeKobo = calcPlatformFeeKobo(amountKobo);
    const due = new Date(startDate);
    due.setMonth(due.getMonth() + idx * monthsPerStep);
    const dueStr = due.toISOString().slice(0, 10);
    const periodKey = `${due.getFullYear()}-P${idx + 1}`;
    const invNum = `INV-${due.getFullYear()}-${String(lease.id).slice(0, 4).toUpperCase()}-${idx + 1}`;

    const { rows } = await tx.query(
      `INSERT INTO rent_invoices (
         id, invoice_number, lease_id, property_id, unit_id, tenant_id, landlord_id,
         invoice_type, period_key, subtotal_kobo, lodale_fee_kobo, amount_kobo, paid_amount_kobo,
         amount, subtotal, lodale_fee, grand_total, due_date, issue_date, status, items, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, $6,
         'rent', $7, $8, $9, $8, 0,
         $10, $10, $11, $10, $12, CURRENT_DATE, 'unpaid', $13, NOW()
       )
       ON CONFLICT (lease_id, period_key, invoice_type) WHERE lease_id IS NOT NULL AND period_key IS NOT NULL
       DO NOTHING
       RETURNING *`,
      [
        invNum,
        lease.id,
        lease.property_id,
        lease.unit_id || null,
        lease.tenant_id,
        lease.landlord_id,
        periodKey,
        amountKobo,
        feeKobo,
        koboToNaira(amountKobo),
        koboToNaira(feeKobo),
        dueStr,
        JSON.stringify([{ description: `${plan} rent installment ${idx + 1}/${installments.length}`, amountKobo }]),
      ]
    );
    if (rows[0]) created.push(rows[0]);
  }
  return created;
}

export async function getTenantBalanceKobo(tenantId, db = pool) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(GREATEST(0, amount_kobo - paid_amount_kobo)), 0)::bigint AS balance_kobo
     FROM rent_invoices
     WHERE tenant_id = $1 AND LOWER(status) IN ('overdue', 'pending', 'unpaid', 'part-paid', 'part_paid', 'sent')`,
    [tenantId]
  );
  return Number(rows[0]?.balance_kobo || 0);
}

export async function getTenantNextRentDue(tenantId, db = pool) {
  const { rows } = await db.query(
    `SELECT *
     FROM rent_invoices
     WHERE tenant_id = $1
       AND LOWER(status) NOT IN ('paid', 'void', 'overdue')
       AND due_date >= CURRENT_DATE - INTERVAL '1 day'
     ORDER BY due_date ASC
     LIMIT 1`,
    [tenantId]
  );
  if (rows.length === 0) return null;
  const inv = rows[0];
  const daysUntil = Math.max(0, Math.ceil((new Date(inv.due_date).getTime() - Date.now()) / 86400000));
  return { ...inv, daysUntil };
}

