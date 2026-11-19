export function Skeleton({ className = "h-4 w-full" }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[12px] bg-[var(--lodale-surface-muted)] ${className}`}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-[24px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-5 space-y-3">
      <Skeleton className="h-3.5 w-1/3" />
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

export function SkeletonTable({ rows = 4 }) {
  return (
    <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 space-y-3">
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export default Skeleton;

