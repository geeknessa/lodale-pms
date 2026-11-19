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

