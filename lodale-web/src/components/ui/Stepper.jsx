import { Check } from "lucide-react";

export default function Stepper({ steps = [], currentStep, current, className = "" }) {
  const activeStep = currentStep ?? current ?? 0;
  return (
    <ol className={`flex flex-wrap items-center gap-3 ${className}`}>
      {steps.map((step, idx) => {
        const done = idx < activeStep;
        const active = idx === activeStep;
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors ${done
                  ? "bg-[var(--lodale-success)] text-white"
                  : active
                    ? "bg-[var(--lodale-primary)] text-white dark:text-[#07130D] ring-4 ring-[var(--lodale-primary)]/20"
                    : "bg-[var(--lodale-surface-muted)] text-[var(--lodale-ink-muted)]"
                }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
            </span>
            <span
              className={`text-xs transition-colors ${active
                  ? "text-[var(--lodale-ink)] font-semibold"
                  : done
                    ? "text-[var(--lodale-success)] font-medium"
                    : "text-[var(--lodale-ink-muted)] font-medium"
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

