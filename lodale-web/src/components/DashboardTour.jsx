import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, X } from "lucide-react";
import Button from "./ui/Button";
import { getTourSteps, markTourSeen } from "../config/tours";

function isElementVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findVisibleElement(selector) {
  if (!selector) return null;
  const matches = Array.from(document.querySelectorAll(selector));
  return matches.find(isElementVisible) || null;
}

export default function DashboardTour({
  isOpen,
  onClose,
  role = "landlord",
  pathname = "",
  onOpenMobileMenu,
  onOpenMore,
}) {
  const allSteps = useMemo(() => getTourSteps(role, pathname), [role, pathname]);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const sheetRef = useRef(null);
  const prevFocusRef = useRef(null);
  const touchStartYRef = useRef(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const visibleSteps = useMemo(() => {
    if (!isOpen) return [];
    return allSteps.filter((step) => {
      if (step.requiresDrawer) return true;
      const selector = isMobile ? step.mobileTarget || step.target : step.target;
      return Boolean(findVisibleElement(selector));
    });
  }, [isOpen, allSteps, isMobile]);

  const safeIndex = Math.min(stepIndex, Math.max(0, visibleSteps.length - 1));
  const current = visibleSteps[safeIndex] || null;

  const handleClose = useCallback(() => {
    markTourSeen(role);
    setStepIndex(0);
    onOpenMobileMenu?.(false);
    onOpenMore?.(false);
    onClose?.();
  }, [role, onClose, onOpenMobileMenu, onOpenMore]);

  // Body scroll lock & focus management
  useEffect(() => {
    if (!isOpen) return;
    prevFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => {
      sheetRef.current?.focus();
    }, 30);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === "function") {
        prevFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  // Open/close drawer when step requiresDrawer, and track target rect
  useEffect(() => {
    if (!isOpen || !current) return;

    if (isMobile && current.requiresDrawer === "mobileMenu") {
      onOpenMobileMenu?.(true);
    } else if (isMobile && current.requiresDrawer === "more") {
      onOpenMore?.(true);
    } else if (isMobile) {
      onOpenMobileMenu?.(false);
      onOpenMore?.(false);
    }

    const selector = isMobile ? current.mobileTarget || current.target : current.target;

    const findTarget = (shouldScroll = false) => {
      const el = findVisibleElement(selector);
      if (el) {
        if (shouldScroll) {
          el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
        }
        const rect = el.getBoundingClientRect();
        setTargetRect({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        });
        return;
      }
      setTargetRect(null);
    };

    const rafId = requestAnimationFrame(() => findTarget(true));
    const timerId = setTimeout(() => findTarget(false), 180);
    const onUpdate = () => findTarget(false);
    window.addEventListener("resize", onUpdate);
    window.addEventListener("scroll", onUpdate, true);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener("resize", onUpdate);
      window.removeEventListener("scroll", onUpdate, true);
    };
  }, [isOpen, current, isMobile, onOpenMobileMenu, onOpenMore]);

  useEffect(() => {
    if (!isOpen || visibleSteps.length === 0) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        handleClose();
      } else if (e.key === "ArrowRight") {
        setStepIndex((i) => Math.min(visibleSteps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, visibleSteps.length, handleClose]);

  if (!isOpen || visibleSteps.length === 0 || !current) return null;

  const descriptionText =
    isMobile && current.mobileDescription ? current.mobileDescription : current.description;

  // Compute desktop popover position near spotlight target
  let cardStyle = undefined;
  if (!isMobile && targetRect && typeof window !== "undefined") {
    const popW = 360;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const preferBelow = targetRect.top + targetRect.height + 240 < vh;
    const top = preferBelow
      ? Math.min(vh - 250, targetRect.top + targetRect.height + 12)
      : Math.max(16, targetRect.top - 240);
    const left = Math.min(vw - popW - 16, Math.max(16, targetRect.left));
    cardStyle = { position: "fixed", top: `${top}px`, left: `${left}px`, width: `${popW}px` };
  }

  const mobileBottomClass =
    role === "tenant"
      ? "fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] max-h-[40vh] overflow-y-auto rounded-t-[20px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 shadow-[var(--shadow-lg)] space-y-3"
      : "fixed inset-x-0 bottom-0 z-[60] max-h-[40vh] overflow-y-auto rounded-t-[20px] border-t border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] space-y-3";

  return (
    <div className="fixed inset-0 z-[55]" data-testid="workspace-tour-overlay">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={handleClose} />

      {targetRect && (
        <div
          aria-hidden="true"
          data-testid="tour-highlight-ring"
          className="fixed z-[58] pointer-events-none rounded-[14px] ring-2 ring-[var(--lodale-accent)] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] transition-all duration-200"
          style={{
            top: `${Math.max(4, targetRect.top - 4)}px`,
            left: `${Math.max(4, targetRect.left - 4)}px`,
            width: `${targetRect.width + 8}px`,
            height: `${targetRect.height + 8}px`,
          }}
        />
      )}

      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Workspace Tour"
        data-testid="tour-sheet"
        style={cardStyle}
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          const startY = touchStartYRef.current;
          const endY = e.changedTouches?.[0]?.clientY ?? null;
          touchStartYRef.current = null;
          if (startY !== null && endY !== null && endY - startY > 48) {
            handleClose();
          }
        }}
        className={
          isMobile
            ? mobileBottomClass
            : `${
                cardStyle ? "" : "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px]"
              } z-[60] rounded-[20px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-5 shadow-[var(--shadow-lg)] space-y-4`
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--lodale-primary)] text-white">
              <Compass className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] tabular-nums">
                Step {safeIndex + 1} of {visibleSteps.length}
              </p>
              <h4 className="text-base font-bold text-[var(--lodale-ink)] truncate">{current.title}</h4>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close tour"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--lodale-ink-muted)] leading-relaxed">{descriptionText}</p>

        {/* Step dots */}
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          {visibleSteps.map((s, idx) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex
                  ? "w-4 bg-[var(--lodale-primary)]"
                  : "w-1.5 bg-[var(--lodale-border)]"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--lodale-border)] gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="min-h-[44px] px-4"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={safeIndex === 0}
          >
            Back
          </Button>
          {safeIndex < visibleSteps.length - 1 ? (
            <Button
              size="sm"
              className="min-h-[44px] px-4"
              onClick={() => setStepIndex((i) => Math.min(visibleSteps.length - 1, i + 1))}
            >
              Next
            </Button>
          ) : (
            <Button size="sm" className="min-h-[44px] px-4" onClick={handleClose}>
              Finish Tour
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
