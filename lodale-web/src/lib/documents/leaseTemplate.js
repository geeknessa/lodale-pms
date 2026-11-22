import { amountInWords } from "./amountInWords";

export function buildLeaseDocumentModel(lease) {
  if (!lease) return null;
  const isExecuted = Boolean(
    (lease.tenant_signed && lease.landlord_signed) ||
      ["executed", "signed", "ready_for_move_in", "active"].includes(String(lease.status || "").toLowerCase())
  );
  const annualRent = Number(lease.rent_amount || 0);
  const serviceCharge = Number(lease.service_charge || 0);
  const cautionDeposit = Number(lease.caution_deposit || 0);
  const clauses =
    Array.isArray(lease.clauses) && lease.clauses.length > 0
      ? lease.clauses
      : [
          {
            id: "cl-default-1",
            title: "1. Term & Premises",
            text: `The Landlord lets ${lease.property_name || "the premises"}${lease.unit_name ? ` (${lease.unit_name})` : ""} to the Tenant for the agreed fixed term.`,
          },
          {
            id: "cl-default-2",
            title: "2. Rent & Payment Plan",
            text: `Annual rent is ₦${annualRent.toLocaleString("en-NG")} (${amountInWords(annualRent)}) payable under the ${lease.rent_period || "annual"} plan.`,
          },
          {
            id: "cl-default-3",
            title: "3. Covenants & House Rules",
            text: lease.custom_clauses || "The Tenant shall keep the interior in good repair and observe estate quiet hours.",
          },
          {
            id: "cl-default-4",
            title: "4. Platform Payment Exclusivity & Fees (Pending Legal Review)",
            text: "All rent, service charges and other sums payable under this agreement shall be paid only through the Lodale platform. Payment outside the platform is not recognised by Lodale. Lodale deducts a 3% platform fee from rent collected before payout to the Landlord (pending legal review).",
          },
        ];

  const code = lease.verification_code || `AGR-${String(lease.id || "").toUpperCase()}`;
  const branding = lease.landlord_branding || lease.landlordBranding || {};
  return {
    id: lease.id,
    version: lease.version || 1,
    watermark: isExecuted ? "EXECUTED" : "DRAFT",
    isExecuted,
    verificationCode: code,
    verifyPath: `/verify/${encodeURIComponent(code)}`,
    hash: lease.hash || "PENDING-EXECUTION",
    landlordName: lease.landlord_name || "Landlord",
    landlordLogoUrl: branding.logoUrl || "",
    landlordSignatureName: branding.signatureName || lease.landlord_name || "Landlord",
    brandingFooter: branding.footerText || "",
    tenantName: lease.tenant_name || "Tenant",
    propertyName: lease.property_name || lease.propertyName || "Property",
    unitName: lease.unit_name || lease.unit_number || "",
    startDate: lease.start_date,
    endDate: lease.end_date,
    rentPeriod: lease.rent_period || "annual",
    annualRent,
    annualRentWords: amountInWords(annualRent),
    serviceCharge,
    cautionDeposit,
    clauses,
    signatureTrail: Array.isArray(lease.signature_trail) ? lease.signature_trail : [],
    tenantSigned: Boolean(lease.tenant_signed),
    landlordSigned: Boolean(lease.landlord_signed),
  };
}

