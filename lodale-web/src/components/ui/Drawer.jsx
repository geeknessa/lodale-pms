import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Drawer({ isOpen, onClose, title, description, children, footer }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement;
    const panel = panelRef.current;
    const focusables = panel ? Array.from(panel.querySelectorAll(FOCUSABLE)) : [];
    if (focusables[0]) focusables[0].focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Detail drawer"}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="w-full md:max-w-md h-[92dvh] md:h-full flex flex-col bg-[var(--lodale-surface)] border-t md:border-t-0 md:border-l border-[var(--lodale-border)] rounded-t-[24px] md:rounded-none shadow-[var(--shadow-lg)] text-[var(--lodale-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--lodale-border)]">
          <div>
            {title && <h2 className="font-display text-xl font-bold">{title}</h2>}
            {description && (
              <p className="mt-0.5 text-sm text-[var(--lodale-ink-muted)]">{description}</p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded-[12px] p-1.5 text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

