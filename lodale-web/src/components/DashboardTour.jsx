import { useEffect, useState } from "react";
import { Compass, X } from "lucide-react";
import Button from "./ui/Button";
import { markTourSeen, TOURS_BY_ROLE } from "../config/tours";

export default function DashboardTour({ isOpen, onClose, role = "landlord" }) {
  const steps = TOURS_BY_ROLE[role];
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const current = steps?.[stepIndex];

  useEffect(() => {
    if (!isOpen || !current) return;
    const findTarget = () => {
      const el = current.target ? document.querySelector(current.target) : null;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setTargetRect({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          });
          return;
        }
      }
      setTargetRect(null);
    };
    findTarget();
    window.addEventListener("resize", findTarget);
    window.addEventListener("scroll", findTarget, true);
    return () => {
      window.removeEventListener("resize", findTarget);
      window.removeEventListener("scroll", findTarget, true);
    };
  }, [isOpen, current]);

  useEffect(() => {
    if (!isOpen || !steps) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        markTourSeen(role);
        setStepIndex(0);
        onClose?.();
      } else if (e.key === "ArrowRight") {
        setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, steps, role, onClose]);

  if (!isOpen || !steps || steps.length === 0) return null;

  const handleClose = () => {
    markTourSeen(role);
    setStepIndex(0);
    onClose?.();
  };

  // Compute desktop popover position near spotlight target
  let cardStyle = undefined;
  if (!isMobile && targetRect && typeof window !== "undefined") {
    const popW = 360;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const preferBelow = targetRect.top + targetRect.height + 220 < vh;
    const top = preferBelow
      ? Math.min(vh - 230, targetRect.top + targetRect.height + 12)
      : Math.max(16, targetRect.top - 220);
    const left = Math.min(vw - popW - 16, Math.max(16, targetRect.left));
    cardStyle = { position: "fixed", top: `${top}px`, left: `${left}px`, width: `${popW}px` };
  }

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Tour"
    >
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={handleClose} />

      {!isMobile && targetRect && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none rounded-[14px] ring-2 ring-[var(--lodale-accent)] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] transition-all duration-200"
          style={{
            top: `${Math.max(4, targetRect.top - 4)}px`,
            left: `${Math.max(4, targetRect.left - 4)}px`,
            width: `${targetRect.width + 8}px`,
            height: `${targetRect.height + 8}px`,
          }}
        />
      )}

      <div
        style={cardStyle}
        className={
          isMobile
            ? "fixed inset-x-0 bottom-0 z-50 rounded-t-[24px] border-t border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-5 shadow-[var(--shadow-lg)] space-y-4"
            : `${
                cardStyle ? "" : "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px]"
              } z-50 rounded-[20px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-5 shadow-[var(--shadow-lg)] space-y-4`
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--lodale-primary)] text-white">
              <Compass className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] tabular-nums">
                Step {stepIndex + 1} of {steps.length}
              </p>
              <h4 className="text-base font-bold text-[var(--lodale-ink)]">{current?.title}</h4>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close tour"
            className="rounded-[10px] p-1.5 text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--lodale-ink-muted)] leading-relaxed">{current?.description}</p>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--lodale-border)]">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={stepIndex === 0}
          >
            Previous
          </Button>
          {stepIndex < steps.length - 1 ? (
            <Button size="sm" onClick={() => setStepIndex((i) => i + 1)}>
              Next
            </Button>
          ) : (
            <Button size="sm" onClick={handleClose}>
              Finish Tour
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
