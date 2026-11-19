import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[var(--lodale-primary)] text-white dark:text-[#07130D] hover:bg-[var(--lodale-primary-hover)] shadow-sm",
  secondary:
    "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] border border-[var(--lodale-border)] hover:bg-[var(--lodale-surface-muted)]",
  ghost:
    "bg-transparent text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)]",
  danger:
    "bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)] border border-[var(--lodale-danger)]/20 hover:opacity-90",
  outline:
    "bg-transparent text-[var(--lodale-primary)] border border-[var(--lodale-primary)] hover:bg-[var(--lodale-primary)]/10",
};

const SIZES = {
  sm: "h-8 px-3 text-xs rounded-[10px] gap-1.5",
  md: "h-10 px-4 text-sm rounded-[12px] gap-2",
  lg: "h-12 px-5 text-base rounded-[12px] gap-2",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  as: As = "button",
  type = "button",
  ...props
}) {
  const base =
    "inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--lodale-bg)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none";

  const compProps = As === "button" ? { type, disabled: disabled || loading } : {};

  return (
    <As
      className={`${base} ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...compProps}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </As>
  );
}

