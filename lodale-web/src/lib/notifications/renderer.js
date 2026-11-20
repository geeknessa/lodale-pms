const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function renderTemplate(template, vars = {}, { strict = false, maxLen = 140, fallback = "New account update." } = {}) {
  const src = String(template || "");
  let missing = false;

  const rendered = src.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key];
    if (val === undefined || val === null || String(val).trim() === "") {
      missing = true;
      if (strict) {
        throw new Error(`Missing template variable: {{${key}}}`);
      }
      return "";
    }
    return String(val);
  });

  if (missing && !strict) {
    // If replacing left dangling punctuation/spaces, fall back cleanly if empty
    const cleaned = rendered.replace(/\s{2,}/g, " ").replace(/\s+([.,:])/g, "$1").trim();
    if (!cleaned || cleaned.includes("undefined")) {
      return fallback.slice(0, maxLen);
    }
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
  }

  const normalized = rendered.replace(/\s{2,}/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1)}…`;
}

export function formatShortDate(iso, currentMs = Date.now()) {
  const d = iso ? new Date(iso) : new Date(currentMs);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatRelativeTime(iso, currentMs = Date.now()) {
  if (!iso) return "—";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const diffMs = currentMs - ts;
  if (diffMs < 60000) return "Just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return formatShortDate(iso, currentMs);
}

