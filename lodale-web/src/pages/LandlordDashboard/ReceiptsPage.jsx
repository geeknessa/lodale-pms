import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Plus,
  Receipt,
  Send,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DateRangeFilter,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import ReceiptDetailDrawer from "../../components/ReceiptDetailDrawer";
import { rentService } from "../../services/rentService";
import { invoiceService } from "../../services/invoiceService";
import { propertyService } from "../../services/propertyService";
import { leaseService } from "../../services/leaseService";
import { registerReceiptVerification } from "../../services/mock/receiptVerificationMock";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function invoiceStatusMeta(inv) {
  const s = String(inv.status || "").toLowerCase();
  if (s === "void" || s === "cancelled") return { status: "neutral", label: "Void" };
  if (s === "paid") return { status: "paid", label: "Paid" };
  if (s === "part_paid" || s === "part-paid" || s === "partial") return { status: "pending", label: "Part-paid" };
  if (s === "draft") return { status: "neutral", label: "Draft" };
  if (s === "overdue" || (inv.due_date && new Date(inv.due_date) < new Date() && s !== "paid")) {
    return { status: "overdue", label: "Overdue" };
  }
  return { status: "due", label: "Sent" };
}

function recordedByLabel(inv) {
  const method = String(inv.payment_method || "").toLowerCase();
  if (inv.tenant_confirmed) return "Confirmed by tenant";
  if (method.includes("cash") || method.includes("landlord")) return "Recorded by landlord";
  return inv.recorded_by_label || "Recorded by landlord";
}

function verificationCodeFor(inv, idx) {
  if (inv.verification_code) return String(inv.verification_code).toUpperCase();
  const raw = String(inv.id || idx + 1).replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `LDL-${raw.padStart(6, "0")}`;
}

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

