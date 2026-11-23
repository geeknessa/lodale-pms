const nairaFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const nairaDecimalFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatNaira(amount, { decimals = false } = {}) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₦0";
  const formatted = (decimals ? nairaDecimalFormatter : nairaFormatter).format(num);
  return formatted.replace("NGN", "₦").trim();
}

export function formatDate(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-NG", options).format(d);
}

const TECHNICAL_PATTERNS = [
  /sql/i,
  /postgres/i,
  /prisma/i,
  /syntaxerror/i,
  /typeerror/i,
  /referenceerror/i,
  /econnrefused/i,
  /enotfound/i,
  /failed to fetch/i,
  /networkerror/i,
  /stack/i,
  /column "/i,
  /relation "/i,
  /violates/i,
  /constraint/i,
];

export function errorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;
  const raw = typeof err === "string" ? err : err?.message || err?.error || "";
  if (!raw || typeof raw !== "string") return fallback;
  if (TECHNICAL_PATTERNS.some((re) => re.test(raw))) {
    return fallback;
  }
  return raw;
}

const PROPERTY_TYPE_LABELS = {
  single_house: "Single house",
  apartment: "Apartment",
  apartment_building: "Apartment building",
  gated_estate: "Gated estate",
  student_hostel: "Student hostel",
  boys_quarters: "Boys quarters",
  commercial_building: "Commercial building",
  duplex: "Duplex",
  flat: "Flat",
  studio: "Studio",
  bungalow: "Bungalow",
  terrace: "Terrace",
};

const ENUM_LABELS = {
  annual: "Annual",
  annually: "Annual",
  bi_annual: "Bi-annual",
  "bi-annual": "Bi-annual",
  quarterly: "Quarterly",
  monthly: "Monthly",
  ready_for_move_in: "Ready for move-in",
  awaiting_move_in_payment: "Awaiting move-in payment",
  fully_signed: "Fully signed",
  under_review: "Under review",
  info_requested: "Info requested",
  offer_sent: "Offer sent",
  offer_accepted: "Offer accepted",
  closed_unit_let: "Closed (unit let)",
};

export function formatEnumLabel(value, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  const raw = String(value).trim();
  const key = raw.toLowerCase();
  if (ENUM_LABELS[key]) return ENUM_LABELS[key];
  const spaced = raw.replace(/_/g, " ").replace(/\s+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

export function formatPropertyType(value, fallback = "Apartment") {
  if (!value) return fallback;
  const key = String(value).trim().toLowerCase().replace(/\s+/g, "_");
  if (PROPERTY_TYPE_LABELS[key]) return PROPERTY_TYPE_LABELS[key];
  return formatEnumLabel(value, fallback);
}

export function toTitleCase(value, fallback = "") {
  if (!value || typeof value !== "string") return fallback;
  return value
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

const UPPER_ACRONYMS = new Set(["FCT", "GRA", "CBD", "VI", "LGA", "NGN", "UK", "USA"]);

export function toNormalAddressCase(value, fallback = "") {
  if (!value || typeof value !== "string") return fallback;
  return value
    .split(",")
    .map((segment) =>
      segment
        .trim()
        .split(/\s+/)
        .map((word) => {
          const clean = word.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
          if (UPPER_ACRONYMS.has(clean)) return word.toUpperCase();
          if (/^\d+[A-Za-z]?$/.test(word)) return word;
          if (/^[A-Z0-9-]{2,}$/.test(word) && word.length > 3) {
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
          }
          return word;
        })
        .join(" ")
    )
    .filter(Boolean)
    .join(", ");
}

