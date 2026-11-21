import { useCallback, useEffect, useMemo, useState } from "react";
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
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Drawer,
  FilterBar,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  StatCard,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import {
  listPlatformTransactions,
  recordAuditLog,
  updatePlatformTransaction,
} from "../../services/mock/adminStore";
import { IS_LIVE_MODE } from "../../lib/mode";
import { apiClient } from "../../lib/apiClient";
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

const DEFAULT_FEE_RATE = 0.03;

function estimatePaystackCostNaira(amountNaira) {
  const amt = Number(amountNaira || 0);
  if (amt <= 0) return 0;
  const pct = amt * 0.015;
  const flat = amt < 2500 ? 0 : 100;
  return Math.min(2000, Math.round(pct + flat));
}

function getPlatformFee(tx) {
  if (tx?.platform_fee_kobo != null) return Number(tx.platform_fee_kobo) / 100;
  if (tx?.platformFee != null) return Number(tx.platformFee);
  const bps = Number(tx?.platform_fee_bps ?? tx?.platformFeeBps ?? 300);
  return Math.round((Number(tx?.amount || 0) * bps) / 10000);
}

function getLandlordNet(tx) {
  if (tx?.landlord_net_kobo != null) return Number(tx.landlord_net_kobo) / 100;
  if (tx?.landlordNet != null) return Number(tx.landlordNet);
  return Math.max(0, Number(tx?.amount || 0) - getPlatformFee(tx));
}

function isFeeBelowProcessingCost(tx) {
  if (tx?.fee_below_processing_cost != null) return Boolean(tx.fee_below_processing_cost);
  if (tx?.feeBelowProcessingCost != null) return Boolean(tx.feeBelowProcessingCost);
  const bearer = String(tx?.paystack_fee_bearer || tx?.paystackFeeBearer || "account").toLowerCase();
  if (bearer !== "account") return false;
  return getPlatformFee(tx) < estimatePaystackCostNaira(tx?.amount);
}

