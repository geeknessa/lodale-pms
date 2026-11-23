import crypto from "node:crypto";
import { saveValidatedFile } from "./storageService.js";
import {
  ALLOWED_LEASE_REVISION_FIELDS,
  LEASE_TEMPLATE_VERSION,
  buildLeaseContent,
  computeLeaseDiff,
  renderLeasePdfBuffer,
} from "../documents/leaseTemplate.js";
import { getActiveFeeSettings } from "./billingService.js";
import { getTenancyContacts } from "./tenancyContactsService.js";
import { calculateFee } from "../utils/fees.js";
import { koboToNaira, splitRentByPlan } from "../utils/money.js";

export async function nextAgreementNumber(tx, year = new Date().getUTCFullYear()) {
  const { rows } = await tx.query(
    `INSERT INTO agreement_counters (year, last_number)
     VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last_number = agreement_counters.last_number + 1
     RETURNING last_number`,
    [year]
  );
  const seq = String(rows[0].last_number).padStart(5, "0");
  return `LDL-TA-${year}-${seq}`;
}

export function generateVerificationCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  let out = "AGR-";
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export async function storePdfAsFile(tx, { ownerId, purpose = "leases", storageKey, originalName, buffer }) {
  const saved = saveValidatedFile({
    buffer,
    purpose,
    customStorageKey: storageKey,
  });
  const { rows } = await tx.query(
    `INSERT INTO files (
       owner_id, purpose, storage_key, original_name, mime, size, size_bytes, sha256, visibility, attached_at
     )
     VALUES ($1, $2, $3, $4, 'application/pdf', $5::int, $5::bigint, $6, 'private', NOW())
     RETURNING *`,
    [ownerId, purpose, saved.storageKey, originalName, saved.sizeBytes, saved.sha256]
  );
  return { file: rows[0], sha256: saved.sha256, storageKey: saved.storageKey };
}

async function fetchLeasePartiesAndProperty(tx, { propertyId, unitId, landlordId, tenantId }) {
  const { rows: uRows } = await tx.query(
    `SELECT id, first_name, last_name, email, COALESCE(phone_number, phone) AS phone, settings_json FROM users WHERE id = ANY($1::uuid[])`,
    [[landlordId, tenantId]]
  );
  const landlord = uRows.find((u) => String(u.id) === String(landlordId)) || {};
  const tenant = uRows.find((u) => String(u.id) === String(tenantId)) || {};
  const landlordBranding = landlord.settings_json?.invoice_branding || {};
  const { rows: pRows } = await tx.query(
    `SELECT id, title, address, address_line1, city, state FROM properties WHERE id = $1`,
    [propertyId]
  );
  const prop = pRows[0] || {};
  let unit = null;
  if (unitId) {
    const { rows: unitRows } = await tx.query(`SELECT * FROM property_units WHERE id = $1`, [unitId]);
    unit = unitRows[0] || null;
  }
  const { rows: rulesRows } = await tx
    .query(`SELECT grace_days, late_fee_type, late_fee_value FROM landlord_rent_rules WHERE landlord_id = $1`, [landlordId])
    .catch(() => ({ rows: [] }));
  const rules = rulesRows[0] || {};

  return {
    landlordName: `${landlord.first_name || ""} ${landlord.last_name || ""}`.trim() || landlord.email || "Landlord",
    landlordSignatureName: landlordBranding.signatureName || `${landlord.first_name || ""} ${landlord.last_name || ""}`.trim() || "Landlord",
    landlordEmail: landlord.email || "",
    landlordPhone: landlord.phone || "",
    tenantName: `${tenant.first_name || ""} ${tenant.last_name || ""}`.trim() || tenant.email || "Tenant",
    tenantEmail: tenant.email || "",
    tenantPhone: tenant.phone || "",
    propertyName: prop.title || "Residential Property",
    propertyAddress: prop.address_line1 || prop.address || prop.city || "Nigeria",
    propertyState: prop.state || "Lagos",
    unitName: unit?.unit_name || "Main Unit",
    unit,
    rules,
  };
}

