export function ProgressBar({ value = 0, max = 100, label, tone = "primary", className = "" }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / (max || 1)) * 100)));
  const tones = {
    primary: "bg-[var(--lodale-primary)]",
    success: "bg-[var(--lodale-success)]",
    warning: "bg-[var(--lodale-warning)]",
    danger: "bg-[var(--lodale-danger)]",
  };
  const widths = [
    "w-0", "w-[5%]", "w-[10%]", "w-[15%]", "w-[20%]", "w-[25%]", "w-[30%]", "w-[35%]",
    "w-[40%]", "w-[45%]", "w-[50%]", "w-[55%]", "w-[60%]", "w-[65%]", "w-[70%]", "w-[75%]",
    "w-[80%]", "w-[85%]", "w-[90%]", "w-[95%]", "w-full",
  ];
  const widthClass = widths[Math.round(pct / 5)] || "w-0";

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex justify-between text-xs">
          <span className="text-[var(--lodale-ink-muted)]">{label}</span>
          <span className="font-semibold text-[var(--lodale-ink)] tabular-nums">{pct}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-[var(--lodale-surface-muted)]"
      >
        <div className={`h-full rounded-full transition-all duration-300 ${tones[tone] || tones.primary} ${widthClass}`} />
      </div>
    </div>
  );
}

export function ProgressRing({ value = 0, max = 100, size = 64, stroke = 6, label }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / (max || 1)) * 100)));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative inline-flex items-center justify-center">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--lodale-surface-muted)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--lodale-primary)"
            strokeWidth={stroke}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-xs font-bold text-[var(--lodale-ink)] tabular-nums">{pct}%</span>
      </div>
      {label && <span className="text-xs text-[var(--lodale-ink-muted)]">{label}</span>}
    </div>
  );
}

export default ProgressBar;

