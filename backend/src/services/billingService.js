import { pool } from "../db/db.js";
import { koboToNaira, splitRentByPlan } from "../utils/money.js";
import { calculateFee, DEFAULT_FEE_SETTINGS } from "../utils/fees.js";

export async function getActiveFeeSettings(db = pool) {
  try {
    const { rows } = await db.query(
      `SELECT current_value FROM platform_settings WHERE section = 'fees' LIMIT 1`
    );
    const val = rows[0]?.current_value;
    if (!val || typeof val !== "object") return { ...DEFAULT_FEE_SETTINGS };
    return {
      version: Number(val.version || 1),
      platform_fee_bps: Number(val.platform_fee_bps ?? 300),
      fee_line_types: Array.isArray(val.fee_line_types) ? val.fee_line_types : ["rent"],
      paystack_fee_bearer: val.paystack_fee_bearer === "subaccount" ? "subaccount" : "account",
      effective_from: val.effective_from || null,
      disclosure_template: val.disclosure_template || DEFAULT_FEE_SETTINGS.disclosure_template,
    };
  } catch {
    return { ...DEFAULT_FEE_SETTINGS };
  }
}

/**
 * Generates rent invoices idempotently for a lease based on its payment_plan,
 * and populates `invoice_lines` with explicit line_type = 'rent'.
 */
export async function generateInvoicesForLease(tx, lease) {
  const plan = String(lease.payment_plan || "annual").toLowerCase();
  const annualKobo = Number(lease.annual_rent_kobo || lease.rent_kobo || 0);
  if (annualKobo <= 0) return [];

  const feeSettings = await getActiveFeeSettings(tx);
  const installments = splitRentByPlan(annualKobo, plan);
  const monthsPerStep = 12 / installments.length;
  const startDate = new Date(lease.start_date || new Date());
  const created = [];

  for (let idx = 0; idx < installments.length; idx++) {
    const amountKobo = installments[idx];
    const lineDesc = `${plan} rent installment ${idx + 1}/${installments.length}`;
    const lines = [{ lineType: "rent", description: lineDesc, amountKobo }];
    const { feeKobo } = calculateFee({
      lines,
      bps: feeSettings.platform_fee_bps,
      lineTypes: feeSettings.fee_line_types,
    });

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
        JSON.stringify([{ lineType: "rent", type: "rent", description: lineDesc, amountKobo, amount: koboToNaira(amountKobo) }]),
      ]
    );
    if (rows[0]) {
      const inv = rows[0];
      await tx.query(
        `INSERT INTO invoice_lines (id, invoice_id, type, line_type, description, amount_kobo, payee, sort_order, created_at)
         VALUES (gen_random_uuid(), $1, 'rent', 'rent', $2, $3, 'landlord', 0, NOW())`,
        [inv.id, lineDesc, amountKobo]
      );
      created.push(inv);
    }
  }
  return created;
}

export async function getInvoiceLinesForInvoices(db, invoiceIds) {
  const { rows: lineRows } = await db.query(
    `SELECT invoice_id, COALESCE(line_type, LOWER(type::text), 'rent') AS line_type, description, amount_kobo
     FROM invoice_lines
     WHERE invoice_id = ANY($1::uuid[])
     ORDER BY invoice_id, sort_order ASC, created_at ASC`,
    [invoiceIds]
  );

  const byInvoice = new Map();
  for (const r of lineRows) {
    if (!byInvoice.has(r.invoice_id)) byInvoice.set(r.invoice_id, []);
    byInvoice.get(r.invoice_id).push({
      invoiceId: r.invoice_id,
      lineType: r.line_type,
      description: r.description,
      amountKobo: Number(r.amount_kobo),
    });
  }
  return byInvoice;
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
