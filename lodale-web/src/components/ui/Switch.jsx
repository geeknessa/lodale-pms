export default function Switch({ id, checked = false, onChange, label, disabled = false, "aria-label": ariaLabel }) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 select-none ${disabled ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || (typeof label === "string" ? label : undefined)}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--lodale-bg)] ${
          checked ? "bg-[var(--lodale-primary)]" : "bg-[var(--lodale-surface-muted)] border-[var(--lodale-border)]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#07130D] shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </button>
      {label && <span className="text-sm text-[var(--lodale-ink)]">{label}</span>}
    </label>
  );
}

