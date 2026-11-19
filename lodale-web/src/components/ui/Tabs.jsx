export default function Tabs({ tabs = [], activeId, value, onChange, className = "" }) {
  const currentId = activeId ?? value;
  return (
    <div className="relative max-w-full overflow-hidden">
      <div
        role="tablist"
        className={`flex max-w-full flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-[12px] bg-[var(--lodale-surface-muted)] p-1 border border-[var(--lodale-border)] ${className}`}
      >
        {tabs.map((tab) => {
          const active = tab.id === currentId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange?.(tab.id)}
              className={`inline-flex shrink-0 min-h-[44px] md:min-h-[36px] items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer ${
                active
                  ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="rounded-full bg-[var(--lodale-neutral-soft)] px-1.5 py-0.5 text-[10px] tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

