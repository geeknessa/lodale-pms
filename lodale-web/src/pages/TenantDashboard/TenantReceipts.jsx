import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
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
  CardContent,
  Checkbox,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonTable,
  StatCard,
  StatusChip,
  Switch,
  Table,
  Tabs,
} from "../../components/ui";
import { rentService } from "../../services/rentService";
import { registerReceiptVerification } from "../../services/mock/receiptVerificationMock";
import { getAutopayEnabled, setAutopayEnabled } from "../../services/mock/tenantHomeMock";
import { triggerToast } from "../../context/ToastContext";

function verificationCodeFor(inv, idx) {
  if (inv.verification_code) return String(inv.verification_code).toUpperCase();
  const raw = String(inv.id || idx + 1).replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `LDL-${raw.padStart(6, "0")}`;
}

export default function TenantReceipts() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("to_pay");
  const [invoices, setInvoices] = useState([]);
  const [autopay, setAutopay] = useState(getAutopayEnabled);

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
      const res = await rentService.getMyInvoices();
      setInvoices(Array.isArray(res) ? res : res?.invoices || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load payment history."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
          const receiptNumber = `RCP-2026-${String(idx + 1).padStart(4, "0")}`;
          const code = verificationCodeFor(inv, idx);
          const paidDate = inv.paid_at || inv.updated_at || inv.due_date || inv.created_at;
          registerReceiptVerification({
            code,
            receiptNumber,
            amount: Number(inv.grand_total ?? inv.amount ?? 0),
            date: paidDate,
            propertyName: inv.property_title || "Lodale Rental",
          });
          return {
            ...inv,
            receiptNumber,
            verificationCode: code,
            paidDate,
            amountNum: Number(inv.grand_total ?? inv.amount ?? 0),
          };
        }),
    [invoices]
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

  const openPayFlow = (invoiceId = null) => {
    setSelectedIds(invoiceId ? [String(invoiceId)] : toPay.map((i) => String(i.id)));
    setPayStep("select");
    setIssuedReceipt(null);
    setPayOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (selectedIds.length === 0) {
      triggerToast("Select at least one invoice.", "error");
      return;
    }
    setPaying(true);
    try {
      const methodLabel =
        payMethod === "card" ? "Paystack Card (Dev)" : payMethod === "bank_transfer" ? "Dedicated Bank Transfer" : "USSD";
      for (const id of selectedIds) {
        await rentService.recordPayment(id, {
          paymentMethod: methodLabel,
          paymentReference: `PAY-${Date.now()}`,
        });
      }
      setIssuedReceipt({
        amount: selectedTotal,
        method: methodLabel,
        date: new Date().toISOString(),
        code: `LDL-${String(Date.now()).slice(-6)}`,
      });
      setPayStep("success");
      loadData();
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
        description="Pay rent invoices, enable autopay reminders, and download QR-verified receipts."
        actions={
          toPay.length > 0 && (
            <Button onClick={() => openPayFlow()}>
              <CreditCard className="h-4 w-4" /> Pay now
            </Button>
          )
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
        <Card>
          <CardContent className="space-y-2">
            <div className="flex items-center justify-between">
              <Switch
                checked={autopay}
                onChange={async (val) => {
                  setAutopay(val);
                  await setAutopayEnabled(val);
                  triggerToast(val ? "Autopay enabled." : "Autopay disabled.", "info");
                }}
                label="Autopay"
              />
              <PreviewTag />
            </div>
            <p className="text-xs text-[var(--lodale-ink-muted)] flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--lodale-warning)] shrink-0" />
              We warn you 1 day before each scheduled charge.
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "to_pay", label: "To Pay", count: toPay.length },
          { id: "paid", label: "Paid", count: paid.length },
        ]}
      />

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
                <Button size="sm" onClick={() => openPayFlow(i.id)}>Pay now</Button>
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
            { key: "payment_method", label: "Method", render: (r) => r.payment_method || "Transfer" },
            { key: "paidDate", label: "Date", render: (r) => (r.paidDate ? formatDate(r.paidDate) : "—") },
          ]}
          rowActions={(r) => (
            <div className="inline-flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setSelectedReceipt(r)}>QR</Button>
              <Button size="sm" variant="ghost" onClick={() => window.print()} aria-label="Download PDF">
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
              <Button loading={paying} onClick={handleConfirmPayment}>Confirm & Pay</Button>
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
                { value: "card", label: "Card (Paystack Dev Checkout)" },
                { value: "bank_transfer", label: "Bank Transfer (Dedicated Virtual Account)" },
                { value: "ussd", label: "USSD (*737# / *901#)" },
              ]}
            />
            {payMethod === "bank_transfer" && (
              <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-sm space-y-1">
                <p className="text-xs text-[var(--lodale-ink-muted)]">Dedicated Tenancy Account</p>
                <p className="font-mono font-bold text-base">9012345678 · Wema Bank (Lodale Escrow)</p>
              </div>
            )}
            {payMethod === "ussd" && (
              <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-sm">
                Dial <span className="font-mono font-bold">*737*2*{Math.round(selectedTotal)}#</span> to complete payment.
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

      {/* Receipt QR Drawer */}
      <Drawer
        isOpen={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title={selectedReceipt?.receiptNumber || "Receipt"}
        footer={
          <Button variant="secondary" onClick={() => window.print()}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
        }
      >
        {selectedReceipt && (
          <div className="space-y-4">
            <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 flex flex-col items-center gap-3 text-center">
              <div className="rounded-[12px] bg-white p-3">
                <QRCodeSVG
                  value={`${window.location.origin}/verify/${selectedReceipt.verificationCode}`}
                  size={132}
                />
              </div>
              <p className="font-mono text-sm font-bold">{selectedReceipt.verificationCode}</p>
              <a
                href={`/verify/${selectedReceipt.verificationCode}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline"
              >
                Verify receipt publicly
              </a>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
