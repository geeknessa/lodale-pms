import { buildPdfDocument } from "./pdfBuilder.js";

export const LEASE_TEMPLATE_VERSION = "1.0-pending-legal-review";

export const ALLOWED_LEASE_REVISION_FIELDS = [
  "specialConditions",
  "startDate",
  "cautionDepositKobo",
  "noticePeriodDays",
  "graceDays",
  "lateFeeType",
  "lateFeeValue",
  "houseRules",
];

const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function chunkToWords(n) {
  let out = "";
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (hundreds > 0) {
    out += `${ONES[hundreds]} hundred`;
    if (rem > 0) out += " and ";
  }
  if (rem > 0) {
    if (rem < 20) out += ONES[rem];
    else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      out += o > 0 ? `${TENS[t]}-${ONES[o]}` : TENS[t];
    }
  }
  return out;
}

function intToWords(num) {
  if (num === 0) return "zero";
  const scales = ["", "thousand", "million", "billion", "trillion"];
  const parts = [];
  let n = Math.floor(Math.abs(num));
  let scaleIdx = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk > 0) {
      const words = chunkToWords(chunk);
      parts.unshift(scales[scaleIdx] ? `${words} ${scales[scaleIdx]}` : words);
    }
    n = Math.floor(n / 1000);
    scaleIdx++;
  }
  return parts.join(", ");
}

export function amountInWordsNaira(kobo) {
  const totalKobo = Math.max(0, Math.round(Number(kobo || 0)));
  const naira = Math.floor(totalKobo / 100);
  const remKobo = totalKobo % 100;
  const nairaWords = intToWords(naira);
  const cap = nairaWords.charAt(0).toUpperCase() + nairaWords.slice(1);
  if (remKobo === 0) {
    return `${cap} naira only`;
  }
  return `${cap} naira and ${intToWords(remKobo)} kobo only`;
}

