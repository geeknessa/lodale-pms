import { formatEnumLabel } from "./utils";

const CHIP_VARIANTS = {
  paid: "bg-[var(--lodale-success-soft)] text-[var(--lodale-success)]",
  verified: "bg-[var(--lodale-success-soft)] text-[var(--lodale-success)]",
  due: "bg-[var(--lodale-warning-soft)] text-[var(--lodale-warning)]",
  pending: "bg-[var(--lodale-warning-soft)] text-[var(--lodale-warning)]",
  overdue: "bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)]",
  info: "bg-[var(--lodale-info-soft)] text-[var(--lodale-info)]",
  neutral: "bg-[var(--lodale-neutral-soft)] text-[var(--lodale-ink-muted)]",
};

export function Badge({ children, variant = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        CHIP_VARIANTS[variant] || CHIP_VARIANTS.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusChip({ status = "neutral", label, className = "" }) {
  const normalized = String(status).toLowerCase();
  const variant = CHIP_VARIANTS[normalized] ? normalized : "neutral";
  return (
    <Badge variant={variant} className={className}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label || formatEnumLabel(status)}
    </Badge>
  );
}

export default Badge;

