import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Card from "./Card";

const STATE_STYLES = {
  neutral: "bg-[var(--lodale-surface-muted)] text-[var(--lodale-ink)]",
  success: "bg-[var(--lodale-success-soft)] text-[var(--lodale-success)]",
  warning: "bg-[var(--lodale-warning-soft)] text-[var(--lodale-warning)]",
  danger: "bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)]",
  info: "bg-[var(--lodale-info-soft)] text-[var(--lodale-info)]",
};

export default function StatCard({
  icon: Icon,
  label,
  value,
  change,
  changeDirection = "up",
  action,
  state = "neutral",
  className = "",
}) {
  return (
    <Card className={`h-full flex flex-col justify-between gap-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--lodale-ink-muted)]">{label}</span>
        {Icon && (
          <span className={`inline-flex h-9 w-9 items-center justify-center rounded-[12px] ${STATE_STYLES[state] || STATE_STYLES.neutral}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="text-2xl font-bold tracking-tight text-[var(--lodale-ink)] tabular-nums">
          {value}
        </div>
        {change && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              changeDirection === "down"
                ? "bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)]"
                : "bg-[var(--lodale-success-soft)] text-[var(--lodale-success)]"
            }`}
          >
            {changeDirection === "down" ? (
              <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            )}
            {change}
          </span>
        )}
      </div>

      {action && <div className="pt-1 border-t border-[var(--lodale-border)]">{action}</div>}
    </Card>
  );
}

