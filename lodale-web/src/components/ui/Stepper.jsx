import { Check } from "lucide-react";

export default function Stepper({ steps = [], currentStep = 0, className = "" }) {
  return (
    <ol className={`flex flex-wrap items-center gap-3 ${className}`}>
      {steps.map((step, idx) => {
        const done = idx < currentStep;
        const active = idx === currentStep;
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                done
                  ? "bg-[var(--lodale-success)] text-white"
                  : active
                    ? "bg-[var(--lodale-primary)] text-white dark:text-[#07130D]"
                    : "bg-[var(--lodale-surface-muted)] text-[var(--lodale-ink-muted)]"
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
            </span>
            <span
              className={`text-xs font-medium ${
                active ? "text-[var(--lodale-ink)] font-semibold" : "text-[var(--lodale-ink-muted)]"
              }`}
            >
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
