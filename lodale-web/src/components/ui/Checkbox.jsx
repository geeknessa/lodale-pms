export default function Checkbox({ id, checked = false, onChange, label, disabled = false }) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2 text-sm text-[var(--lodale-ink)] select-none ${
        disabled ? "opacity-50 pointer-events-none" : "cursor-pointer"
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="h-4 w-4 rounded border-[var(--lodale-border)] accent-[var(--lodale-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
      />
      {label && <span>{label}</span>}
    </label>
  );
}

