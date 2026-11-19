import { useState, useRef, useEffect } from "react";
import { Calendar, X } from "lucide-react";

function formatShort(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short" }).format(d);
}

export default function DateRangeFilter({
  from = "",
  to = "",
  onChange,
  label = "Date range",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const summary =
    from && to
      ? `${formatShort(from)} to ${formatShort(to)}`
      : from
        ? `From ${formatShort(from)}`
        : to
          ? `Until ${formatShort(to)}`
          : "Any dates";

  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date(Date.now() - days * 86400000);
    onChange?.({
      from: start.toISOString().slice(0, 10),
      to: end.toISOString().slice(0, 10),
    });
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className={`relative flex flex-col gap-1 ${className}`}>
      {label && (
        <span className="text-xs font-medium text-[var(--lodale-ink-muted)]">{label}</span>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 min-h-[44px] items-center justify-between gap-2 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-3 text-sm text-[var(--lodale-ink)] hover:border-[var(--lodale-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer whitespace-nowrap"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Calendar className="h-4 w-4 text-[var(--lodale-ink-muted)] shrink-0" aria-hidden="true" />
          <span className="truncate">{summary}</span>
        </span>
        {(from || to) && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date range"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.({ from: "", to: "" });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange?.({ from: "", to: "" });
              }
            }}
            className="rounded p-0.5 text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-50 w-72 rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 shadow-[var(--shadow-lg)] space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--lodale-ink-muted)]">
              <span>From</span>
              <input
                type="date"
                value={from}
                onChange={(e) => onChange?.({ from: e.target.value, to })}
                className="h-10 rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-2 text-xs text-[var(--lodale-ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--lodale-ink-muted)]">
              <span>To</span>
              <input
                type="date"
                value={to}
                onChange={(e) => onChange?.({ from, to: e.target.value })}
                className="h-10 rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-2 text-xs text-[var(--lodale-ink)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--lodale-border)]">
            <button
              type="button"
              onClick={() => applyPreset(7)}
              className="rounded-[8px] bg-[var(--lodale-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-primary)] hover:text-white cursor-pointer"
            >
              Last 7 days
            </button>
            <button
              type="button"
              onClick={() => applyPreset(30)}
              className="rounded-[8px] bg-[var(--lodale-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-primary)] hover:text-white cursor-pointer"
            >
              Last 30 days
            </button>
            <button
              type="button"
              onClick={() => {
                onChange?.({ from: "", to: "" });
                setOpen(false);
              }}
              className="ml-auto rounded-[8px] px-2.5 py-1 text-xs font-medium text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

