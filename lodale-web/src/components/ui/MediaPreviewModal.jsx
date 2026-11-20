import { ExternalLink, FileText } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";

function isImageUrl(src = "") {
  const s = String(src).toLowerCase();
  return (
    s.startsWith("data:image/") ||
    /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(s) ||
    s.includes("images.unsplash.com") ||
    s.includes("/assets/")
  );
}

export default function MediaPreviewModal({ item, onClose }) {
  const src = item?.url || item?.dataUrl || "";
  const isImg = isImageUrl(src) || item?.kind === "image";
  const isPdfOrData = src.startsWith("data:application/pdf") || /\.pdf(\?.*)?$/i.test(src);

  return (
    <Modal
      isOpen={Boolean(item)}
      onClose={onClose}
      title={item?.title || "Document Preview"}
      description={item?.subtitle || ""}
      size="xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          {src && (src.startsWith("http") || src.startsWith("data:") || src.startsWith("blob:")) && (
            <a href={src} target="_blank" rel="noreferrer" download={item?.title || "document"}>
              <Button variant="secondary" size="sm">
                <ExternalLink className="h-3.5 w-3.5" /> Open / Download
              </Button>
            </a>
          )}
          <Button size="sm" onClick={onClose}>Close</Button>
        </div>
      }
    >
      {item && (
        <div className="space-y-4">
          {isImg && src ? (
            <div className="flex items-center justify-center rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3">
              <img
                src={src}
                alt={item.title || "Preview"}
                className="max-h-[65vh] w-auto max-w-full rounded-[12px] object-contain"
              />
            </div>
          ) : isPdfOrData && src ? (
            <iframe
              title={item.title || "Document"}
              src={src}
              className="h-[65vh] w-full rounded-[14px] border border-[var(--lodale-border)] bg-white"
            />
          ) : (
            <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lodale-surface)] border border-[var(--lodale-border)]">
                <FileText className="h-6 w-6 text-[var(--lodale-primary)]" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--lodale-ink)]">{item.title || "Uploaded Document"}</p>
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  {item.subtitle || "Document verified and stored on file."}
                </p>
              </div>
              {Array.isArray(item.meta) && item.meta.length > 0 && (
                <div className="mx-auto max-w-md divide-y divide-[var(--lodale-border)] rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-4 text-left text-xs">
                  {item.meta.map((row) => (
                    <div key={row.label} className="flex justify-between py-2 gap-3">
                      <span className="text-[var(--lodale-ink-muted)]">{row.label}</span>
                      <span className="font-medium text-[var(--lodale-ink)] text-right">{row.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