export async function createDraftLeaseWithVersion(
  tx,
  {
    application = null,
    propertyId,
    unitId = null,
    landlordId,
    tenantId,
    tenancyId = null,
    startDate = null,
    endDate = null,
    paymentPlan = null,
    annualRentKobo = null,
    serviceChargeKobo = null,
    cautionDepositKobo = null,
    specialConditions = null,
    houseRules = null,
    noticePeriodDays = 30,
    createdBy,
  }
) {
  const ctx = await fetchLeasePartiesAndProperty(tx, { propertyId, unitId, landlordId, tenantId });
  const effPlan = String(paymentPlan || ctx.unit?.payment_plan || "annual").toLowerCase().replace("-", "_");
  const effAnnual = Number(annualRentKobo ?? ctx.unit?.annual_rent_kobo ?? 0);
  const effService = Number(serviceChargeKobo ?? ctx.unit?.service_charge_kobo ?? 0);
  const effDeposit = Number(cautionDepositKobo ?? ctx.unit?.caution_deposit_kobo ?? 0);
  const effStart = startDate || new Date().toISOString().slice(0, 10);
  const effEnd =
    endDate ||
    (() => {
      const d = new Date(effStart);
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().slice(0, 10);
    })();
  const effGrace = Number(ctx.rules.grace_days ?? 3);
  const effLateType = String(ctx.rules.late_fee_type || "none").toUpperCase();
  const lateEnum = effLateType === "FLAT" ? "FIXED" : effLateType === "PERCENT" ? "PERCENT" : "NONE";
  const effLateVal = Number(ctx.rules.late_fee_value ?? 0);

  const agreementNumber = await nextAgreementNumber(tx);
  const verificationCode = generateVerificationCode();

  const variables = {
    startDate: effStart,
    endDate: effEnd,
    paymentPlan: effPlan,
    annualRentKobo: effAnnual,
    serviceChargeKobo: effService,
    cautionDepositKobo: effDeposit,
    noticePeriodDays,
    graceDays: effGrace,
    lateFeeType: lateEnum,
    lateFeeValue: effLateVal,
    houseRules: houseRules || "Standard residential quiet hours, cleanliness, and no unauthorized structural alterations.",
    specialConditions: specialConditions || "None.",
  };

  const content = buildLeaseContent({
    agreementNumber,
    verificationCode,
    versionNo: 1,
    templateVersion: LEASE_TEMPLATE_VERSION,
    ...ctx,
    ...variables,
  });
  const termsHash = crypto.createHash("sha256").update(JSON.stringify(content)).digest("hex");

  const periodEnum =
    effPlan === "monthly" ? "MONTHLY" : effPlan === "quarterly" ? "QUARTERLY" : effPlan === "bi_annual" ? "BI_ANNUAL" : "ANNUAL";

  const { rows: leaseRows } = await tx.query(
    `INSERT INTO leases (
       id, tenancy_id, version, property_id, unit_id, tenant_id, landlord_id, application_id,
       agreement_number, verification_code, template_version,
       start_date, end_date, rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
       periods_upfront, caution_deposit_kobo, security_deposit_kobo, service_charge_kobo,
       late_fee_type, late_fee_value, late_fee_grace_days, include_late_fee,
       notice_period_days, house_rules, special_conditions, terms_hash, letting_fee_bps, status, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, 1, $2, $3, $4, $5, $6,
       $7, $8, $9,
       $10, $11, $12, $12, $13, $14::"RentPeriod", $15,
       1, $16, $16, $17,
       $18::"LateFeeType", $19, $20, $21,
       $22, $23, $24, $25, 300, 'draft', NOW()
     )
     RETURNING *`,
    [
      tenancyId,
      propertyId,
      unitId,
      tenantId,
      landlordId,
      application?.id || null,
      agreementNumber,
      verificationCode,
      LEASE_TEMPLATE_VERSION,
      effStart,
      effEnd,
      effAnnual,
      koboToNaira(effAnnual),
      periodEnum,
      effPlan,
      effDeposit,
      effService,
      lateEnum,
      effLateVal,
      effGrace,
      lateEnum !== "NONE",
      noticePeriodDays,
      variables.houseRules,
      variables.specialConditions,
      termsHash,
    ]
  );
  const lease = leaseRows[0];

  const pdf = renderLeasePdfBuffer({ leaseContent: content, isExecuted: false, signatures: [] });
  const stored = await storePdfAsFile(tx, {
    ownerId: landlordId,
    purpose: "leases",
    storageKey: `leases/${lease.id}/v1.pdf`,
    originalName: `${agreementNumber}-v1-draft.pdf`,
    buffer: pdf.buffer,
  });

  const { rows: verRows } = await tx.query(
    `INSERT INTO lease_versions (
       lease_id, version_no, content, variables, change_summary, diff, created_by, pdf_file_id, pdf_sha256
     )
     VALUES ($1, 1, $2::jsonb, $3::jsonb, 'Initial draft generated from template', '[]'::jsonb, $4, $5, $6)
     RETURNING *`,
    [lease.id, JSON.stringify(content), JSON.stringify(variables), createdBy || landlordId, stored.file.id, stored.sha256]
  );

  const { rows: finalLeaseRows } = await tx.query(
    `UPDATE leases SET current_version_id = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [verRows[0].id, lease.id]
  );

  return { lease: finalLeaseRows[0], version: verRows[0] };
}

export async function reviseLeaseVersion(tx, lease, updates, actorId) {
  // Reject any disallowed fields
  const providedKeys = Object.keys(updates || {}).filter((k) => !["note", "changeSummary"].includes(k));
  const disallowed = providedKeys.filter((k) => !ALLOWED_LEASE_REVISION_FIELDS.includes(k));
  if (disallowed.length > 0) {
    const err = new Error(
      `Only allowed lease fields may be revised (${ALLOWED_LEASE_REVISION_FIELDS.join(", ")}). Disallowed: ${disallowed.join(", ")}.`
    );
    err.statusCode = 400;
    err.code = "VALIDATION_ERROR";
    throw err;
  }

  const { rows: prevVerRows } = await tx.query(
    `SELECT * FROM lease_versions WHERE lease_id = $1 ORDER BY version_no DESC LIMIT 1`,
    [lease.id]
  );
  const prevVer = prevVerRows[0];
  const prevVars = prevVer?.variables || {
    startDate: lease.start_date ? new Date(lease.start_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    endDate: lease.end_date ? new Date(lease.end_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    paymentPlan: lease.payment_plan || "annual",
    annualRentKobo: Number(lease.annual_rent_kobo || lease.rent_kobo || 0),
    serviceChargeKobo: Number(lease.service_charge_kobo || 0),
    cautionDepositKobo: Number(lease.caution_deposit_kobo || 0),
    noticePeriodDays: Number(lease.notice_period_days || 30),
    graceDays: Number(lease.late_fee_grace_days ?? 3),
    lateFeeType: String(lease.late_fee_type || "NONE"),
    lateFeeValue: Number(lease.late_fee_value || 0),
    houseRules: lease.house_rules || "",
    specialConditions: lease.special_conditions || "",
  };

  const nextVars = { ...prevVars };
  for (const k of ALLOWED_LEASE_REVISION_FIELDS) {
    if (updates[k] !== undefined) nextVars[k] = updates[k];
  }
  if (updates.startDate) {
    const d = new Date(updates.startDate);
    if (!Number.isNaN(d.getTime())) {
      d.setFullYear(d.getFullYear() + 1);
      nextVars.endDate = d.toISOString().slice(0, 10);
    }
  }

  const nextVersionNo = Number(prevVer?.version_no || lease.version || 1) + 1;
  const { changes, summary } = computeLeaseDiff(prevVars, nextVars);
  const changeSummary = updates.changeSummary || updates.note || summary;

  const ctx = await fetchLeasePartiesAndProperty(tx, {
    propertyId: lease.property_id,
    unitId: lease.unit_id,
    landlordId: lease.landlord_id,
    tenantId: lease.tenant_id,
  });
  const content = buildLeaseContent({
    agreementNumber: lease.agreement_number || (await nextAgreementNumber(tx)),
    verificationCode: lease.verification_code || generateVerificationCode(),
    versionNo: nextVersionNo,
    templateVersion: lease.template_version || LEASE_TEMPLATE_VERSION,
    ...ctx,
    ...nextVars,
  });

  const pdf = renderLeasePdfBuffer({ leaseContent: content, isExecuted: false, signatures: [] });
  const stored = await storePdfAsFile(tx, {
    ownerId: lease.landlord_id,
    purpose: "leases",
    storageKey: `leases/${lease.id}/v${nextVersionNo}.pdf`,
    originalName: `${content.agreementNumber}-v${nextVersionNo}-draft.pdf`,
    buffer: pdf.buffer,
  });

  const { rows: verRows } = await tx.query(
    `INSERT INTO lease_versions (
       lease_id, version_no, content, variables, change_summary, diff, created_by, pdf_file_id, pdf_sha256
     )
     VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6::jsonb, $7, $8, $9)
     RETURNING *`,
    [
      lease.id,
      nextVersionNo,
      JSON.stringify(content),
      JSON.stringify(nextVars),
      changeSummary,
      JSON.stringify(changes),
      actorId,
      stored.file.id,
      stored.sha256,
    ]
  );

  await tx.query(
    `UPDATE lease_change_requests
     SET status = 'resolved', resolved_in_version = $1, resolved_at = NOW()
     WHERE lease_id = $2 AND status = 'open'`,
    [nextVersionNo, lease.id]
  );

  const lateEnum =
    String(nextVars.lateFeeType || "NONE").toUpperCase() === "FLAT"
      ? "FIXED"
      : String(nextVars.lateFeeType || "NONE").toUpperCase() === "PERCENT"
        ? "PERCENT"
        : "NONE";

  const { rows: updatedLease } = await tx.query(
    `UPDATE leases
     SET version = $1,
         current_version_id = $2,
         status = 'revised',
         start_date = $3,
         end_date = $4,
         caution_deposit_kobo = $5,
         security_deposit_kobo = $5,
         notice_period_days = $6,
         late_fee_grace_days = $7,
         late_fee_type = $8::"LateFeeType",
         late_fee_value = $9,
         house_rules = $10,
         special_conditions = $11,
         tenant_signed_at = NULL,
         landlord_signed_at = NULL,
         updated_at = NOW()
     WHERE id = $12
     RETURNING *`,
    [
      nextVersionNo,
      verRows[0].id,
      nextVars.startDate,
      nextVars.endDate,
      Number(nextVars.cautionDepositKobo || 0),
      Number(nextVars.noticePeriodDays || 30),
      Number(nextVars.graceDays || 3),
      lateEnum,
      Number(nextVars.lateFeeValue || 0),
      nextVars.houseRules || null,
      nextVars.specialConditions || null,
      lease.id,
    ]
  );

  return { lease: updatedLease[0], version: verRows[0], diff: changes, changeSummary };
}

/**
 * Generates the Move-in Invoice (first period rent + first period service charge + caution deposit)
 * when a lease becomes fully_signed (§7.4).
 */
export async function createMoveInInvoiceForLease(tx, lease) {
  const plan = String(lease.payment_plan || "annual").toLowerCase();
  const annualKobo = Number(lease.annual_rent_kobo || lease.rent_kobo || 0);
  const serviceAnnualKobo = Number(lease.service_charge_kobo || 0);
  const depositKobo = Number(lease.caution_deposit_kobo || lease.security_deposit_kobo || 0);

  const rentSplits = annualKobo > 0 ? splitRentByPlan(annualKobo, plan) : [0];
  const scSplits = serviceAnnualKobo > 0 ? splitRentByPlan(serviceAnnualKobo, plan) : [0];
  const firstRentKobo = rentSplits[0] || 0;
  const firstScKobo = scSplits[0] || 0;

  const lines = [];
  if (firstRentKobo > 0) lines.push({ lineType: "rent", description: `Move-in rent (${plan}, period 1)`, amountKobo: firstRentKobo });
  if (firstScKobo > 0) lines.push({ lineType: "service_charge", description: `Service charge (${plan}, period 1)`, amountKobo: firstScKobo });
  if (depositKobo > 0) lines.push({ lineType: "deposit", description: "Refundable caution deposit", amountKobo: depositKobo });

  if (lines.length === 0) return null;

  const totalKobo = lines.reduce((s, l) => s + l.amountKobo, 0);
  const feeSettings = await getActiveFeeSettings(tx);
  const { feeKobo } = calculateFee({
    lines,
    bps: feeSettings.platform_fee_bps,
    lineTypes: feeSettings.fee_line_types,
  });

  const dueDate = lease.start_date ? new Date(lease.start_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const year = new Date(dueDate).getUTCFullYear();
  const invNum = `INV-MI-${year}-${String(lease.id).slice(0, 6).toUpperCase()}`;

  const { rows } = await tx.query(
    `INSERT INTO rent_invoices (
       id, invoice_number, lease_id, application_id, property_id, unit_id, tenant_id, landlord_id,
       invoice_type, period_key, subtotal_kobo, lodale_fee_kobo, amount_kobo, paid_amount_kobo,
       amount, subtotal, lodale_fee, grand_total, due_date, issue_date, status, items, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7,
       'move_in', 'MOVE-IN', $8, $9, $8, 0,
       $10, $10, $11, $10, $12, CURRENT_DATE, 'sent', $13::jsonb, NOW()
     )
     ON CONFLICT (lease_id, period_key, invoice_type) WHERE lease_id IS NOT NULL AND period_key IS NOT NULL
     DO NOTHING
     RETURNING *`,
    [
      invNum,
      lease.id,
      lease.application_id || null,
      lease.property_id,
      lease.unit_id || null,
      lease.tenant_id,
      lease.landlord_id,
      totalKobo,
      feeKobo,
      koboToNaira(totalKobo),
      koboToNaira(feeKobo),
      dueDate,
      JSON.stringify(lines.map((l) => ({ ...l, type: l.lineType, amount: koboToNaira(l.amountKobo) }))),
    ]
  );

  const invoice = rows[0];
  if (invoice) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      await tx.query(
        `INSERT INTO invoice_lines (id, invoice_id, type, line_type, description, amount_kobo, payee, sort_order, created_at)
         VALUES (gen_random_uuid(), $1, $2, $2, $3, $4, 'landlord', $5, NOW())`,
        [invoice.id, l.lineType, l.description, l.amountKobo, i]
      );
    }
  }
  return invoice || null;
}

export async function renderAndLockExecutedLease(tx, lease) {
  const { rows: verRows } = await tx.query(
    `SELECT * FROM lease_versions WHERE id = $1 OR lease_id = $2 ORDER BY version_no DESC LIMIT 1`,
    [lease.current_version_id || null, lease.id]
  );
  const currentVer = verRows[0];
  const { rows: sigs } = await tx.query(
    `SELECT * FROM lease_signatures WHERE lease_id = $1 ORDER BY signed_at ASC`,
    [lease.id]
  );

  const contacts = await getTenancyContacts(tx, {
    leases: [{ ...lease, status: "fully_signed" }],
    landlordId: lease.landlord_id,
    propertyId: lease.property_id,
  });

  let content = currentVer?.content;
  if (!content || !content.clauses) {
    const ctx = await fetchLeasePartiesAndProperty(tx, {
      propertyId: lease.property_id,
      unitId: lease.unit_id,
      landlordId: lease.landlord_id,
      tenantId: lease.tenant_id,
    });
    content = buildLeaseContent({
      agreementNumber: lease.agreement_number || (await nextAgreementNumber(tx)),
      verificationCode: lease.verification_code || generateVerificationCode(),
      versionNo: Number(lease.version || 1),
      ...ctx,
      landlordPhone: contacts.landlord?.phone || null,
      landlordEmail: contacts.landlord?.email || ctx.landlordEmail,
      managerName: contacts.manager?.name || null,
      managerPhone: contacts.manager?.phone || null,
      managerEmail: contacts.manager?.email || null,
      contactsUnlocked: true,
      startDate: lease.start_date ? new Date(lease.start_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      endDate: lease.end_date ? new Date(lease.end_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      paymentPlan: lease.payment_plan || "annual",
      annualRentKobo: Number(lease.annual_rent_kobo || lease.rent_kobo || 0),
      serviceChargeKobo: Number(lease.service_charge_kobo || 0),
      cautionDepositKobo: Number(lease.caution_deposit_kobo || 0),
    });
  } else if (Array.isArray(content.schedules)) {
    const contactLines = [
      `Landlord Contact: ${contacts.landlord?.name || "Landlord"} · Phone: ${contacts.landlord?.phone || "Not provided"} · Email: ${contacts.landlord?.email || "Not provided"}`,
      contacts.manager
        ? `Assigned Manager: ${contacts.manager.name} · Phone: ${contacts.manager.phone || "Not provided"} · Email: ${contacts.manager.email || "Not provided"}`
        : null,
      `Inventory, meter readings, and key handover shall be confirmed jointly in the Lodale Move-in Checklist upon commencement.`,
    ]
      .filter(Boolean)
      .join("\n");
    content = {
      ...content,
      schedules: content.schedules.map((s) =>
        s.id === "schedule_4"
          ? { ...s, title: "Schedule 4 — Contacts, Move-in Inventory & Handover", body: contactLines }
          : s
      ),
    };
  }

  const pdf = renderLeasePdfBuffer({ leaseContent: content, isExecuted: true, signatures: sigs });
  const stored = await storePdfAsFile(tx, {
    ownerId: lease.landlord_id,
    purpose: "leases",
    storageKey: `leases/${lease.id}/executed.pdf`,
    originalName: `${content.agreementNumber}-executed.pdf`,
    buffer: pdf.buffer,
  });

  const { rows: updated } = await tx.query(
    `UPDATE leases
     SET status = 'fully_signed',
         agreement_number = COALESCE(agreement_number, $1),
         verification_code = COALESCE(verification_code, $2),
         locked_at = COALESCE(locked_at, NOW()),
         fully_signed_at = COALESCE(fully_signed_at, NOW()),
         executed_pdf_file_id = $3,
         executed_sha256 = $4,
         updated_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [content.agreementNumber, content.verificationCode, stored.file.id, stored.sha256, lease.id]
  );

  return { lease: updated[0], file: stored.file, sha256: stored.sha256 };
}
