import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Home,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  AreaChart,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PreviewTag,
  ProgressBar,
  Select,
  SkeletonCard,
  StatCard,
  StatusChip,
  Switch,
} from "../../components/ui";
import { useProfileSync } from "../../hooks/useProfileSync";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { ratingService } from "../../services/ratingService";
import { getAutopayEnabled, requestMoveOut, setAutopayEnabled } from "../../services/mock/tenantHomeMock";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function toTitleCase(str = "") {
  return String(str)
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

function daysBetween(a, b) {
  return Math.ceil((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

function paymentStatusChip(status = "") {
  const s = String(status).toLowerCase();
  if (s === "paid" || s === "confirmed") return { status: "paid", label: "Confirmed" };
  if (s === "failed") return { status: "overdue", label: "Failed" };
  return { status: "pending", label: "Pending" };
}

export default function TenantHome() {
  const navigate = useNavigate();
  const { profile } = useProfileSync();
  const tenantId = profile?.id || safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ avg: 0, count: 0 });
  const [selectedLeaseId, setSelectedLeaseId] = useState("");
  const [autopay, setAutopay] = useState(getAutopayEnabled);
  const [balanceDrawerOpen, setBalanceDrawerOpen] = useState(false);

  const [moveOutOpen, setMoveOutOpen] = useState(false);
  const [moveOutDate, setMoveOutDate] = useState("");
  const [moveOutReason, setMoveOutReason] = useState("");
  const [submittingMoveOut, setSubmittingMoveOut] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, invRes, ratRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        tenantId ? ratingService.getTenantReviews?.(tenantId).catch(() => null) : null,
      ]);
      const leaseList = Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || [];
      setLeases(leaseList);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      if (leaseList.length > 0) {
        setSelectedLeaseId((prev) => prev || String(leaseList[0].id));
      }
      if (ratRes) {
        const list = Array.isArray(ratRes) ? ratRes : ratRes.ratings || ratRes.reviews || [];
        const avg = ratRes.averageRating ?? (list.length ? list.reduce((s, r) => s + Number(r.rating || 0), 0) / list.length : 0);
        setRatingSummary({ avg: Number(avg) || 0, count: list.length });
      }
    } catch (e) {
      setErr(errorMessage(e, "Unable to load your tenant dashboard."));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeLeases = useMemo(
    () => leases.filter((l) => ["active", "signed", "fully_signed"].includes(String(l.status || "").toLowerCase())),
    [leases]
  );

  const activeTenancy = useMemo(() => {
    const pool = activeLeases.length > 0 ? activeLeases : leases;
    return pool.find((l) => String(l.id) === String(selectedLeaseId)) || pool[0] || null;
  }, [activeLeases, leases, selectedLeaseId]);

  const tenantInvoices = useMemo(() => {
    if (!activeTenancy) return invoices;
    const match = invoices.filter(
      (i) => !i.lease_id || String(i.lease_id) === String(activeTenancy.id) || String(i.property_id) === String(activeTenancy.property_id)
    );
    return match.length > 0 ? match : invoices;
  }, [invoices, activeTenancy]);

  const unpaidInvoices = useMemo(
    () =>
      tenantInvoices.filter((inv) => {
        const s = String(inv.status || "").toLowerCase();
        return s !== "paid" && s !== "void" && s !== "cancelled";
      }),
    [tenantInvoices]
  );

  const balanceTotal = useMemo(
    () => unpaidInvoices.reduce((sum, inv) => sum + Number(inv.grand_total ?? inv.amount ?? 0), 0),
    [unpaidInvoices]
  );

  const balanceBreakdown = useMemo(() => {
    let rent = 0;
    let service = 0;
    let other = 0;
    for (const inv of unpaidInvoices) {
      const amt = Number(inv.grand_total ?? inv.amount ?? 0);
      const t = String(inv.invoice_type || inv.type || "rent").toLowerCase();
      if (t.includes("service")) service += amt;
      else if (t.includes("rent") || !inv.invoice_type) rent += amt;
      else other += amt;
    }
    return { rent, service, other };
  }, [unpaidInvoices]);

  const nextDueInvoice = useMemo(() => {
    return [...unpaidInvoices].sort(
      (a, b) => new Date(a.due_date || "2099-12-31").getTime() - new Date(b.due_date || "2099-12-31").getTime()
    )[0] || null;
  }, [unpaidInvoices]);

  const balanceMeta = useMemo(() => {
    if (balanceTotal <= 0 || !nextDueInvoice?.due_date) {
      return { state: "success", subtitle: "All caught up" };
    }
    const diff = daysBetween(new Date(), nextDueInvoice.due_date);
    if (diff < 0) return { state: "danger", subtitle: `Overdue by ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "day" : "days"}` };
    return { state: "warning", subtitle: `Due in ${diff} ${diff === 1 ? "day" : "days"}` };
  }, [balanceTotal, nextDueInvoice]);

  const recentPayments = useMemo(() => {
    return [...tenantInvoices]
      .filter((i) => ["paid", "confirmed", "pending", "failed", "payment_submitted"].includes(String(i.status || "").toLowerCase()))
      .sort((a, b) => new Date(b.paid_at || b.updated_at || b.created_at || 0) - new Date(a.paid_at || a.updated_at || a.created_at || 0));
  }, [tenantInvoices]);

  const latestPayment = recentPayments[0] || null;
  const failedPayment = recentPayments.find((p) => String(p.status || "").toLowerCase() === "failed") || null;

  const paymentTrend = useMemo(
    () =>
      recentPayments
        .slice(0, 6)
        .reverse()
        .map((p, idx) => ({
          name: p.paid_at ? formatDate(p.paid_at) : `#${idx + 1}`,
          value: Number(p.grand_total ?? p.amount ?? 0),
        })),
    [recentPayments]
  );

  const leaseMeta = useMemo(() => {
    if (!activeTenancy?.start_date || !activeTenancy?.end_date) {
      return { daysLeft: 0, pct: 0, canRenew: false };
    }
    const now = new Date();
    const total = Math.max(1, daysBetween(activeTenancy.start_date, activeTenancy.end_date));
    const left = Math.max(0, daysBetween(now, activeTenancy.end_date));
    const elapsed = Math.min(total, Math.max(0, total - left));
    return {
      daysLeft: left,
      pct: Math.round((elapsed / total) * 100),
      canRenew: left <= 90,
    };
  }, [activeTenancy]);

  const firstName = toTitleCase(profile?.first_name || "Tenant");
  const isPendingId = String(profile?.id_verification_status || "").toLowerCase() === "pending";

  const handleToggleAutopay = async (val) => {
    setAutopay(val);
    await setAutopayEnabled(val);
    triggerToast(val ? "Autopay enabled." : "Autopay paused.", "info");
  };

  const handleMoveOutSubmit = async (e) => {
    e.preventDefault();
    if (!moveOutDate) {
      triggerToast("Select your intended move-out date.", "error");
      return;
    }
    setSubmittingMoveOut(true);
    try {
      await requestMoveOut({ leaseId: activeTenancy?.id, moveOutDate, reason: moveOutReason });
      triggerToast("Move-out request sent to your landlord.", "success");
      setMoveOutOpen(false);
      setMoveOutDate("");
      setMoveOutReason("");
    } finally {
      setSubmittingMoveOut(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--lodale-ink)]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--lodale-ink-muted)]">
            Manage your rent, lease documents, and home requests in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {leases.length > 1 && (
            <div className="w-52">
              <Select
                id="tenancy-switcher"
                value={selectedLeaseId}
                onChange={(e) => setSelectedLeaseId(e.target.value)}
                options={leases.map((l) => ({
                  value: String(l.id),
                  label: l.property_title || "Tenancy",
                }))}
              />
            </div>
          )}
          {ratingSummary.count > 0 ? (
            <Badge variant="verified" className="px-3 py-1 text-xs">
              <Star className="h-3.5 w-3.5 fill-current" />
              <span className="tabular-nums">{ratingSummary.avg.toFixed(1)} ({ratingSummary.count})</span>
            </Badge>
          ) : isPendingId ? (
            <Badge variant="pending" className="px-3 py-1 text-xs">ID Verification Pending</Badge>
          ) : (
            <Badge variant="verified" className="px-3 py-1 text-xs">New · ID Verified</Badge>
          )}
        </div>
      </div>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : !activeTenancy ? (
        <EmptyState
          icon={Search}
          title="Find your next home"
          text="You do not have an active tenancy yet. Browse verified Nigerian rentals and apply online."
          action={
            <Button onClick={() => navigate("/dashboard/tenant/search")}>
              <Search className="h-4 w-4" /> Search Homes
            </Button>
          }
        />
      ) : (
        <>
          {/* Failed Payment Alert */}
          {failedPayment && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-5 w-5 text-[var(--lodale-danger)] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[var(--lodale-ink)]">
                      Your recent payment of {formatNaira(failedPayment.grand_total ?? failedPayment.amount)} did not go through.
                    </p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      {failedPayment.failure_reason || "Bank transfer or card authorization timed out."}
                    </p>
                  </div>
                </div>
                <Button size="sm" onClick={() => navigate("/dashboard/tenant/receipts")}>
                  <RefreshCw className="h-3.5 w-3.5" /> Try again
                </Button>
              </div>
            </Card>
          )}

          {/* 4 StatCards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 items-start">
            <StatCard
              icon={Wallet}
              label="Balance"
              value={formatNaira(balanceTotal)}
              state={balanceMeta.state}
              action={
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-xs font-medium text-[var(--lodale-ink-muted)]">{balanceMeta.subtitle}</span>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setBalanceDrawerOpen(true)}>Breakdown</Button>
                    {balanceTotal > 0 && (
                      <Button size="sm" onClick={() => navigate("/dashboard/tenant/receipts")}>Pay now</Button>
                    )}
                  </div>
                </div>
              }
            />

            <StatCard
              icon={Calendar}
              label="Next Rent Due"
              value={nextDueInvoice ? formatNaira(nextDueInvoice.grand_total ?? nextDueInvoice.amount) : formatNaira(0)}
              state={nextDueInvoice ? "info" : "neutral"}
              action={
                <div className="space-y-2 w-full">
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    {nextDueInvoice?.due_date
                      ? `${formatDate(nextDueInvoice.due_date)} (${balanceMeta.subtitle.toLowerCase()})`
                      : "No upcoming invoice"}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Switch checked={autopay} onChange={handleToggleAutopay} label="Autopay" />
                      <PreviewTag />
                    </div>
                  </div>
                  {activeTenancy.rent_collection === "instalments" && (
                    <p className="text-[11px] text-[var(--lodale-primary)] font-medium">Instalment schedule active</p>
                  )}
                </div>
              }
            />

            <Card>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--lodale-ink-muted)]">Recent Payments</span>
                  {latestPayment && (
                    <StatusChip
                      status={paymentStatusChip(latestPayment.status).status}
                      label={paymentStatusChip(latestPayment.status).label}
                    />
                  )}
                </div>
                <p className="font-display text-2xl font-bold text-[var(--lodale-ink)] tabular-nums">
                  {latestPayment ? formatNaira(latestPayment.grand_total ?? latestPayment.amount) : formatNaira(0)}
                </p>
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  {latestPayment?.paid_at ? formatDate(latestPayment.paid_at) : "No payments recorded yet"}
                </p>
                {paymentTrend.length > 1 && (
                  <div className="h-16 overflow-hidden">
                    <AreaChart data={paymentTrend} height={64} />
                  </div>
                )}
                {latestPayment && (
                  <Button size="sm" variant="ghost" onClick={() => navigate("/dashboard/tenant/receipts")}>
                    <Download className="h-3.5 w-3.5" /> Download receipt
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--lodale-ink-muted)]">My Lease</span>
                  <Badge variant="info" className="tabular-nums">{leaseMeta.daysLeft}d left</Badge>
                </div>
                <ProgressBar value={leaseMeta.pct} label="Term elapsed" showLabel />
                <div className="flex items-center justify-between gap-2">
                  <Button size="sm" variant="ghost" onClick={() => navigate("/dashboard/tenant/documents")}>
                    View lease
                  </Button>
                  {leaseMeta.canRenew && (
                    <Button size="sm" onClick={() => triggerToast("Renewal request sent to your landlord.", "success")}>
                      Renew
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Lower Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>My Tenancy</CardTitle>
                <Button size="sm" variant="ghost" onClick={() => navigate("/dashboard/tenant/documents")}>
                  View All
                </Button>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row gap-4">
                <div className="h-28 w-full sm:w-36 rounded-[14px] bg-[var(--lodale-surface-muted)] flex items-center justify-center overflow-hidden shrink-0">
                  {activeTenancy.cover_image ? (
                    <img src={activeTenancy.cover_image} alt={activeTenancy.property_title} className="h-full w-full object-cover" />
                  ) : (
                    <Home className="h-7 w-7 text-[var(--lodale-ink-muted)]" />
                  )}
                </div>
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[var(--lodale-ink)] truncate">
                      {activeTenancy.property_title || "Your Home"}
                    </h3>
                    <StatusChip status="verified" label="Active" />
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    {activeTenancy.property_address || "Nigeria"}
                  </p>
                  <p className="text-xs text-[var(--lodale-ink)]">
                    Unit: <strong>{activeTenancy.unit_name || activeTenancy.unit_number || "Main Unit"}</strong> · Type:{" "}
                    <strong>{activeTenancy.property_type || "Residential"}</strong>
                  </p>
                  <p className="text-xs text-[var(--lodale-ink-muted)] tabular-nums">
                    {activeTenancy.start_date ? formatDate(activeTenancy.start_date) : "—"} →{" "}
                    {activeTenancy.end_date ? formatDate(activeTenancy.end_date) : "—"}
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-5 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Make Payment</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--lodale-ink)] tabular-nums">{formatNaira(balanceTotal)}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      {unpaidInvoices.length} unpaid {unpaidInvoices.length === 1 ? "invoice" : "invoices"}
                    </p>
                  </div>
                  <Button onClick={() => navigate("/dashboard/tenant/receipts")}>
                    <CreditCard className="h-4 w-4" /> Pay now
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/maintenance")}>
                    <Wrench className="h-3.5 w-3.5" /> Report an issue
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/documents")}>
                    <FileText className="h-3.5 w-3.5" /> View lease
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/receipts")}>
                    <Download className="h-3.5 w-3.5" /> Latest receipt
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                    <MessageSquare className="h-3.5 w-3.5" /> Message landlord
                  </Button>
                  <Button size="sm" variant="ghost" className="col-span-2" onClick={() => setMoveOutOpen(true)}>
                    <LogOut className="h-3.5 w-3.5" /> Request move-out
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}

      {/* Balance Breakdown Drawer */}
      <Drawer
        isOpen={balanceDrawerOpen}
        onClose={() => setBalanceDrawerOpen(false)}
        title="Balance Breakdown"
        description="Exact sum of your unpaid invoices."
        footer={
          balanceTotal > 0 ? (
            <Button onClick={() => navigate("/dashboard/tenant/receipts")}>Proceed to Pay</Button>
          ) : (
            <Badge variant="verified"><CheckCircle2 className="h-3.5 w-3.5" /> All caught up</Badge>
          )
        }
      >
        <div className="divide-y divide-[var(--lodale-border)] rounded-[16px] border border-[var(--lodale-border)] px-4">
          <div className="flex justify-between py-3 text-sm">
            <span className="text-[var(--lodale-ink-muted)]">Rent</span>
            <span className="font-semibold tabular-nums">{formatNaira(balanceBreakdown.rent)}</span>
          </div>
          <div className="flex justify-between py-3 text-sm">
            <span className="text-[var(--lodale-ink-muted)]">Service Charge</span>
            <span className="font-semibold tabular-nums">{formatNaira(balanceBreakdown.service)}</span>
          </div>
          <div className="flex justify-between py-3 text-sm">
            <span className="text-[var(--lodale-ink-muted)]">Other</span>
            <span className="font-semibold tabular-nums">{formatNaira(balanceBreakdown.other)}</span>
          </div>
          <div className="flex justify-between py-3 text-base font-bold">
            <span>Total Balance</span>
            <span className="tabular-nums">{formatNaira(balanceTotal)}</span>
          </div>
        </div>
      </Drawer>

      {/* Request Move-Out Modal */}
      <Modal
        isOpen={moveOutOpen}
        onClose={() => setMoveOutOpen(false)}
        title="Request Move-Out"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoveOutOpen(false)}>Cancel</Button>
            <Button loading={submittingMoveOut} onClick={handleMoveOutSubmit}>Send Request</Button>
          </>
        }
      >
        <form onSubmit={handleMoveOutSubmit} className="space-y-4">
          <Input id="mo-date" label="Intended Move-out Date" type="date" value={moveOutDate} onChange={(e) => setMoveOutDate(e.target.value)} />
          <Input id="mo-reason" label="Reason (optional)" value={moveOutReason} onChange={(e) => setMoveOutReason(e.target.value)} placeholder="Relocation, end of term, etc." />
        </form>
      </Modal>
    </div>
  );
}
