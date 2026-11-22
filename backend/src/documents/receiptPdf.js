import crypto from "node:crypto";
import { buildPdfDocument } from "./pdfBuilder.js";
import { amountInWordsNaira, formatNairaFromKobo } from "./leaseTemplate.js";
import { saveValidatedFile } from "../services/storageService.js";

/**
 * Renders a Receipt PDF per §5.3:
 * - viewRole === 'tenant': NEVER includes platform fee or landlord net.
 * - viewRole === 'landlord' | 'manager' | 'admin': includes Gross Paid, Lodale Fee, Landlord Net.
 */
export function buildReceiptPdfBuffer({
  receipt,
  lines = [],
  tenantName = "Tenant",
  landlordName = "Landlord",
  propertyTitle = "Lodale Property",
  unitName = "",
  paymentReference = "",
  brandingFooter = "",
  landlordSignature = "",
  balanceRemainingKobo = 0,
  viewRole = "tenant",
  frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173",
}) {
  const isLandlordView = viewRole !== "tenant";
  const grossKobo = Number(receipt.amount_kobo || 0);
  const feeKobo = Number(receipt.platform_fee_kobo || 0);
  const netKobo = Number(receipt.landlord_net_kobo ?? Math.max(0, grossKobo - feeKobo));
  const feeBps = Number(receipt.platform_fee_bps ?? 300);
  const receiptNo = receipt.receipt_number || receipt.number || "RCP";
  const verifyCode = receipt.verification_code || "";
  const paidDate = new Date(receipt.paid_at || receipt.issued_at || new Date()).toISOString();
  const isReversal = Boolean(receipt.reversal_of || receipt.reversal_of_id);

  const lineTexts =
    lines.length > 0
      ? lines.map((l) => `- ${l.description || l.line_type || "Rent"}: ${formatNairaFromKobo(l.amount_kobo ?? l.amountKobo ?? 0)}`)
      : [`- Rent / Tenancy Payment: ${formatNairaFromKobo(grossKobo)}`];

  const summaryLines = [
    `Amount Paid (Figures): ${formatNairaFromKobo(grossKobo)}`,
    `Amount Paid (Words): ${amountInWordsNaira(grossKobo)}`,
    `Payment Method: ${String(receipt.payment_method || "paystack").toUpperCase()}`,
    `Paystack Reference: ${paymentReference || "N/A"}`,
    `Balance Remaining: ${formatNairaFromKobo(balanceRemainingKobo)}`,
    `Status: ${isReversal ? "REVERSAL" : "PAID"}`,
  ];

  if (isLandlordView) {
    summaryLines.push("--- Landlord Settlement Breakdown ---");
    summaryLines.push(`Gross Collected: ${formatNairaFromKobo(grossKobo)}`);
    summaryLines.push(`Lodale Platform Fee (${(feeBps / 100).toFixed(2)}%): ${formatNairaFromKobo(feeKobo)}`);
    summaryLines.push(`Landlord Net Payout: ${formatNairaFromKobo(netKobo)}`);
  }

  const verifyUrl = `${String(frontendUrl).replace(/\/$/, "")}/verify/${verifyCode}`;

  const sections = [
    {
      heading: "Receipt Particulars",
      body: [
        `Receipt Number: ${receiptNo}`,
        `Date & Time (UTC): ${paidDate}`,
        `Received From: ${tenantName}`,
        `Received By: ${landlordName}`,
        `Property: ${propertyTitle}${unitName ? ` — ${unitName}` : ""}`,
      ],
    },
    {
      heading: "Invoice Lines",
      body: lineTexts,
    },
    {
      heading: "Payment Summary",
      body: summaryLines,
    },
    {
      heading: "Verification & Landlord Signature",
      body: [
        `Verification Code: ${verifyCode}`,
        `Public Verify Link: ${verifyUrl}`,
        `Authorized Landlord Signature: ${landlordSignature || landlordName}`,
        brandingFooter ? `Landlord Note: ${brandingFooter}` : "",
      ].filter(Boolean),
    },
  ];

  return buildPdfDocument({
    title: isReversal ? "PAYMENT RECEIPT REVERSAL" : "PAYMENT RECEIPT",
    subtitle: `Lodale Verified Electronic Receipt  |  ${receiptNo}  |  ${isLandlordView ? "Landlord Copy" : "Tenant Copy"}`,
    sections,
    docNumber: receiptNo,
    verifyUrl,
    watermarkDraft: false,
    footerNote: "This receipt was generated electronically by Lodale",
  });
}

