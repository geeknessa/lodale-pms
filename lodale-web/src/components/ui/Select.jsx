import { AlertCircle } from "lucide-react";

export default function Select({
  id,
  label,
  options = [],
  error,
  helperText,
  className = "",
  ...props
}) {
  return (
    <div className="w-full text-left">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium mb-1.5 text-[var(--lodale-ink)]">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`w-full h-10 rounded-[12px] border px-3 text-sm bg-[var(--lodale-surface)] text-[var(--lodale-ink)] border-[var(--lodale-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] ${
          error ? "border-[var(--lodale-danger)]" : ""
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? (
        <p className="mt-1 text-xs font-medium text-[var(--lodale-danger)] flex items-center gap-1">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="mt-1 text-xs text-[var(--lodale-ink-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}