export function formatNairaFromKobo(kobo) {
  const n = Number(kobo || 0) / 100;
  return `NGN ${n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildLeaseContent({
  agreementNumber,
  verificationCode,
  versionNo = 1,
  templateVersion = LEASE_TEMPLATE_VERSION,
  landlordName,
  landlordEmail,
  landlordPhone,
  managerName = null,
  managerEmail = null,
  managerPhone = null,
  contactsUnlocked = false,
  tenantName,
  tenantEmail,
  tenantPhone,
  propertyName,
  propertyAddress,
  propertyState,
  unitName,
  startDate,
  endDate,
  paymentPlan = "annual",
  annualRentKobo = 0,
  serviceChargeKobo = 0,
  cautionDepositKobo = 0,
  noticePeriodDays = 30,
  graceDays = 3,
  lateFeeType = "NONE",
  lateFeeValue = 0,
  houseRules = "Standard residential quiet hours, cleanliness, and no unauthorized structural alterations.",
  specialConditions = "None.",
  signatures = [],
}) {
  const rentDisplay = `${formatNairaFromKobo(annualRentKobo)} (${amountInWordsNaira(annualRentKobo)})`;
  const scDisplay = `${formatNairaFromKobo(serviceChargeKobo)}`;
  const depDisplay = `${formatNairaFromKobo(cautionDepositKobo)}`;

  const clauses = [
    {
      id: "clause_1",
      title: "1. Parties and Premises",
      body: `This Residential Tenancy Agreement (${agreementNumber}) is entered into between ${landlordName} ("Landlord") and ${tenantName} ("Tenant") for the residential unit "${unitName || "Main Unit"}" at "${propertyName}", located at ${propertyAddress}${propertyState ? `, ${propertyState}` : ""}, Nigeria ("Premises").`,
    },
    {
      id: "clause_2",
      title: "2. Term and Commencement",
      body: `The tenancy shall commence on ${startDate} and expire on ${endDate}, unless renewed or terminated in accordance with this Agreement and applicable Nigerian tenancy law.`,
    },
    {
      id: "clause_3",
      title: "3. Rent, Service Charge and Caution Deposit",
      body: `Annual Rent: ${rentDisplay}. Payment Plan: ${paymentPlan}. Service Charge: ${scDisplay}. Caution Deposit: ${depDisplay}.`,
    },
    {
      id: "clause_4",
      title: "4. Mandatory Payment Channel (Lodale Only)",
      body: `ALL rent, service charges, caution deposits, and tenancy-related fees under this Agreement MUST be paid exclusively through the Lodale platform. Cash, direct bank transfers outside Lodale, or offline payments are strictly prohibited and will not be recognized as valid settlement on Lodale.`,
    },
    {
      id: "clause_5",
      title: "5. Due Dates, Grace Period and Late Fees",
      body: `Rent invoices are due on the first day of each billing period (Lagos time). Grace period: ${graceDays} day(s). Late fee rule: ${lateFeeType}${Number(lateFeeValue || 0) > 0 ? ` (${lateFeeValue})` : ""}.`,
    },
    {
      id: "clause_6",
      title: "6. Caution Deposit Holding and Return",
      body: `The Caution Deposit of ${depDisplay} shall be reconciled at move-out following a documented inspection. Only itemized, evidenced deductions beyond fair wear and tear may be withheld; the balance is returned to the Tenant.`,
    },
    {
      id: "clause_7",
      title: "7. Permitted Residential Use",
      body: `The Premises shall be used solely as a private residential dwelling by the Tenant and disclosed household occupants. Subletting or commercial operation requires the Landlord's prior written consent.`,
    },
    {
      id: "clause_8",
      title: "8. Landlord's Covenants",
      body: `The Landlord covenants that the Tenant shall peacefully hold and enjoy the Premises during the term without unlawful interruption, and shall maintain the structural integrity and shared utilities of the building.`,
    },
    {
      id: "clause_9",
      title: "9. Tenant's Covenants and Care of Premises",
      body: `The Tenant covenants to keep the interior of the Premises clean and in good tenantable repair (fair wear and tear excepted), pay utility bills attributable to the unit, and promptly report defects through Lodale Maintenance.`,
    },
    {
      id: "clause_10",
      title: "10. Maintenance and Access",
      body: `All maintenance requests shall be logged on Lodale. Except in emergencies, the Landlord or authorized Property Manager shall give at least 24 hours' prior notice before entering the Premises for inspection or repairs.`,
    },
    {
      id: "clause_11",
      title: "11. House Rules",
      body: houseRules || "Standard residential house rules apply.",
    },
    {
      id: "clause_12",
      title: "12. Notice, Renewal and Termination",
      body: `Either party wishing to terminate or not renew at the end of the term shall provide at least ${noticePeriodDays} days' written notice through Lodale, subject to statutory notice periods applicable in the State where the Premises is situated.`,
    },
    {
      id: "clause_13",
      title: "13. Amendments and Addenda",
      body: `Once fully signed by both parties, this Agreement is locked and immutable. Any subsequent modification shall only be effective by a written Addendum executed by both parties on Lodale.`,
    },
    {
      id: "clause_14",
      title: "14. Electronic Execution and Verification",
      body: `The parties consent to electronic execution on Lodale. Authenticity may be verified publicly using code ${verificationCode}.`,
    },
    {
      id: "clause_15",
      title: "15. Special Conditions and Governing Law",
      body: `Special Conditions: ${specialConditions || "None."} Governing Law: Laws of the Federal Republic of Nigeria and the Tenancy Laws of ${propertyState || "Lagos State"}. Template status: ${templateVersion} (Pending legal review).`,
    },
  ];

  const schedules = [
    {
      id: "schedule_1",
      title: "Schedule 1 — Parties & Contact Details",
      body: `Landlord: ${landlordName} (${landlordEmail || "N/A"}, ${landlordPhone || "N/A"})\nTenant: ${tenantName} (${tenantEmail || "N/A"}, ${tenantPhone || "N/A"})`,
    },
    {
      id: "schedule_2",
      title: "Schedule 2 — Property & Unit Particulars",
      body: `Property: ${propertyName}\nAddress: ${propertyAddress}\nUnit: ${unitName || "Main Unit"}`,
    },
    {
      id: "schedule_3",
      title: "Schedule 3 — Financial Summary",
      body: `Annual Rent: ${formatNairaFromKobo(annualRentKobo)}\nPayment Plan: ${paymentPlan}\nService Charge: ${scDisplay}\nCaution Deposit: ${depDisplay}\nNotice Period: ${noticePeriodDays} days`,
    },
    {
      id: "schedule_4",
      title: "Schedule 4 — Contacts, Move-in Inventory & Handover",
      body: [
        contactsUnlocked
          ? `Landlord Contact: ${landlordName || "Landlord"} · Phone: ${landlordPhone || "Not provided"} · Email: ${landlordEmail || "Not provided"}`
          : `Landlord: ${landlordName || "Landlord"} (Phone & email unlocked once both parties sign)`,
        contactsUnlocked && managerName
          ? `Assigned Manager: ${managerName} · Phone: ${managerPhone || "Not provided"} · Email: ${managerEmail || "Not provided"}`
          : null,
        `Inventory, meter readings, and key handover shall be confirmed jointly in the Lodale Move-in Checklist upon commencement.`,
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];

  return {
    templateVersion,
    versionNo,
    legalNotice: "Pending legal review — standard Lodale residential tenancy template.",
    agreementNumber,
    verificationCode,
    clauses,
    schedules,
    signatures,
  };
}

export function computeLeaseDiff(fromVars = {}, toVars = {}) {
  const changes = [];
  for (const field of ALLOWED_LEASE_REVISION_FIELDS) {
    const before = fromVars[field] ?? null;
    const after = toVars[field] ?? null;
    if (String(before) !== String(after)) {
      changes.push({ field, from: before, to: after });
    }
  }
  const summary =
    changes.length === 0
      ? "No material variable changes."
      : changes.map((c) => `${c.field}: "${c.from ?? ""}" -> "${c.to ?? ""}"`).join("; ");
  return { changes, summary };
}

export function renderLeasePdfBuffer({
  leaseContent,
  isExecuted = false,
  signatures = [],
  frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173",
}) {
  const sections = [];
  sections.push({
    heading: "Notice",
    body: leaseContent.legalNotice || "Pending legal review.",
  });
  for (const c of leaseContent.clauses || []) {
    sections.push({ heading: c.title, body: c.body });
  }
  for (const s of leaseContent.schedules || []) {
    sections.push({ heading: s.title, body: s.body });
  }

  const sigLines =
    signatures.length > 0
      ? signatures.map(
        (s) =>
          `${String(s.signer_role || s.signerRole).toUpperCase()}: ${s.typed_name || s.typedName} | Signed: ${new Date(
            s.signed_at || s.signedAt
          ).toISOString()} | Method: ${s.method || "typed_otp"} | IP: ${s.ip || "recorded"}`
      )
      : ["Not yet fully executed."];

  sections.push({
    heading: "Execution Page — Signature Trail",
    body: sigLines,
  });

  const verifyUrl = `${String(frontendUrl).replace(/\/$/, "")}/verify/${leaseContent.verificationCode}`;
  return buildPdfDocument({
    title: `RESIDENTIAL TENANCY AGREEMENT (${isExecuted ? "EXECUTED" : "DRAFT v" + (leaseContent.versionNo || 1)})`,
    subtitle: `Agreement No: ${leaseContent.agreementNumber}  |  Verification Code: ${leaseContent.verificationCode}  |  Template: ${leaseContent.templateVersion}`,
    sections,
    docNumber: leaseContent.agreementNumber,
    verifyUrl,
    watermarkDraft: !isExecuted,
    footerNote: "Generated electronically by Lodale",
  });
}
