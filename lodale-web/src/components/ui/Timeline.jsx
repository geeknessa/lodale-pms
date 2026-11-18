const TONE_DOTS = {
  neutral: "bg-[var(--lodale-ink-muted)]",
  success: "bg-[var(--lodale-success)]",
  warning: "bg-[var(--lodale-warning)]",
  danger: "bg-[var(--lodale-danger)]",
  info: "bg-[var(--lodale-info)]",
};

export default function Timeline({ items = [], className = "" }) {
  return (
    <ol className={`relative border-l border-[var(--lodale-border)] ml-2.5 space-y-5 ${className}`}>
      {items.map((item, idx) => (
        <li key={item.id ?? idx} className="ml-5">
          <span
            className={`absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full ring-4 ring-[var(--lodale-surface)] ${
              TONE_DOTS[item.tone] || TONE_DOTS.neutral
            }`}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-[var(--lodale-ink)]">{item.title}</p>
            {item.time && (
              <time className="text-xs text-[var(--lodale-ink-muted)] tabular-nums">{item.time}</time>
            )}
          </div>
          {item.description && (
            <p className="mt-0.5 text-xs text-[var(--lodale-ink-muted)]">{item.description}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