export default function AdminPayments() {
  const [tab, setTab] = useState("transactions");
  const [searchQuery, setSearchQuery] = useState("");
  const [transactions, setTransactions] = useState([]);
  const [refundRequests, setRefundRequests] = useState([]);
  const [revenueSummary, setRevenueSummary] = useState(null);
  const [selected, setSelected] = useState(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");

  const loadData = useCallback(async () => {
    if (IS_LIVE_MODE) {
      try {
        const [txRes, revRes, refRes] = await Promise.all([
          apiClient("/admin/transactions").catch(() => []),
          apiClient("/admin/revenue").catch(() => null),
          apiClient("/refunds").catch(() => []),
        ]);
        const normalized = (Array.isArray(txRes) ? txRes : []).map((t) => ({
          ...t,
          amount: t.amount_kobo != null ? Number(t.amount_kobo) / 100 : Number(t.amount || 0),
          platformFee: t.platform_fee_kobo != null ? Number(t.platform_fee_kobo) / 100 : undefined,
          landlordNet: t.landlord_net_kobo != null ? Number(t.landlord_net_kobo) / 100 : undefined,
          method: t.channel || t.method || "paystack",
          date: t.verified_at || t.created_at || t.date,
          partnerRef: t.provider_ref || t.reference,
          refundStatus: t.refund_status || t.refundStatus || "none",
        }));
        setTransactions(normalized);
        setRevenueSummary(revRes);
        setRefundRequests(Array.isArray(refRes) ? refRes : []);
        return;
      } catch {
        // fall through
      }
    }
    setTransactions(listPlatformTransactions());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const ok = transactions.filter((t) => t.status === "success");
    const volume = ok.reduce((s, t) => s + Number(t.amount || 0), 0);
    const computedTotalFee = ok.reduce((s, t) => s + getPlatformFee(t), 0);
    const now = new Date();
    const computedMonthFee = ok
      .filter((t) => {
        const d = t.date ? new Date(t.date) : null;
        return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((s, t) => s + getPlatformFee(t), 0);

    const platformIncome =
      revenueSummary?.totalFeeKobo != null
        ? Number(revenueSummary.totalFeeKobo) / 100
        : computedTotalFee;
    const thisMonthIncome =
      revenueSummary?.thisMonthFeeKobo != null
        ? Number(revenueSummary.thisMonthFeeKobo) / 100
        : computedMonthFee;

    const byLandlordMap = new Map();
    if (Array.isArray(revenueSummary?.byLandlord) && revenueSummary.byLandlord.length > 0) {
      for (const row of revenueSummary.byLandlord) {
        byLandlordMap.set(row.landlord_name || row.landlord_id, {
          landlord: row.landlord_name || row.landlord_email || "Landlord",
          fee: Number(row.feeKobo || 0) / 100,
          payments: Number(row.payment_count || 0),
        });
      }
    } else {
      for (const t of ok) {
        const key = t.landlord || "Landlord";
        const prev = byLandlordMap.get(key) || { landlord: key, fee: 0, payments: 0 };
        prev.fee += getPlatformFee(t);
        prev.payments += 1;
        byLandlordMap.set(key, prev);
      }
    }

    const belowCostCount =
      revenueSummary?.belowProcessingCostCount != null
        ? Number(revenueSummary.belowProcessingCostCount)
        : transactions.filter((t) => isFeeBelowProcessingCost(t)).length;

    const rate = transactions.length ? Math.round((ok.length / transactions.length) * 100) : 0;
    const failed = transactions.filter((t) => t.status === "failed").length;
    const pending = transactions.filter((t) => t.status === "pending").length;
    const refunds = transactions.filter((t) => t.refundStatus !== "none" || t.status === "refunded").length;
    const disputes = transactions.filter((t) => t.disputed).length;
    return {
      volume,
      platformIncome,
      thisMonthIncome,
      byLandlord: [...byLandlordMap.values()],
      belowCostCount,
      rate,
      failed,
      pending,
      refunds,
      disputes,
    };
  }, [transactions, revenueSummary]);

  const handleExport = async () => {
    downloadCsv("lodale-admin-transactions.csv", [
      [
        "Reference",
        "Payer",
        "Landlord",
        "Gross Amount (NGN)",
        "Platform Fee (NGN)",
        "Landlord Net (NGN)",
        "Fee Flag",
        "Method",
        "Status",
        "Date",
        "Partner Ref",
      ],
      ...transactions.map((t) => [
        t.reference,
        t.payer,
        t.landlord,
        t.amount,
        getPlatformFee(t),
        getLandlordNet(t),
        isFeeBelowProcessingCost(t) ? "fee below processing cost" : "ok",
        t.method,
        t.status,
        t.date,
        t.partnerRef,
      ]),
    ]);
    if (IS_LIVE_MODE) {
      await apiClient("/admin/transactions/export-csv", { method: "POST" }).catch(() => { });
    } else {
      recordAuditLog({ action: "Export platform transactions CSV", target: `${transactions.length} rows` });
    }
    triggerToast("Transactions & fee ledger CSV downloaded (audited).", "success");
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (tab === "payouts" && t.status !== "success") return false;
      if (tab === "disputes" && !t.disputed && t.refundStatus === "none" && t.status !== "refunded") return false;
      if (q && !`${t.reference || ""} ${t.payer || ""} ${t.landlord || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, tab, searchQuery]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Revenue"
        description={`Track all Paystack payments collected through Lodale and the ${Math.round(DEFAULT_FEE_RATE * 100)}% platform fee ledger. Card details are never shown.`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={handleExport}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "transactions", label: "Transactions", count: transactions.length },
          { id: "payouts", label: "Payouts", count: transactions.filter((t) => t.status === "success").length },
          { id: "disputes", label: "Disputes & Refunds", count: refundRequests.length || stats.refunds + stats.disputes },
        ]}
      />

      <FilterBar
        search={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by reference, tenant, or landlord..."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Wallet} label="Total Paystack Volume" value={formatNaira(stats.volume)} state="success" />
        <StatCard
          icon={CreditCard}
          label="Platform income"
          value={formatNaira(stats.platformIncome)}
          state="success"
          action={<span className="text-xs text-[var(--lodale-ink-muted)]">This month: {formatNaira(stats.thisMonthIncome)}</span>}
        />
        <StatCard icon={CheckCircle2} label="Success Rate" value={`${stats.rate}%`} state="info" />
        <StatCard
          icon={AlertTriangle}
          label="Alerts & Flags"
          value={`${stats.belowCostCount} below cost`}
          state={stats.belowCostCount > 0 || stats.failed > 0 ? "warning" : "neutral"}
          action={<span className="text-xs text-[var(--lodale-ink-muted)]">Refunds: {stats.refunds} · Disputes: {stats.disputes}</span>}
        />
      </div>

      {stats.byLandlord.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Platform Fee Ledger by Landlord</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.byLandlord.map((row) => (
                <div
                  key={row.landlord}
                  className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[var(--lodale-ink)]">{row.landlord}</p>
                    <p className="text-[var(--lodale-ink-muted)]">{row.payments} settled payment(s)</p>
                  </div>
                  <span className="font-bold text-sm tabular-nums text-[var(--lodale-primary)]">
                    {formatNaira(row.fee)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "disputes" && refundRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending &amp; Processed Refund Requests (2nd-Admin Approval)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {refundRequests.map((rf) => (
              <div
                key={rf.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-[12px] border border-[var(--lodale-border)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-[var(--lodale-ink)]">
                    {rf.reference} · {formatNaira(Number(rf.amount_kobo || 0) / 100)}
                  </p>
                  <p className="text-[var(--lodale-ink-muted)]">
                    Reason: {rf.reason} · Requested by {rf.requested_by_name || "Admin"} · Status: {rf.status}
                  </p>
                </div>
                {rf.status === "pending_second_admin" && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await apiClient(`/refunds/${rf.id}/approve`, { method: "POST" });
                        triggerToast("Refund approved and fee reversed.", "success");
                        loadData();
                      } catch (e) {
                        triggerToast(e.message || "A second, different admin must approve this refund.", "error");
                      }
                    }}
                  >
                    Approve (2nd Admin)
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Table
        data={filteredTransactions}
        onRowClick={(t) => setSelected(t)}
        columns={[
          { key: "reference", label: "Reference", sortable: true },
          { key: "payer", label: "Payer" },
          { key: "landlord", label: "Landlord" },
          { key: "amount", label: "Gross Amount", numeric: true, render: (t) => formatNaira(t.amount) },
          {
            key: "platformFee",
            label: "Platform Fee",
            numeric: true,
            render: (t) => (
              <span className="inline-flex items-center gap-1.5">
                <span>{formatNaira(getPlatformFee(t))}</span>
                {isFeeBelowProcessingCost(t) && (
                  <Badge variant="warning">fee below processing cost</Badge>
                )}
              </span>
            ),
          },
          { key: "landlordNet", label: "Landlord Net", numeric: true, render: (t) => formatNaira(getLandlordNet(t)) },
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
          { key: "date", label: "Date", render: (t) => (t.date ? formatDate(t.date) : "—") },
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
            <div className="flex justify-between py-2.5"><span className="text-[var(--lodale-ink-muted)]">Rent received (Gross)</span><span className="font-bold tabular-nums">{formatNaira(selected.amount)}</span></div>
            <div className="flex justify-between py-2.5">
              <span className="text-[var(--lodale-ink-muted)]">Lodale fee ({((Number(selected.platform_fee_bps ?? 300)) / 100).toFixed(0)}%)</span>
              <span className="font-semibold text-[var(--lodale-success)] tabular-nums">{formatNaira(getPlatformFee(selected))}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-[var(--lodale-ink-muted)]">Landlord net payout</span>
              <span className="font-bold tabular-nums">{formatNaira(getLandlordNet(selected))}</span>
            </div>
            {isFeeBelowProcessingCost(selected) && (
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Fee alert</span>
                <Badge variant="warning">fee below processing cost</Badge>
              </div>
            )}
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
              onClick={async () => {
                if (!selected || !refundReason.trim()) return;
                if (IS_LIVE_MODE) {
                  await apiClient(`/admin/transactions/${selected.id}/refund`, {
                    method: "POST",
                    body: { reason: refundReason.trim() },
                  }).catch(() => { });
                  await loadData();
                } else {
                  const next = updatePlatformTransaction(
                    selected.id,
                    { refundStatus: "pending_second_admin" },
                    "Request refund (awaiting 2nd admin)",
                    refundReason.trim()
                  );
                  setTransactions(next);
                }
                setRefundOpen(false);
                setRefundReason("");
                setSelected(null);
                triggerToast("Refund processed and proportional fee reversal recorded.", "info");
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
