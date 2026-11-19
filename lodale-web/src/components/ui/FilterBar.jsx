import { useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import Button from "./Button";
import Drawer from "./Drawer";

export default function FilterBar({
  search = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  searchLabel = "Search",
  activeCount = 0,
  onClear,
  children,
  className = "",
}) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  return (
    <>
      <div
        className={`rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-3 md:p-4 space-y-3 ${className}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Search input */}
          <div className={children ? "md:col-span-5 flex flex-col gap-1" : "md:col-span-12 flex flex-col gap-1"}>
            <span className="hidden md:block text-xs font-medium text-[var(--lodale-ink-muted)]">
              {searchLabel}
            </span>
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

              {children && (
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

          {/* Desktop filters */}
          {children && (
            <div className="hidden md:flex md:col-span-7 flex-wrap items-end gap-2.5 [&>select]:h-11 [&>input]:h-11 [&>button]:h-11">
              {children}
              {(activeCount > 0 || (search && onClear)) && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="h-11 px-2 text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Clear filters{activeCount > 0 ? ` (${activeCount})` : ""}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Bottom Sheet */}
      {children && (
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
              ) : <span />}
              <Button variant="primary" size="sm" onClick={() => setMobileFiltersOpen(false)}>
                Apply
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 [&>select]:h-11 [&>input]:h-11 [&>select]:w-full [&>input]:w-full">
            {children}
          </div>
        </Drawer>
      )}
    </>
  );
}
