import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, ExternalLink, Printer, Send } from "lucide-react";
import { Badge, Button, Drawer, formatDate, formatNaira } from "./ui";
import { amountInWords } from "../lib/documents/amountInWords";
import { triggerToast } from "../context/ToastContext";

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

function isDevChannel(method) {
  const m = String(method || "").toLowerCase();
  return m.includes("(dev)") || m.includes("fake") || m.includes("mock");
}

function cleanChannelLabel(method) {
  return String(method || "Bank Transfer")
    .replace(/\s*\(dev\)/i, "")
    .trim() || "Bank Transfer";
}

export default function ReceiptDetailDrawer({
  receipt,
  isOpen,
  onClose,
  onSendReceipt = null,
  viewerRole = "tenant",
}) {
  const navigate = useNavigate();

  if (!receipt) {
    return (
      <Drawer isOpen={Boolean(isOpen)} onClose={onClose} title="Receipt">
        <div />
      </Drawer>
    );
  }

  const amount = Number(receipt.amountNum ?? receipt.grand_total ?? receipt.amount ?? 0);
  const totalDue = Number(receipt.grand_total ?? receipt.amount ?? amount);
  const paidAmount = Number(receipt.paid_amount ?? amount);
  const feeBps = Number(receipt.platform_fee_bps ?? receipt.platformFeeBps ?? 300);
  const feePercentLabel = `${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%`;
  const feeAmount =
    receipt.platform_fee_kobo !== undefined
      ? Number(receipt.platform_fee_kobo) / 100
      : receipt.lodale_fee !== undefined && Number(receipt.lodale_fee) > 0
        ? Number(receipt.lodale_fee)
        : Math.round((paidAmount * feeBps) / 10000);
  const netAmount =
    receipt.landlord_net_kobo !== undefined
      ? Number(receipt.landlord_net_kobo) / 100
      : Math.max(0, paidAmount - feeAmount);
  const showLandlordBreakdown =
    viewerRole === "landlord" || viewerRole === "manager" || viewerRole === "admin" || Boolean(onSendReceipt);
  const isPartPaid =
    String(receipt.status || "").toLowerCase().includes("part") ||
    (totalDue > 0 && paidAmount > 0 && paidAmount < totalDue);
  const balanceAfter = Math.max(0, totalDue - paidAmount);

  const receiptNumber = receipt.receiptNumber || receipt.receipt_number || `RCP-${String(receipt.id || "").slice(-6).toUpperCase()}`;
  const verificationCode = receipt.verificationCode || receipt.verification_code || receipt.code || receiptNumber;
  const paidDate = receipt.paidDate || receipt.paid_at || receipt.updated_at || receipt.created_at;
  const timeStr = formatTime(paidDate);

  const receivedFrom = receipt.tenantDisplay || receipt.tenant_name || receipt.tenantName || "Tenant";
  const receivedBy = receipt.landlordDisplay || receipt.landlord_name || receipt.landlordName || "Lodale Property Owner";
  const branding = receipt.landlord_branding || receipt.landlordBranding || {};
  const logoUrl = branding.logoUrl || "";
  const signatureName = branding.signatureName || receivedBy;
  const footerText = branding.footerText || "";
  const propertyLabel = receipt.propertyDisplay || receipt.property_title || receipt.propertyName || "Property";
  const unitLabel = receipt.unitDisplay || receipt.unit_name || receipt.unit_number || "";
  const methodRaw = receipt.methodDisplay || receipt.payment_method || receipt.method || "Bank Transfer";
  const devFlag = isDevChannel(methodRaw);
  const channelLabel = cleanChannelLabel(methodRaw);
  const reference = receipt.payment_reference || receipt.reference || `REF-${String(receipt.id || "").slice(-6).toUpperCase()}`;
  const periodLabel =
    receipt.period_label ||
    receipt.billing_period ||
    (receipt.due_date ? `Due ${formatDate(receipt.due_date)}` : "Standard Tenancy Period");

  const lineItems = Array.isArray(receipt.items) && receipt.items.length > 0
    ? receipt.items
    : [
        {
          description: receipt.description || `${receipt.typeDisplay || receipt.invoice_type || "Rent"} Payment`,
          amount,
        },
      ];

  const verifyUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/verify/${encodeURIComponent(verificationCode)}`;
  const printPath = `/documents/receipt/${encodeURIComponent(receipt.receipt_id || receipt.id)}/print`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(verificationCode);
      triggerToast(`Verification code ${verificationCode} copied.`, "success");
    } catch {
      triggerToast(`Code: ${verificationCode}`, "info");
    }
  };

  return (
    <Drawer
      isOpen={Boolean(isOpen)}
      onClose={onClose}
      title={receiptNumber}
      description="Official Lodale payment receipt with public QR verification."
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {onSendReceipt && (
            <Button variant="primary" size="sm" onClick={() => onSendReceipt(receipt)}>
              <Send className="h-4 w-4" aria-hidden="true" />
              Send Receipt
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => navigate(printPath)}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(printPath)}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </Button>
          <Button variant="ghost" size="sm" onClick={handleCopyCode}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy code
          </Button>
          <a
            href={`/verify/${encodeURIComponent(verificationCode)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[12px] px-3 py-2 text-xs font-semibold text-[var(--lodale-primary)] hover:bg-[var(--lodale-surface-muted)]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Verify link
          </a>
        </div>
      }
    >
      <div className="space-y-5" data-testid="receipt-detail-drawer">
        {/* Top summary: Logo + Receipt # + Status + Amount in figures & words */}
        <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2">
          {logoUrl && (
            <div className="pb-2 border-b border-[var(--lodale-border)]">
              <img src={logoUrl} alt="Landlord logo" className="h-9 max-w-[140px] object-contain" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-[var(--lodale-ink-muted)]">
              {receiptNumber}
            </span>
            <Badge variant={isPartPaid ? "warning" : "verified"}>
              {isPartPaid ? "PART PAID" : "PAID"}
            </Badge>
          </div>
          <p className="font-display text-3xl font-bold text-[var(--lodale-primary)] tabular-nums">
            {formatNaira(paidAmount)}
          </p>
          <p className="text-xs italic text-[var(--lodale-ink-muted)]">
            {amountInWords(paidAmount)}
          </p>
          <p className="text-xs text-[var(--lodale-ink-muted)] pt-1">
            {paidDate ? `${formatDate(paidDate)}${timeStr ? ` · ${timeStr}` : ""}` : "Date unavailable"}
          </p>
          {!showLandlordBreakdown && (
            <p className="text-xs font-semibold text-[var(--lodale-primary)] pt-1">
              Paid securely through Lodale
            </p>
          )}
        </div>

        {showLandlordBreakdown && (
          <div
            data-testid="landlord-fee-breakdown"
            className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 space-y-2 text-sm"
          >
            <div className="flex justify-between gap-4">
              <span className="text-[var(--lodale-ink-muted)]">Rent received</span>
              <span className="font-semibold tabular-nums text-[var(--lodale-ink)]">
                {formatNaira(paidAmount)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[var(--lodale-ink-muted)]">Lodale fee ({feePercentLabel})</span>
              <span className="font-semibold tabular-nums text-[var(--lodale-warning)]">
                -{formatNaira(feeAmount)}
              </span>
            </div>
            <div className="flex justify-between gap-4 pt-2 border-t border-[var(--lodale-border)]">
              <span className="font-semibold text-[var(--lodale-ink)]">You receive</span>
              <span className="font-bold tabular-nums text-[var(--lodale-success)]">
                {formatNaira(netAmount)}
              </span>
            </div>
          </div>
        )}

        {/* Parties & Property */}
        <div className="divide-y divide-[var(--lodale-border)] rounded-[16px] border border-[var(--lodale-border)] px-4 text-sm">
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Received from</span>
            <span className="font-medium text-[var(--lodale-ink)] text-right">{receivedFrom}</span>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Received by</span>
            <span className="font-medium text-[var(--lodale-ink)] text-right">{receivedBy}</span>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Property &amp; unit</span>
            <span className="font-medium text-[var(--lodale-ink)] text-right">
              {propertyLabel}
              {unitLabel && unitLabel !== propertyLabel ? ` · ${unitLabel}` : ""}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Period covered</span>
            <span className="font-medium text-[var(--lodale-ink)] text-right">{periodLabel}</span>
          </div>
          <div className="flex justify-between items-center gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Payment channel</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--lodale-ink)]">
              <span>{channelLabel}</span>
              {devFlag && <Badge variant="warning">DEV</Badge>}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Payment reference</span>
            <span className="font-mono text-xs font-semibold text-[var(--lodale-ink)] text-right break-all">
              {reference}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <span className="text-[var(--lodale-ink-muted)]">Balance after payment</span>
            <span className="font-semibold tabular-nums text-[var(--lodale-ink)]">
              {formatNaira(balanceAfter)}
            </span>
          </div>
        </div>

        {/* Invoice Lines */}
        <div className="rounded-[16px] border border-[var(--lodale-border)] overflow-hidden">
          <div className="bg-[var(--lodale-surface-muted)] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--lodale-ink-muted)] flex justify-between">
            <span>Invoice lines</span>
            <span>Amount</span>
          </div>
          <div className="divide-y divide-[var(--lodale-border)] px-4">
            {lineItems.map((line, i) => (
              <div key={i} className="flex justify-between gap-4 py-2.5 text-xs">
                <span className="text-[var(--lodale-ink)]">{line.description || "Charge"}</span>
                <span className="font-semibold tabular-nums text-[var(--lodale-ink)]">
                  {formatNaira(Number(line.amount || 0))}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Landlord Signature & Branding Note */}
        <div className="flex items-end justify-between gap-4 rounded-[16px] border border-[var(--lodale-border)] px-4 py-3">
          <p className="text-xs text-[var(--lodale-ink-muted)]">
            {footerText || "Issued electronically via Lodale."}
          </p>
          <div className="text-right shrink-0">
            <p className="font-serif italic text-lg text-[var(--lodale-ink)] leading-none border-b border-[var(--lodale-ink-muted)]/40 pb-1 px-2">
              {signatureName}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-[var(--lodale-ink-muted)] mt-1">
              Landlord Signature
            </p>
          </div>
        </div>

        {/* QR & Verification Code below details */}
        <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 flex flex-col items-center gap-2.5 text-center">
          <div className="rounded-[12px] bg-white p-3">
            <QRCodeSVG value={verifyUrl} size={124} />
          </div>
          <p className="text-[11px] uppercase tracking-wider text-[var(--lodale-ink-muted)]">
            Verification Code
          </p>
          <p className="font-mono text-sm font-bold text-[var(--lodale-ink)]">{verificationCode}</p>
          <a
            href={`/verify/${encodeURIComponent(verificationCode)}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline"
          >
            Verify receipt publicly
          </a>
        </div>
      </div>
    </Drawer>
  );
}
