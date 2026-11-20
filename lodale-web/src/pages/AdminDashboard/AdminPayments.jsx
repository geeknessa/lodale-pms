import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Flag,
  RefreshCw,
  RotateCcw,
  Wallet,
} from "lucide-react";
import {
  Badge,
  Button,
  Drawer,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  StatCard,
  StatusChip,
  Table,
} from "../../components/ui";
import {
  listPlatformTransactions,
  recordAuditLog,
  updatePlatformTransaction,
} from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const PLATFORM_FEE_RATE = 0.015;
const getPlatformFee = (tx) =>
  tx?.platformFee != null
    ? Number(tx.platformFee)
    : Math.round(Number(tx?.amount || 0) * PLATFORM_FEE_RATE);

export default function AdminPayments() {
  const [transactions, setTransactions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");

  useEffect(() => {
    setTransactions(listPlatformTransactions());
  }, []);

  const stats = useMemo(() => {
    const ok = transactions.filter((t) => t.status === "success");
    const volume = ok.reduce((s, t) => s + Number(t.amount || 0), 0);
    const platformIncome = ok.reduce((s, t) => s + getPlatformFee(t), 0);
    const rate = transactions.length ? Math.round((ok.length / transactions.length) * 100) : 0;
    const failed = transactions.filter((t) => t.status === "failed").length;
    const pending = transactions.filter((t) => t.status === "pending").length;
    const refunds = transactions.filter((t) => t.refundStatus !== "none").length;
    const disputes = transactions.filter((t) => t.disputed).length;
    return { volume, platformIncome, rate, failed, pending, refunds, disputes };
  }, [transactions]);

  const handleExport = () => {
    downloadCsv("lodale-admin-transactions.csv", [
      ["Reference", "Payer", "Landlord", "Amount", "Platform Fee (1.5%)", "Method", "Status", "Date", "Partner Ref"],
      ...transactions.map((t) => [t.reference, t.payer, t.landlord, t.amount, getPlatformFee(t), t.method, t.status, t.date, t.partnerRef]),
    ]);
    recordAuditLog({ action: "Export platform transactions CSV", target: `${transactions.length} rows` });
    triggerToast("Transactions CSV downloaded.", "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Revenue"
        description="Track all Paystack payments made through Lodale and the 1.5% platform fee. Card details are never shown."
        actions={
          <div className="flex items-center gap-2">
            <PreviewTag />
            <Button variant="secondary" onClick={handleExport}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Wallet} label="Total Paystack Volume" value={formatNaira(stats.volume)} state="success" />
        <StatCard icon={CheckCircle2} label="Success Rate" value={`${stats.rate}%`} state="info" />
        <StatCard icon={AlertTriangle} label="Failed / Pending" value={`${stats.failed} / ${stats.pending}`} state={stats.failed > 0 ? "danger" : "neutral"} />
        <StatCard
          icon={CreditCard}
          label="Platform Fee Income (1.5%)"
          value={formatNaira(stats.platformIncome)}
          state="success"
          action={<span className="text-xs text-[var(--lodale-ink-muted)]">Refunds: {stats.refunds} · Disputes: {stats.disputes}</span>}
        />
      </div>

      <Table
        data={transactions}
        onRowClick={(t) => setSelected(t)}
        columns={[
          { key: "reference", label: "Reference", sortable: true },
          { key: "payer", label: "Payer" },
          { key: "landlord", label: "Landlord" },
          { key: "amount", label: "Amount", numeric: true, render: (t) => formatNaira(t.amount) },
          { key: "platformFee", label: "Platform Fee (1.5%)", numeric: true, render: (t) => formatNaira(getPlatformFee(t)) },
          { key: "method", label: "Method" },
          {
            key: "status",
            label: "Status",
            render: (t) => (
              <div className="flex items-center gap-1">
                <StatusChip status={t.status === "success" ? "paid" : t.status === "failed" ? "overdue" : "pending"} label={t.status} />
                {t.disputed && <Badge variant="warning">Disputed</Badge>}
              </div>
            ),
          },
          { key: "date", label: "Date", render: (t) => formatDate(t.date) },
          { key: "partnerRef", label: "Partner Ref" },
        ]}
        rowActions={(t) => <Button size="sm" variant="ghost" onClick={() => setSelected(t)}>Open</Button>}
      />

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.reference || "Transaction"}
        description={`Partner Ref: ${selected?.partnerRef || "—"}`}
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const next = updatePlatformTransaction(selected.id, { disputed: !selected.disputed }, "Toggle transaction dispute");
                  setTransactions(next);
                  setSelected(null);
                  triggerToast("Dispute flag updated.", "info");
                }}
              >
                <Flag className="h-3.5 w-3.5" /> {selected.disputed ? "Clear Dispute" : "Flag Dispute"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const next = updatePlatformTransaction(selected.id, { status: "success" }, "Reconcile transaction");
                  setTransactions(next);
                  setSelected(null);
                  triggerToast("Transaction reconciled.", "success");
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reconcile
              </Button>
              <Button size="sm" variant="danger" onClick={() => setRefundOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Request Refund
              </Button>
            </div>
          )
        }
      >
        {selected && (
          <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4 text-sm">
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Payer</span><span>{selected.payer}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Landlord</span><span>{selected.landlord}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Amount</span><span className="font-bold tabular-nums">{formatNaira(selected.amount)}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Platform Fee (1.5%)</span><span className="font-semibold text-[var(--lodale-success)] tabular-nums">{formatNaira(getPlatformFee(selected))}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Method</span><span>{selected.method}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Refund Status</span><span>{selected.refundStatus}</span></div>
          </div>
        )}
      </Drawer>

      <Modal
        isOpen={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Request Refund (Requires 2nd Admin)"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!selected || !refundReason.trim()) return;
                const next = updatePlatformTransaction(
                  selected.id,
                  { refundStatus: "pending_second_admin" },
                  "Request refund (awaiting 2nd admin)",
                  refundReason.trim()
                );
                setTransactions(next);
                setRefundOpen(false);
                setRefundReason("");
                setSelected(null);
                triggerToast("Refund requested — awaiting second admin approval.", "info");
              }}
            >
              Submit Refund Request
            </Button>
          </>
        }
      >
        <Input id="ref-reason" label="Reason" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Duplicate charge or cancelled tenancy" />
      </Modal>
    </div>
  );
}