async function fetchReceiptRenderContext(db, receiptId) {
  const { rows } = await db.query(
    `SELECT r.*,
            pt.reference AS payment_reference,
            ri.property_id, ri.unit_id, ri.amount_kobo AS inv_amount_kobo, ri.paid_amount_kobo AS inv_paid_kobo,
            p.title AS property_title,
            pu.unit_name,
            t.first_name || ' ' || t.last_name AS tenant_name,
            l.first_name || ' ' || l.last_name AS landlord_name,
            COALESCE(l.settings_json->'invoice_branding'->>'footerText', ib.footer_text, '') AS branding_footer,
            COALESCE(l.settings_json->'invoice_branding'->>'signatureName', '') AS landlord_signature
     FROM receipts r
     LEFT JOIN payment_transactions pt ON pt.id = r.transaction_id
     LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
     LEFT JOIN properties p ON p.id = ri.property_id
     LEFT JOIN property_units pu ON pu.id = ri.unit_id
     LEFT JOIN users t ON t.id = r.tenant_id
     LEFT JOIN users l ON l.id = r.landlord_id
     LEFT JOIN invoice_branding ib ON ib.landlord_id = r.landlord_id
     WHERE r.id = $1
     LIMIT 1`,
    [receiptId]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  let lines = [];
  if (r.invoice_id) {
    const { rows: lRows } = await db.query(
      `SELECT line_type, description, amount_kobo FROM invoice_lines WHERE invoice_id = $1 ORDER BY sort_order ASC`,
      [r.invoice_id]
    );
    lines = lRows;
  }
  const balanceRemainingKobo = Math.max(0, Number(r.inv_amount_kobo || 0) - Number(r.inv_paid_kobo || 0));
  return { receipt: r, lines, balanceRemainingKobo };
}

/**
 * Ensures the canonical stored tenant receipt PDF exists (receipts/{landlordId}/{number}.pdf)
 * and records pdf_file_id & pdf_sha256 on receipts (allowed once by immutability trigger).
 */
export async function ensureTenantReceiptPdf(db, receiptId) {
  const ctx = await fetchReceiptRenderContext(db, receiptId);
  if (!ctx) return null;
  const r = ctx.receipt;

  if (r.pdf_file_id) {
    const { rows: fRows } = await db.query(`SELECT id, storage_key, sha256, original_name FROM files WHERE id = $1`, [
      r.pdf_file_id,
    ]);
    if (fRows[0]) {
      return { file: fRows[0], sha256: r.pdf_sha256 || fRows[0].sha256, receipt: r };
    }
  }

  const pdf = buildReceiptPdfBuffer({
    receipt: r,
    lines: ctx.lines,
    tenantName: r.tenant_name || "Tenant",
    landlordName: r.landlord_name || "Landlord",
    propertyTitle: r.property_title || "Lodale Property",
    unitName: r.unit_name || "",
    paymentReference: r.payment_reference || "",
    brandingFooter: r.branding_footer || "",
    landlordSignature: r.landlord_signature || r.landlord_name || "Landlord",
    balanceRemainingKobo: ctx.balanceRemainingKobo,
    viewRole: "tenant",
  });

  const safeNum = String(r.receipt_number || r.id).replace(/[^A-Za-z0-9_-]/g, "_");
  const storageKey = `receipts/${r.landlord_id}/${safeNum}.pdf`;
  const saved = saveValidatedFile({
    buffer: pdf.buffer,
    purpose: "receipts",
    customStorageKey: storageKey,
  });

  const { rows: fRows } = await db.query(
    `INSERT INTO files (
       owner_id, purpose, storage_key, original_name, mime, size, size_bytes, sha256, visibility, attached_at
     )
     VALUES ($1, 'receipts', $2, $3, 'application/pdf', $4::int, $4::bigint, $5, 'private', NOW())
     RETURNING id, storage_key, sha256, original_name`,
    [r.landlord_id, saved.storageKey, `${safeNum}.pdf`, saved.sizeBytes, saved.sha256]
  );

  await db.query(`UPDATE receipts SET pdf_file_id = $1, pdf_sha256 = $2 WHERE id = $3 AND pdf_file_id IS NULL`, [
    fRows[0].id,
    saved.sha256,
    r.id,
  ]);

  return { file: fRows[0], sha256: saved.sha256, receipt: r };
}

/**
 * Renders the landlord/manager/admin receipt copy ON DEMAND (showing Gross, Fee, Net)
 * without ever overwriting the stored tenant PDF copy (§5.3.3).
 */
export async function renderOnDemandLandlordReceiptPdf(db, receiptId) {
  const ctx = await fetchReceiptRenderContext(db, receiptId);
  if (!ctx) return null;
  const r = ctx.receipt;

  const pdf = buildReceiptPdfBuffer({
    receipt: r,
    lines: ctx.lines,
    tenantName: r.tenant_name || "Tenant",
    landlordName: r.landlord_name || "Landlord",
    propertyTitle: r.property_title || "Lodale Property",
    unitName: r.unit_name || "",
    paymentReference: r.payment_reference || "",
    brandingFooter: r.branding_footer || "",
    landlordSignature: r.landlord_signature || r.landlord_name || "Landlord",
    balanceRemainingKobo: ctx.balanceRemainingKobo,
    viewRole: "landlord",
  });

  const safeNum = String(r.receipt_number || r.id).replace(/[^A-Za-z0-9_-]/g, "_");
  const ephemeralKey = `receipts/landlord-view/${safeNum}-${crypto.randomBytes(6).toString("hex")}.pdf`;
  const saved = saveValidatedFile({
    buffer: pdf.buffer,
    purpose: "receipts",
    customStorageKey: ephemeralKey,
  });
  return { storageKey: saved.storageKey, sha256: saved.sha256, fileName: `${safeNum}-landlord.pdf` };
}
