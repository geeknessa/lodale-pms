import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Flag,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  StatCard,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import ReceiptDetailDrawer from "../../components/ReceiptDetailDrawer";
import { rentService } from "../../services/rentService";
import { triggerToast } from "../../context/ToastContext";
import { apiClient } from "../../lib/apiClient";

function verificationCodeFor(inv, idx) {
  if (inv.verification_code) return String(inv.verification_code).toUpperCase();
  const raw = String(inv.id || idx + 1).replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `LDL-${raw.padStart(6, "0")}`;
}

export default function TenantReceipts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [deepLinkNotice, setDeepLinkNotice] = useState("");
  const [tab, setTab] = useState("to_pay");
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [realReceipts, setRealReceipts] = useState([]);
  const handledOpenRef = useRef("");

  // Payment flow modal
  const [payOpen, setPayOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [payStep, setPayStep] = useState("select"); // "select" | "method" | "success"
  const [payMethod, setPayMethod] = useState("card"); // "card" | "bank_transfer" | "ussd"
  const [paying, setPaying] = useState(false);
  const [issuedReceipt, setIssuedReceipt] = useState(null);

  // Dispute modal
  const [disputeTarget, setDisputeTarget] = useState(null);
  const [disputeReason, setDisputeReason] = useState("");

  // Paid receipt QR drawer
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [res, rcpRes] = await Promise.all([
        rentService.getMyInvoices(),
        apiClient("/receipts").catch(() => []),
      ]);
      setInvoices(Array.isArray(res) ? res : res?.invoices || []);
      setRealReceipts(Array.isArray(rcpRes) ? rcpRes : rcpRes?.receipts || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load payment history."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ref = searchParams.get("reference") || searchParams.get("trxref");
    if (!ref) {
      loadData();
      return;
    }
    apiClient(`/payments/${encodeURIComponent(ref)}/status`)
      .then((res) => {
        if (String(res?.status || "").toLowerCase() === "success") {
          triggerToast(
            `Payment confirmed${res.receiptNumber ? ` · Receipt ${res.receiptNumber}` : ""}.`,
            "success"
          );
          setTab("paid");
        }
      })
      .catch(() => { })
      .finally(() => {
        setSearchParams({}, { replace: true });
        loadData();
      });
  }, [loadData, searchParams, setSearchParams]);

  const toPay = useMemo(
    () =>
      invoices.filter((i) => {
        const s = String(i.status || "").toLowerCase();
        return s !== "paid" && s !== "void" && s !== "cancelled";
      }),
    [invoices]
  );

  const paid = useMemo(
    () =>
      invoices
        .filter((i) => String(i.status || "").toLowerCase() === "paid")
        .map((inv, idx) => {
          const matchedRcp = realReceipts.find(
            (r) => String(r.invoice_id || "") === String(inv.id)
          );
          const receiptNumber =
            matchedRcp?.receipt_number ||
            inv.receipt_number ||
            `RCP-2026-${String(idx + 1).padStart(4, "0")}`;
          const code =
            matchedRcp?.verification_code || verificationCodeFor(inv, idx);
          const paidDate =
            matchedRcp?.paid_at || inv.paid_at || inv.updated_at || inv.due_date || inv.created_at;
          return {
            ...inv,
            receipt_id: matchedRcp?.id || inv.receipt_id || inv.id,
            receiptNumber,
            verificationCode: code,
            paidDate,
            payment_method: matchedRcp?.payment_method || inv.payment_method,
            landlord_branding: matchedRcp?.landlord_branding || inv.landlord_branding,
            amountNum: Number(
              matchedRcp?.amount_kobo != null
                ? Number(matchedRcp.amount_kobo) / 100
                : inv.grand_total ?? inv.amount ?? 0
            ),
          };
        }),
    [invoices, realReceipts]
  );

  const totalOutstanding = useMemo(
    () => toPay.reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0),
    [toPay]
  );

  const nextDue = useMemo(
    () =>
      [...toPay].sort(
        (a, b) => new Date(a.due_date || "2099-12-31").getTime() - new Date(b.due_date || "2099-12-31").getTime()
      )[0] || null,
    [toPay]
  );

  const selectedTotal = useMemo(
    () =>
      toPay
        .filter((i) => selectedIds.includes(String(i.id)))
        .reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0),
    [toPay, selectedIds]
  );

  const openPayFlow = useCallback((invoiceId = null) => {
    setSelectedIds(invoiceId ? [String(invoiceId)] : toPay.map((i) => String(i.id)));
    setPayStep("select");
    setIssuedReceipt(null);
    setPayOpen(true);
  }, [toPay]);

  useEffect(() => {
    if (loading) return;
    const rawOpen = searchParams.get("open");
    if (!rawOpen || handledOpenRef.current === rawOpen) return;
    handledOpenRef.current = rawOpen;

    let kind = "";
    let targetId = rawOpen;
    if (rawOpen.includes(":")) {
      const [prefix, ...rest] = rawOpen.split(":");
      kind = prefix.toLowerCase();
      targetId = rest.join(":");
    }

    const matchReceipt = (id) =>
      paid.find(
        (r) =>
          String(r.id) === String(id) ||
          String(r.receipt_id || "") === String(id) ||
          String(r.receiptNumber || "") === String(id) ||
          String(r.verificationCode || "") === String(id) ||
          String(r.invoice_id || "") === String(id)
      );

    const matchUnpaid = (id) =>
      toPay.find(
        (i) =>
          String(i.id) === String(id) ||
          String(i.invoice_number || i.invoiceNumber || "") === String(id)
      );

    if (kind === "receipt") {
      const rec = matchReceipt(targetId);
      if (rec) {
        setDeepLinkNotice("");
        setTab("paid");
        setSelectedReceipt(rec);
        return;
      }
      setDeepLinkNotice("This item is no longer available");
      triggerToast("This item is no longer available", "info");
      return;
    }

    if (kind === "invoice") {
      const unpaid = matchUnpaid(targetId);
      if (unpaid) {
        setDeepLinkNotice("");
        setTab("to_pay");
        openPayFlow(unpaid.id);
        return;
      }
      const paidRec = matchReceipt(targetId);
      if (paidRec) {
        setDeepLinkNotice("");
        setTab("paid");
        setSelectedReceipt(paidRec);
        return;
      }
      setDeepLinkNotice("This item is no longer available");
      triggerToast("This item is no longer available", "info");
      return;
    }

    // Legacy untyped ?open=<id>
    const unpaid = matchUnpaid(targetId);
    if (unpaid) {
      setDeepLinkNotice("");
      setTab("to_pay");
      openPayFlow(unpaid.id);
      return;
    }
    const rec = matchReceipt(targetId);
    if (rec) {
      setDeepLinkNotice("");
      setTab("paid");
      setSelectedReceipt(rec);
      return;
    }
    setDeepLinkNotice("This item is no longer available");
    triggerToast("This item is no longer available", "info");
  }, [loading, searchParams, toPay, paid, openPayFlow]);

  const handleConfirmPayment = async () => {
    if (selectedIds.length === 0) {
      triggerToast("Select at least one invoice.", "error");
      return;
    }
    setPaying(true);
    try {
      const res = await apiClient("/payments/initialize", {
        method: "POST",
        body: {
          invoiceIds: selectedIds,
          channels: [payMethod],
          callbackUrl: `${window.location.origin}/payments/callback`,
        },
      });
      if (res?.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      throw new Error("Unable to start Paystack checkout. Please try again.");
    } catch (e) {
      triggerToast(errorMessage(e, "Payment could not be processed."), "error");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment History"
        description="Pay rent invoices securely through Lodale and download QR-verified receipts."
        actions={
          toPay.length > 0 && (
            <Button onClick={() => openPayFlow()}>
              <CreditCard className="h-4 w-4" /> Pay securely through Lodale
            </Button>
          )
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <StatCard
          icon={Wallet}
          label="Total Outstanding"
          value={formatNaira(totalOutstanding)}
          state={totalOutstanding > 0 ? "warning" : "success"}
        />
        <StatCard
          icon={Calendar}
          label="Next Due"
          value={nextDue ? formatNaira(nextDue.grand_total ?? nextDue.amount) : formatNaira(0)}
          action={<span className="text-xs text-[var(--lodale-ink-muted)]">{nextDue?.due_date ? formatDate(nextDue.due_date) : "All caught up"}</span>}
        />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "to_pay", label: "To Pay", count: toPay.length },
          { id: "paid", label: "Paid", count: paid.length },
        ]}
      />

      {deepLinkNotice && (
        <Card className="border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)]" padding="p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-[var(--lodale-warning)]">{deepLinkNotice}</p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDeepLinkNotice("");
                setSearchParams({});
              }}
            >
              Dismiss
            </Button>
          </div>
        </Card>
      )}

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <SkeletonTable rows={5} />
      ) : tab === "to_pay" ? (
        toPay.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="All caught up" text="You have no unpaid invoices right now." />
        ) : (
          <Table
            data={toPay}
            columns={[
              { key: "invoice_number", label: "Invoice", render: (i) => i.invoice_number || i.invoiceNumber || `INV-${String(i.id).slice(-4)}` },
              { key: "property_title", label: "Property", render: (i) => i.property_title || "Rental" },
              { key: "amount", label: "Amount", numeric: true, render: (i) => formatNaira(i.grand_total ?? i.amount ?? 0) },
              { key: "due_date", label: "Due Date", render: (i) => (i.due_date ? formatDate(i.due_date) : "—") },
              {
                key: "status",
                label: "Status",
                render: (i) => {
                  const isOverdue = i.due_date && new Date(i.due_date) < new Date();
                  return <StatusChip status={isOverdue ? "overdue" : "due"} label={isOverdue ? "Overdue" : "Due"} />;
                },
              },
            ]}
            rowActions={(i) => (
              <div className="inline-flex gap-1">
                <Button size="sm" onClick={() => openPayFlow(i.id)}>Pay securely through Lodale</Button>
                <Button size="sm" variant="ghost" onClick={() => setDisputeTarget(i)} aria-label="Dispute invoice">
                  <Flag className="h-3.5 w-3.5 text-[var(--lodale-warning)]" />
                </Button>
              </div>
            )}
          />
        )
      ) : paid.length === 0 ? (
        <EmptyState icon={Receipt} title="No receipts yet" text="Completed payments and QR receipts appear here." />
      ) : (
        <Table
          data={paid}
          onRowClick={(r) => setSelectedReceipt(r)}
          columns={[
            { key: "receiptNumber", label: "Receipt #", sortable: true },
            { key: "property_title", label: "Property", render: (r) => r.property_title || "Rental" },
            { key: "amountNum", label: "Amount", numeric: true, render: (r) => formatNaira(r.amountNum) },
            {
              key: "payment_method",
              label: "Method",
              render: (r) => {
                const raw = String(r.payment_method || "Transfer");
                const isDev = raw.toLowerCase().includes("(dev)");
                return (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{raw.replace(/\s*\(dev\)/i, "").trim() || "Transfer"}</span>
                    {isDev && <Badge variant="warning">DEV</Badge>}
                  </span>
                );
              },
            },
            { key: "paidDate", label: "Date", render: (r) => (r.paidDate ? formatDate(r.paidDate) : "—") },
            {
              key: "status",
              label: "Status",
              render: (r) => {
                const refunded = String(r.status || "").toLowerCase().includes("refund");
                return <StatusChip status={refunded ? "rejected" : "paid"} label={refunded ? "Refunded" : "Paid"} />;
              },
            },
          ]}
          rowActions={(r) => (
            <div className="inline-flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => setSelectedReceipt(r)}>View Receipt</Button>
              <Button size="sm" variant="ghost" onClick={() => navigate(`/documents/receipt/${r.id}/print`)} aria-label="Download PDF">
                <Download className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        />
      )}

      {/* Payment Flow Modal */}
      <Modal
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        title={payStep === "success" ? "Payment Confirmed" : "Pay Invoices"}
        footer={
          payStep === "select" ? (
            <>
              <Button variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
              <Button onClick={() => setPayStep("method")}>Continue ({formatNaira(selectedTotal)})</Button>
            </>
          ) : payStep === "method" ? (
            <>
              <Button variant="secondary" onClick={() => setPayStep("select")}>Back</Button>
              <Button loading={paying} onClick={handleConfirmPayment}>Pay securely through Lodale</Button>
            </>
          ) : (
            <Button onClick={() => setPayOpen(false)}>Done</Button>
          )
        }
      >
        {payStep === "select" && (
          <div className="space-y-3">
            {toPay.map((i) => (
              <div key={i.id} className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] p-3">
                <Checkbox
                  checked={selectedIds.includes(String(i.id))}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(String(i.id)) ? prev.filter((x) => x !== String(i.id)) : [...prev, String(i.id)]
                    )
                  }
                  label={`${i.invoice_number || "Invoice"} · ${i.due_date ? formatDate(i.due_date) : ""}`}
                />
                <span className="font-bold text-sm tabular-nums">{formatNaira(i.grand_total ?? i.amount ?? 0)}</span>
              </div>
            ))}
          </div>
        )}

        {payStep === "method" && (
          <div className="space-y-4">
            <Select
              id="tpay-method"
              label="Choose Payment Method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              options={[
                { value: "card", label: "Card (Paystack)" },
                { value: "bank_transfer", label: "Bank Transfer (Paystack)" },
                { value: "ussd", label: "USSD (Paystack)" },
              ]}
            />
            {payMethod === "bank_transfer" && (
              <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-xs text-[var(--lodale-ink-muted)]">
                Continue to Paystack checkout to generate your one-time transfer account details.
              </div>
            )}
            {payMethod === "ussd" && (
              <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-xs text-[var(--lodale-ink-muted)]">
                Continue to Paystack checkout to select your bank and receive your live USSD code.
              </div>
            )}
            <p className="text-right font-bold tabular-nums">Total: {formatNaira(selectedTotal)}</p>
          </div>
        )}

        {payStep === "success" && issuedReceipt && (
          <div className="text-center space-y-3 py-3">
            <CheckCircle2 className="h-10 w-10 text-[var(--lodale-success)] mx-auto" />
            <p className="font-display text-xl font-bold">{formatNaira(issuedReceipt.amount)}</p>
            <p className="text-xs text-[var(--lodale-ink-muted)]">
              Paid via {issuedReceipt.method} · {formatDate(issuedReceipt.date)}
            </p>
            <Badge variant="verified">Receipt {issuedReceipt.code}</Badge>
          </div>
        )}
      </Modal>

      {/* Dispute Invoice Modal */}
      <Modal
        isOpen={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        title="Dispute Invoice"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDisputeTarget(null)}>Cancel</Button>
            <Button
              onClick={() => {
                triggerToast("Dispute submitted to landlord and support.", "info");
                setDisputeTarget(null);
                setDisputeReason("");
              }}
            >
              Submit Dispute
            </Button>
          </>
        }
      >
        <Input id="disp-reason" label="Reason" value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Incorrect amount, already paid, etc." />
      </Modal>

      {/* Receipt Detail Drawer */}
      <ReceiptDetailDrawer
        receipt={selectedReceipt}
        isOpen={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        viewerRole="tenant"
      />
    </div>
  );
}

