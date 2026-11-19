import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import Button from "./Button";
import Drawer from "./Drawer";

export default function FilterBar({
  search = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  searchLabel = "",
  activeCount = 0,
  onClear,
  moreContent,
  children,
  className = "",
}) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDocClick = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [moreOpen]);

  const hasSearch = typeof onSearchChange === "function";
  const hasFilters = Boolean(children || moreContent);

  return (
    <>
      <div
        data-tour="filter-bar"
        className={`rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-3 ${className}`}
      >
        <div className="flex flex-col md:flex-row md:flex-nowrap md:items-end gap-2.5">
          {/* Search input */}
          {hasSearch ? (
            <div className="flex-1 min-w-[180px] flex flex-col gap-1">
              {searchLabel && (
                <span className="hidden md:block text-xs font-medium text-[var(--lodale-ink-muted)]">
                  {searchLabel}
                </span>
              )}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--lodale-ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => onSearchChange?.(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="h-11 min-h-[44px] w-full rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] pl-9 pr-3 text-sm text-[var(--lodale-ink)] placeholder:text-[var(--lodale-ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
                  />
                </div>

                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="md:hidden inline-flex h-11 min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-3 text-sm font-medium text-[var(--lodale-ink)] hover:border-[var(--lodale-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>Filters</span>
                    {activeCount > 0 && (
                      <span className="rounded-full bg-[var(--lodale-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {activeCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          ) : hasFilters ? (
            <div className="flex md:hidden items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="inline-flex h-11 min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-3 text-sm font-medium text-[var(--lodale-ink)] hover:border-[var(--lodale-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filters</span>
                {activeCount > 0 && (
                  <span className="rounded-full bg-[var(--lodale-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {activeCount}
                  </span>
                )}
              </button>
              {activeCount > 0 && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="h-11 px-2 text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                >
                  Clear ({activeCount})
                </button>
              )}
            </div>
          ) : null}

          {/* Desktop single-row filters */}
          {hasFilters && (
            <div className="hidden md:flex md:flex-nowrap md:items-end gap-2.5 shrink-0 [&>select]:h-11 [&>input]:h-11 [&>button]:h-11">
              {children}

              {moreContent && (
                <div ref={moreRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setMoreOpen((o) => !o)}
                    className="inline-flex h-11 min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] px-3 text-sm font-medium text-[var(--lodale-ink)] hover:border-[var(--lodale-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>More</span>
                  </button>
                  {moreOpen && (
                    <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 shadow-[var(--shadow-lg)] space-y-3">
                      {moreContent}
                    </div>
                  )}
                </div>
              )}

              {activeCount > 0 && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="h-11 px-2 text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear ({activeCount})
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Bottom Sheet */}
      {hasFilters && (
        <Drawer
          isOpen={mobileFiltersOpen}
          onClose={() => setMobileFiltersOpen(false)}
          title="Filters"
          description={activeCount > 0 ? `${activeCount} active` : "Refine results"}
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              {onClear ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onClear();
                    setMobileFiltersOpen(false);
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <span />
              )}
              <Button variant="primary" size="sm" onClick={() => setMobileFiltersOpen(false)}>
                Apply
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 [&>select]:h-11 [&>input]:h-11 [&>select]:w-full [&>input]:w-full">
            {children}
            {moreContent && <div className="pt-2 border-t border-[var(--lodale-border)] space-y-3">{moreContent}</div>}
          </div>
        </Drawer>
      )}
    </>
  );
}
