import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}) {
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
        return;
      }
      if (e.key === "Tab" && panel) {
        const items = Array.from(panel.querySelectorAll(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizes = {
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Dialog"}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className={`w-full ${sizes[size] || sizes.md} h-dvh md:h-auto max-h-dvh md:max-h-[90vh] flex flex-col rounded-none md:rounded-[24px] bg-[var(--lodale-surface)] border border-[var(--lodale-border)] shadow-[var(--shadow-lg)] text-[var(--lodale-ink)] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || onClose) && (
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--lodale-border)] shrink-0">
            <div>
              {title && <h2 className="font-display text-xl font-bold">{title}</h2>}
              {description && (
                <p className="mt-1 text-sm text-[var(--lodale-ink-muted)]">{description}</p>
              )}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-[12px] p-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        <div className="flex-1 p-6 overflow-y-auto">{children}</div>
        {footer && (
          <div className="sticky bottom-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--lodale-border)] bg-[var(--lodale-surface)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

