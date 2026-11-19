import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import Button from "./Button";
import EmptyState from "./EmptyState";

export default function Table({
  columns = [],
  data = [],
  keyField = "id",
  pageSize = 10,
  onRowClick,
  rowActions,
  emptyTitle = "No records found",
  emptyText = "There are no items to display yet.",
  emptyAction,
}) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const av = a?.[sortKey];
      const bv = b?.[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [data, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  };

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} text={emptyText} action={emptyAction} />;
  }

  return (
    <div className="space-y-3">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--lodale-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="px-4 py-3">
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-[var(--lodale-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] rounded cursor-pointer"
                    >
                      <span>{col.label}</span>
                      {sortKey === col.key ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
              {rowActions && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--lodale-border)]">
            {pageRows.map((row, idx) => (
              <tr
                key={row?.[keyField] ?? idx}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`${
                  onRowClick
                    ? "cursor-pointer hover:bg-[var(--lodale-surface-muted)]/60"
                    : ""
                } transition-colors`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-[var(--lodale-ink)] ${col.numeric ? "tabular-nums" : ""}`}
                  >
                    {col.render ? col.render(row) : row?.[col.key] ?? "—"}
                  </td>
                ))}
                {rowActions && (
                  <td
                    className="px-4 py-3 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {rowActions(row)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="md:hidden space-y-3">
        {pageRows.map((row, idx) => (
          <div
            key={row?.[keyField] ?? idx}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 space-y-2 shadow-[var(--shadow-sm)] min-w-0"
          >
            {columns.slice(0, 2).map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-3 text-sm min-w-0">
                <span className="text-xs font-medium text-[var(--lodale-ink-muted)] shrink-0">
                  {col.label}
                </span>
                <span className={`min-w-0 break-words text-right text-[var(--lodale-ink)] ${col.numeric ? "tabular-nums" : ""}`}>
                  {col.render ? col.render(row) : row?.[col.key] ?? "—"}
                </span>
              </div>
            ))}
            {rowActions && (
              <div
                className="pt-2 border-t border-[var(--lodale-border)] flex flex-wrap justify-end gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {rowActions(row)}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--lodale-ink-muted)] pt-1">
          <span className="tabular-nums">
            Page {safePage} of {totalPages} ({sorted.length} total)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

