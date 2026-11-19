export default function PageHeader({ title, description, actions, className = "" }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[var(--lodale-border)] ${className}`}>
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[var(--lodale-ink)]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[var(--lodale-ink-muted)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