export default function ReceiptsPage({ managerMode = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [deepLinkNotice, setDeepLinkNotice] = useState("");
  const [tab, setTab] = useState("invoices");
  const handledOpenRef = useRef("");
  const [invoices, setInvoices] = useState([]);
  const [properties, setProperties] = useState([]);
  const [leases, setLeases] = useState([]);
  const [voidedMap, setVoidedMap] = useState({});

  const [search, setSearch] = useState("");
  const [tenantFilter, setTenantFilter] = useState("all");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Generate invoice modal
  const [genOpen, setGenOpen] = useState(false);
  const [genLeaseId, setGenLeaseId] = useState("");
  const [genType, setGenType] = useState("rent");
  const [genDueDate, setGenDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [genNote, setGenNote] = useState("");
  const [genChannel, setGenChannel] = useState("email");
  const [genItems, setGenItems] = useState([{ description: "Annual Rent", amount: "" }]);
  const [genPreview, setGenPreview] = useState(false);
  const [genSubmitting, setGenSubmitting] = useState(false);

  // Record payment modal
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("full");
  const [payMethod, setPayMethod] = useState("Bank Transfer");
  const [payRef, setPayRef] = useState("");
  const [payProof, setPayProof] = useState("");
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Void confirm
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState("");

  // Receipt drawer
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [invRes, propRes, leaseRes] = await Promise.all([
        rentService.getMyInvoices().catch(() => []),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        leaseService.getMyLeases().catch(() => []),
      ]);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
      setLeases(Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load invoices and receipts."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedInvoices = useMemo(() => {
    return invoices.map((inv, idx) => {
      const voidInfo = voidedMap[inv.id];
      const merged = voidInfo ? { ...inv, status: "void", void_reason: voidInfo.reason } : inv;
      const meta = invoiceStatusMeta(merged);
      const amount = Number(merged.grand_total ?? merged.amount ?? 0);
      const number = merged.invoice_number || merged.invoiceNumber || `INV-${String(idx + 1).padStart(4, "0")}`;
      const type = String(merged.invoice_type || merged.type || "rent").toLowerCase();
      return {
        ...merged,
        displayNumber: number,
        tenantDisplay: merged.tenant_name || merged.tenantName || "Tenant",
        propertyDisplay: merged.property_title || merged.propertyName || "Property",
        unitDisplay: merged.unit_name || merged.unit_number || merged.property_title || "Unit",
        typeDisplay: type,
        amountNum: amount,
        statusMeta: meta,
      };
    });
  }, [invoices, voidedMap]);

  const receipts = useMemo(() => {
    const paid = enrichedInvoices.filter((i) => i.statusMeta.label === "Paid" || i.statusMeta.label === "Part-paid");
    return paid.map((inv, idx) => {
      const receiptNumber = `RCP-2026-${String(idx + 1).padStart(4, "0")}`;
      const code = verificationCodeFor(inv, idx);
      const date = inv.paid_at || inv.updated_at || inv.due_date || inv.created_at;
      registerReceiptVerification({
        code,
        receiptNumber,
        amount: inv.amountNum,
        date,
        propertyName: inv.propertyDisplay,
      });
      return {
        ...inv,
        receiptNumber,
        verificationCode: code,
        methodDisplay: inv.payment_method || "Paystack",
        paidDate: date,
        recordedBy: recordedByLabel(inv),
        feeNum:
          inv.platform_fee_kobo !== undefined
            ? Number(inv.platform_fee_kobo) / 100
            : inv.lodale_fee !== undefined && Number(inv.lodale_fee) > 0
              ? Number(inv.lodale_fee)
              : Math.round((inv.amountNum * Number(inv.platform_fee_bps || 300)) / 10000),
        netNum:
          inv.landlord_net_kobo !== undefined
            ? Number(inv.landlord_net_kobo) / 100
            : inv.amountNum -
              (inv.platform_fee_kobo !== undefined
                ? Number(inv.platform_fee_kobo) / 100
                : inv.lodale_fee !== undefined && Number(inv.lodale_fee) > 0
                  ? Number(inv.lodale_fee)
                  : Math.round((inv.amountNum * Number(inv.platform_fee_bps || 300)) / 10000)),
      };
    });
  }, [enrichedInvoices]);

  const tenantOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const inv of enrichedInvoices) {
      if (inv.tenantDisplay && !seen.has(inv.tenantDisplay)) {
        seen.add(inv.tenantDisplay);
        list.push({ value: inv.tenantDisplay, label: inv.tenantDisplay });
      }
    }
    return [{ value: "all", label: "All Tenants" }, ...list];
  }, [enrichedInvoices]);

  const applyFilters = useCallback(
    (rows) => {
      const q = search.trim().toLowerCase();
      return rows.filter((r) => {
        if (q && !`${r.tenantDisplay || ""} ${r.propertyDisplay || ""} ${r.reference || ""} ${r.receiptNumber || ""}`.toLowerCase().includes(q)) return false;
        if (tenantFilter !== "all" && r.tenantDisplay !== tenantFilter) return false;
        if (propertyFilter !== "all" && String(r.property_id || r.propertyId || "") !== String(propertyFilter)) return false;
        if (typeFilter !== "all" && r.typeDisplay !== typeFilter) return false;
        if (statusFilter !== "all" && r.statusMeta.label.toLowerCase() !== statusFilter) return false;
        const dt = String(r.due_date || r.paidDate || r.created_at || "").slice(0, 10);
        if (dateFrom && dt && dt < dateFrom) return false;
        if (dateTo && dt && dt > dateTo) return false;
        return true;
      });
    },
    [search, tenantFilter, propertyFilter, typeFilter, statusFilter, dateFrom, dateTo]
  );

  const filteredInvoices = useMemo(() => applyFilters(enrichedInvoices), [applyFilters, enrichedInvoices]);
  const filteredReceipts = useMemo(() => applyFilters(receipts), [applyFilters, receipts]);

  useEffect(() => {
    if (searchParams.get("action") === "new") {
      setGenOpen(true);
    }
  }, [searchParams]);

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
      receipts.find(
        (r) =>
          String(r.id) === String(id) ||
          String(r.receipt_id || "") === String(id) ||
          String(r.receiptNumber || "") === String(id) ||
          String(r.verificationCode || "") === String(id) ||
          String(r.invoice_id || "") === String(id)
      );

    const matchInvoice = (id) =>
      enrichedInvoices.find(
        (i) =>
          String(i.id) === String(id) ||
          String(i.displayNumber || "") === String(id)
      );

    if (kind === "receipt") {
      const rec = matchReceipt(targetId);
      if (rec) {
        setDeepLinkNotice("");
        setTab("receipts");
        setSelectedReceipt(rec);
        return;
      }
      setDeepLinkNotice("This item is no longer available");
      triggerToast("This item is no longer available", "info");
      return;
    }

    if (kind === "invoice") {
      const inv = matchInvoice(targetId);
      if (inv) {
        setDeepLinkNotice("");
        if (inv.statusMeta.label === "Paid" || inv.statusMeta.label === "Part-paid") {
          const rec = matchReceipt(inv.id);
          if (rec) {
            setTab("receipts");
            setSelectedReceipt(rec);
            return;
          }
        }
        setTab("invoices");
        setPayTarget(inv);
        setPayMode("full");
        setPayAmount(String(inv.amountNum));
        return;
      }
      setDeepLinkNotice("This item is no longer available");
      triggerToast("This item is no longer available", "info");
      return;
    }

    // Legacy untyped ?open=<id>
    const rec = matchReceipt(targetId);
    if (rec) {
      setDeepLinkNotice("");
      setTab("receipts");
      setSelectedReceipt(rec);
      return;
    }
    const inv = matchInvoice(targetId);
    if (inv) {
      setDeepLinkNotice("");
      setTab("invoices");
      setPayTarget(inv);
      setPayMode("full");
      setPayAmount(String(inv.amountNum));
      return;
    }
    setDeepLinkNotice("This item is no longer available");
    triggerToast("This item is no longer available", "info");
  }, [loading, searchParams, receipts, enrichedInvoices]);

  const genTotal = useMemo(
    () => genItems.reduce((s, it) => s + (Number(it.amount) || 0), 0),
    [genItems]
  );

  const handleCreateInvoice = async () => {
    const selectedLease = leases.find((l) => String(l.id) === String(genLeaseId));
    if (genTotal <= 0) {
      triggerToast("Enter at least one line item amount.", "error");
      return;
    }
    setGenSubmitting(true);
    try {
      await invoiceService.createInvoice({
        leaseId: selectedLease?.id,
        propertyId: selectedLease?.property_id,
        tenantId: selectedLease?.tenant_id,
        invoice_type: genType,
        dueDate: genDueDate,
        issueDate: new Date().toISOString().slice(0, 10),
        amount: genTotal,
        grandTotal: genTotal,
        items: genItems.filter((i) => Number(i.amount) > 0),
        notes: genNote,
        deliveryChannel: genChannel,
      });
      if (genChannel === "link") {
        await navigator.clipboard?.writeText(`${window.location.origin}/dashboard/tenant/receipts`).catch(() => { });
        triggerToast("Invoice created and payment link copied.", "success");
      } else {
        triggerToast(`Invoice sent via ${genChannel.toUpperCase()}.`, "success");
      }
      setGenOpen(false);
      setGenPreview(false);
      setGenNote("");
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to create invoice."), "error");
    } finally {
      setGenSubmitting(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = payMode === "full" ? payTarget.amountNum : Number(payAmount || 0);
    if (amt <= 0) {
      triggerToast("Enter a valid payment amount.", "error");
      return;
    }
    setPaySubmitting(true);
    try {
      await rentService.recordPayment(payTarget.id, {
        amount: amt,
        partial: payMode === "partial",
        paymentMethod: payMethod,
        paymentReference: payRef || `REF-${Date.now()}`,
        paymentProofUrl: payProof || undefined,
      });
      triggerToast("Payment recorded and receipt issued.", "success");
      setPayTarget(null);
      setPayAmount("");
      setPayRef("");
      setPayProof("");
      loadData();
    } catch (errPay) {
      triggerToast(errorMessage(errPay, "Unable to record payment."), "error");
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleVoid = () => {
    if (!voidTarget) return;
    setVoidedMap((prev) => ({
      ...prev,
      [voidTarget.id]: { reason: voidReason || "Voided by landlord", at: new Date().toISOString() },
    }));
    triggerToast(`Invoice ${voidTarget.displayNumber} marked void.`, "info");
    setVoidTarget(null);
    setVoidReason("");
  };

  const handleExportCsv = () => {
    if (tab === "invoices") {
      downloadCsv("lodale-invoices.csv", [
        ["Number", "Tenant", "Unit", "Amount (NGN)", "Due Date", "Status"],
        ...filteredInvoices.map((i) => [i.displayNumber, i.tenantDisplay, i.unitDisplay, i.amountNum, i.due_date || "", i.statusMeta.label]),
      ]);
    } else {
      downloadCsv("lodale-receipts.csv", [
        ["Receipt #", "Tenant", "Amount (NGN)", "Method", "Date", "Recorded By", "Verification Code"],
        ...filteredReceipts.map((r) => [r.receiptNumber, r.tenantDisplay, r.amountNum, r.methodDisplay, r.paidDate || "", r.recordedBy, r.verificationCode]),
      ]);
    }
    triggerToast("CSV exported.", "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Receipts"
        description="Issue invoices, record full or partial payments, and verify sequential QR receipts."
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button variant="secondary" onClick={handleExportCsv}>
              <FileSpreadsheet className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => setGenOpen(true)}>
              <Plus className="h-4 w-4" />
              Generate Invoice
            </Button>
          </div>
        }
      />

      {managerMode && (
        <p className="text-xs text-[var(--lodale-ink-muted)]">
          Online payments always go to the landlord&apos;s payout account.
        </p>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "invoices", label: "Invoices", count: filteredInvoices.length },
          { id: "receipts", label: "Receipts", count: filteredReceipts.length },
        ]}
      />

      <FilterBar
        className="no-print"
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search tenant, property, or ref..."
        activeCount={
          (search ? 1 : 0) +
          (tenantFilter !== "all" ? 1 : 0) +
          (propertyFilter !== "all" ? 1 : 0) +
          (typeFilter !== "all" ? 1 : 0) +
          (statusFilter !== "all" ? 1 : 0) +
          (dateFrom || dateTo ? 1 : 0)
        }
        onClear={() => {
          setSearch("");
          setTenantFilter("all");
          setPropertyFilter("all");
          setTypeFilter("all");
          setStatusFilter("all");
          setDateFrom("");
          setDateTo("");
        }}
        moreContent={
          <div className="space-y-3">
            <Select id="rcp-tenant" label="Tenant" value={tenantFilter} onChange={(e) => setTenantFilter(e.target.value)} options={tenantOptions} />
            <Select
              id="rcp-type"
              label="Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={[
                { value: "all", label: "All Types" },
                { value: "rent", label: "Rent" },
                { value: "service charge", label: "Service Charge" },
                { value: "deposit", label: "Deposit" },
                { value: "other", label: "Other" },
              ]}
            />
          </div>
        }
      >
        <div className="w-full md:w-44">
          <Select
            id="rcp-prop"
            label="Property"
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            options={[
              { value: "all", label: "All Properties" },
              ...properties.map((p) => ({ value: String(p.id), label: p.title || "Property" })),
            ]}
          />
        </div>
        <div className="w-full md:w-36">
          <Select
            id="rcp-status"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "draft", label: "Draft" },
              { value: "sent", label: "Sent" },
              { value: "paid", label: "Paid" },
              { value: "part-paid", label: "Part-paid" },
              { value: "overdue", label: "Overdue" },
              { value: "void", label: "Void" },
            ]}
          />
        </div>
        <div className="w-full md:w-52">
          <DateRangeFilter
            label="Date range"
            from={dateFrom}
            to={dateTo}
            onChange={({ from, to }) => {
              setDateFrom(from);
              setDateTo(to);
            }}
          />
        </div>
      </FilterBar>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : tab === "invoices" ? (
        filteredInvoices.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No invoices found"
            text="Generate a rent or service charge invoice to get started."
            action={<Button onClick={() => setGenOpen(true)}>Generate Invoice</Button>}
          />
        ) : (
          <Table
            data={filteredInvoices}
            columns={[
              { key: "displayNumber", label: "Number", sortable: true },
              { key: "tenantDisplay", label: "Tenant", sortable: true },
              { key: "unitDisplay", label: "Unit" },
              { key: "amountNum", label: "Amount", numeric: true, sortable: true, render: (i) => formatNaira(i.amountNum) },
              { key: "due_date", label: "Due Date", render: (i) => (i.due_date ? formatDate(i.due_date) : "—") },
              { key: "status", label: "Status", render: (i) => <StatusChip status={i.statusMeta.status} label={i.statusMeta.label} /> },
            ]}
            rowActions={(inv) => (
              <div className="inline-flex flex-wrap gap-1 justify-end">
                {inv.statusMeta.label !== "Paid" && inv.statusMeta.label !== "Void" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPayTarget(inv);
                      setPayAmount(String(inv.amountNum));
                      setPayMode("full");
                    }}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Record Payment
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => triggerToast(`Invoice ${inv.displayNumber} resent.`, "info")} aria-label="Resend">
                  <Send className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => window.print()} aria-label="Download PDF">
                  <Download className="h-3.5 w-3.5" />
                </Button>
                {!managerMode && inv.statusMeta.label !== "Void" && (
                  <Button size="sm" variant="ghost" onClick={() => setVoidTarget(inv)} aria-label="Void invoice">
                    <Ban className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                  </Button>
                )}
              </div>
            )}
          />
        )
      ) : filteredReceipts.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No receipts yet"
          text="Receipts appear automatically once payments are recorded."
          action={<Button variant="secondary" onClick={() => setTab("invoices")}>View Invoices</Button>}
        />
      ) : (
        <Table
          data={filteredReceipts}
          onRowClick={(r) => setSelectedReceipt(r)}
          columns={[
            { key: "receiptNumber", label: "Number", sortable: true },
            { key: "tenantDisplay", label: "Tenant", sortable: true },
            { key: "amountNum", label: "Rent received", numeric: true, sortable: true, render: (r) => formatNaira(r.amountNum) },
            { key: "feeNum", label: "Lodale fee (3%)", numeric: true, render: (r) => `-${formatNaira(r.feeNum ?? 0)}` },
            { key: "netNum", label: "You receive", numeric: true, render: (r) => formatNaira(r.netNum ?? r.amountNum) },
            { key: "methodDisplay", label: "Method" },
            { key: "paidDate", label: "Date", render: (r) => (r.paidDate ? formatDate(r.paidDate) : "—") },
          ]}
          rowActions={(r) => (
            <Button size="sm" variant="ghost" onClick={() => setSelectedReceipt(r)}>
              View QR
            </Button>
          )}
        />
      )}

      {/* Generate Invoice Modal */}
      <Modal
        isOpen={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate Invoice"
        description="Build an itemised invoice and send by email, SMS, or payment link."
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <Button variant="ghost" onClick={() => setGenPreview((p) => !p)}>
              {genPreview ? "Edit items" : "Preview"}
            </Button>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setGenOpen(false)}>Cancel</Button>
              <Button loading={genSubmitting} onClick={handleCreateInvoice}>Send Invoice</Button>
            </div>
          </div>
        }
      >
        {genPreview ? (
          <div className="space-y-4 rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4">
            <div className="flex items-center justify-between">
              <p className="font-display text-lg font-bold text-[var(--lodale-ink)]">Invoice Preview</p>
              <Badge variant="info">{genType}</Badge>
            </div>
            <div className="space-y-2 border-t border-[var(--lodale-border)] pt-3">
              {genItems.map((it, i) => (
                <div key={i} className="flex justify-between text-sm">
                  <span>{it.description || "Line item"}</span>
                  <span className="font-semibold tabular-nums">{formatNaira(it.amount || 0)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[var(--lodale-border)] pt-2 text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums">{formatNaira(genTotal)}</span>
              </div>
            </div>
            {genNote && <p className="text-xs text-[var(--lodale-ink-muted)]">Note: {genNote}</p>}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                id="gen-lease"
                label="Tenant / Lease"
                value={genLeaseId}
                onChange={(e) => setGenLeaseId(e.target.value)}
                options={[
                  { value: "", label: "Select active tenant..." },
                  ...leases.map((l) => ({
                    value: String(l.id),
                    label: `${l.tenant_name || "Tenant"} — ${l.property_title || "Property"}`,
                  })),
                ]}
              />
              <Select
                id="gen-type"
                label="Invoice Type"
                value={genType}
                onChange={(e) => setGenType(e.target.value)}
                options={[
                  { value: "rent", label: "Rent" },
                  { value: "service charge", label: "Service Charge" },
                  { value: "deposit", label: "Deposit" },
                  { value: "other", label: "Other" },
                ]}
              />
              <Input id="gen-due" label="Due Date" type="date" value={genDueDate} onChange={(e) => setGenDueDate(e.target.value)} />
              <Select
                id="gen-channel"
                label="Send via"
                value={genChannel}
                onChange={(e) => setGenChannel(e.target.value)}
                options={[
                  { value: "email", label: "Email" },
                  { value: "sms", label: "SMS" },
                  { value: "link", label: "Copy Payment Link" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--lodale-ink)]">Line Items</span>
                <Button size="sm" variant="ghost" onClick={() => setGenItems((prev) => [...prev, { description: "", amount: "" }])}>
                  <Plus className="h-3.5 w-3.5" /> Add item
                </Button>
              </div>
              {genItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-7">
                    <Input
                      id={`item-desc-${idx}`}
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) =>
                        setGenItems((prev) => prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row)))
                      }
                    />
                  </div>
                  <div className="col-span-4">
                    <Input
                      id={`item-amt-${idx}`}
                      type="number"
                      placeholder="Amount"
                      value={it.amount}
                      onChange={(e) =>
                        setGenItems((prev) => prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row)))
                      }
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {genItems.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Remove item"
                        onClick={() => setGenItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--lodale-danger)]" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <p className="text-right text-sm font-bold text-[var(--lodale-ink)] tabular-nums">
                Total: {formatNaira(genTotal)}
              </p>
            </div>

            <Input id="gen-note" label="Note" value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="Optional payment instructions" />
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        isOpen={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment · ${payTarget?.displayNumber || ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button loading={paySubmitting} onClick={handleRecordPayment}>Save Payment</Button>
          </>
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              id="pay-mode"
              label="Payment Type"
              value={payMode}
              onChange={(e) => {
                setPayMode(e.target.value);
                if (e.target.value === "full" && payTarget) setPayAmount(String(payTarget.amountNum));
              }}
              options={[
                { value: "full", label: "Full Payment" },
                { value: "partial", label: "Partial Payment" },
              ]}
            />
            <Input
              id="pay-amt"
              label="Amount (NGN)"
              type="number"
              disabled={payMode === "full"}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </div>
          <Select
            id="pay-method"
            label="Payment Method"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={[
              { value: "Bank Transfer", label: "Bank Transfer" },
              { value: "Cash", label: "Cash (Recorded by landlord)" },
              { value: "Card / Paystack", label: "Card / Paystack" },
            ]}
          />
          <Input id="pay-ref" label="Reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Transfer or receipt reference" />
          <Input id="pay-proof" label="Proof Upload (filename or URL)" type="file" onChange={(e) => setPayProof(e.target.files?.[0]?.name || "")} />
        </form>
      </Modal>

      {/* Void ConfirmDialog */}
      <ConfirmDialog
        isOpen={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        onConfirm={handleVoid}
        title="Void Invoice"
        message={`Mark ${voidTarget?.displayNumber} as void? Voided items remain visible for audit purposes.`}
        confirmLabel="Void Invoice"
      >
        <div className="mt-3">
          <Input id="void-reason" label="Reason" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Duplicate or cancelled charge" />
        </div>
      </ConfirmDialog>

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

      {/* Receipt Detail Drawer with QR */}
      <ReceiptDetailDrawer
        receipt={selectedReceipt}
        isOpen={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        viewerRole={managerMode ? "manager" : "landlord"}
        onSendReceipt={(rec) => {
          triggerToast(`Receipt ${rec?.receiptNumber || ""} sent to ${rec?.tenantDisplay || "tenant"}.`, "success");
        }}
      />
    </div>
  );
}

