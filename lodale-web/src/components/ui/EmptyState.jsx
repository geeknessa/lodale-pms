import { Inbox } from "lucide-react";

export default function EmptyState({
  icon: Icon = Inbox,
  title = "Nothing here yet",
  text = "Items will appear here once available.",
  action,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-[24px] border border-dashed border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-8 md:p-10 ${className}`}
    >
      <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-[16px] bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)]">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-bold text-[var(--lodale-ink)]">{title}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-[var(--lodale-ink-muted)]">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

