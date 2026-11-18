import { Search } from "lucide-react";

export default function FilterBar({
  search = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  children,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-3 ${className}`}
    >
      <div className="relative flex-1 min-w-[200px]">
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
          className="h-10 w-full rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] pl-9 pr-3 text-sm text-[var(--lodale-ink)] placeholder:text-[var(--lodale-ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
        />
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
