import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  Download,
  FileText,
  Home,
  MessageSquare,
  Search,
  Star,
  Wallet,
  Wrench,
} from "lucide-react";
import {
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
  ProgressBar,
  SkeletonCard,
  StatCard,
  StatusChip,
} from "../../components/ui";
import { useProfileSync } from "../../hooks/useProfileSync";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import { safeGetItem } from "../../utils/safeStorage";

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

function daysBetween(a, b) {
  return Math.ceil((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

export default function TenantHome() {
  const navigate = useNavigate();
  const { profile } = useProfileSync();
  const tenantId = profile?.id || safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [properties, setProperties] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ avg: 0, count: 0 });
  const [balanceDrawerOpen, setBalanceDrawerOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, invRes, propRes, ratRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        propertyService.getProperties().catch(() => []),
        tenantId ? ratingService.getTenantReviews?.(tenantId).catch(() => null) : null,
      ]);
      const leaseList = Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || [];
      setLeases(leaseList);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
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

  const activeTenancy = useMemo(() => {
    const active = leases.filter((l) => ["active", "signed", "fully_signed"].includes(String(l.status || "").toLowerCase()));
    return active[0] || leases[0] || null;
  }, [leases]);

  const propertyRecord = useMemo(() => {
    if (!activeTenancy) return null;
    return properties.find((p) => String(p.id) === String(activeTenancy.property_id || activeTenancy.propertyId)) || null;
  }, [properties, activeTenancy]);

  const overdueInvoices = useMemo(() => {
    return invoices.filter((inv) => String(inv.status || "").toLowerCase() === "overdue");
  }, [invoices]);

  const unpaidInvoices = useMemo(() => {
    return invoices.filter((inv) => ["overdue", "pending", "partial"].includes(String(inv.status || "").toLowerCase()));
  }, [invoices]);

  const totalBalance = useMemo(() => {
    return unpaidInvoices.reduce((sum, inv) => sum + Number(inv.balance ?? (Number(inv.amount || 0) - Number(inv.paid_amount || 0))), 0);
  }, [unpaidInvoices]);

  const nextScheduledInvoice = useMemo(() => {
    const now = Date.now();
    const list = invoices
      .filter((inv) => {
        const st = String(inv.status || "").toLowerCase();
        if (st === "paid" || st === "void" || st === "overdue") return false;
        const due = inv.dueDate || inv.due_date;
        return due ? new Date(due).getTime() >= now - 86400000 : false;
      })
      .sort((a, b) => new Date(a.dueDate || a.due_date) - new Date(b.dueDate || b.due_date));
    return list[0] || null;
  }, [invoices]);

  const recentPayments = useMemo(() => {
    return invoices
      .filter((inv) => Number(inv.paid_amount || 0) > 0 || String(inv.status).toLowerCase() === "paid")
      .sort((a, b) => new Date(b.paid_at || b.issueDate || 0) - new Date(a.paid_at || a.issueDate || 0))
      .slice(0, 3);
  }, [invoices]);

  const leaseMeta = useMemo(() => {
    if (!activeTenancy?.start_date || !activeTenancy?.end_date) {
      return { daysLeft: 0, percent: 0, expiringSoon: false };
    }
    const total = Math.max(1, daysBetween(activeTenancy.start_date, activeTenancy.end_date));
    const elapsed = Math.max(0, Math.min(total, daysBetween(activeTenancy.start_date, new Date().toISOString())));
    const daysLeft = Math.max(0, daysBetween(new Date().toISOString(), activeTenancy.end_date));
    return {
      daysLeft,
      percent: Math.min(100, Math.max(0, Math.round((elapsed / total) * 100))),
      expiringSoon: daysLeft > 0 && daysLeft <= 90,
    };
  }, [activeTenancy]);

  const firstName = profile?.first_name || profile?.full_name?.split(" ")[0] || "there";
  const overdueAmount = overdueInvoices.reduce((s, i) => s + Number(i.balance ?? i.amount ?? 0), 0);
  const overdueDays = overdueInvoices[0]?.due_date
    ? Math.max(1, daysBetween(overdueInvoices[0].due_date, new Date().toISOString()))
    : 0;

  return (
    <div className="space-y-6">
      {/* Row 1: Greeting */}
      <div className="flex flex-wrap items-center justify-between gap-3" data-tour="tenant-greeting">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[var(--lodale-ink)]">
            {getGreeting()}, {firstName}
          </h1>
          {ratingSummary.count > 0 ? (
            <Badge variant="verified" className="gap-1">
              <Star className="h-3.5 w-3.5 fill-current" />
              {ratingSummary.avg.toFixed(1)} ({ratingSummary.count})
            </Badge>
          ) : (
            <Badge variant="verified">New · ID Verified</Badge>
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : !activeTenancy ? (
        <Card>
          <CardContent className="py-10">
            <EmptyState
              icon={Search}
              title="No active tenancy yet"
              text="Browse verified homes, save favourites, and track your rental applications in one place."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => navigate("/dashboard/tenant/search")}>
                    <Search className="h-4 w-4" /> Search Homes
                  </Button>
                  <Button variant="secondary" onClick={() => navigate("/dashboard/tenant/applications")}>
                    <FileText className="h-4 w-4" /> My Applications
                  </Button>
                </div>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Row 2: Slim overdue alert banner (only if overdue) */}
          {overdueInvoices.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] px-4 py-3 text-sm text-[var(--lodale-danger)]">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  Rent overdue by {overdueDays} {overdueDays === 1 ? "day" : "days"} · {formatNaira(overdueAmount)}
                </span>
              </div>
              <Button size="sm" variant="danger" onClick={() => navigate("/dashboard/tenant/receipts")}>
                Pay now
              </Button>
            </div>
          )}

          {/* Row 3: Three equal StatCards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" data-tour="tenant-kpis">
            <StatCard
              icon={Wallet}
              label="Balance"
              value={formatNaira(totalBalance)}
              state={overdueInvoices.length > 0 ? "danger" : totalBalance > 0 ? "warning" : "success"}
              action={
                <div className="flex items-center gap-3">
                  {totalBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => navigate("/dashboard/tenant/receipts")}
                      className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                    >
                      Pay now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBalanceDrawerOpen(true)}
                    className="text-xs font-medium text-[var(--lodale-ink-muted)] hover:underline cursor-pointer"
                  >
                    Breakdown
                  </button>
                </div>
              }
            />

            <StatCard
              icon={Calendar}
              label="Next rent due"
              value={nextScheduledInvoice ? formatNaira(nextScheduledInvoice.amount) : "No upcoming rent"}
              state={nextScheduledInvoice ? "info" : "neutral"}
              action={
                nextScheduledInvoice ? (
                  <span className="text-xs text-[var(--lodale-ink-muted)]">
                    {formatDate(nextScheduledInvoice.due_date || nextScheduledInvoice.dueDate)} · in{" "}
                    {Math.max(0, daysBetween(new Date().toISOString(), nextScheduledInvoice.due_date || nextScheduledInvoice.dueDate))} days
                  </span>
                ) : (
                  <span className="text-xs text-[var(--lodale-ink-muted)]">All caught up</span>
                )
              }
            />

            <StatCard
              icon={FileText}
              label="My Lease"
              value={`${leaseMeta.daysLeft} ${leaseMeta.daysLeft === 1 ? "day" : "days"} left`}
              state={leaseMeta.expiringSoon ? "warning" : "neutral"}
              action={
                <div className="w-full space-y-2">
                  <ProgressBar value={leaseMeta.percent} />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate("/dashboard/tenant/documents")}
                      className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                    >
                      View lease
                    </button>
                    {leaseMeta.expiringSoon && (
                      <button
                        type="button"
                        onClick={() => navigate("/dashboard/tenant/chat")}
                        className="text-xs font-semibold text-[var(--lodale-warning)] hover:underline cursor-pointer"
                      >
                        Renew
                      </button>
                    )}
                  </div>
                </div>
              }
            />
          </div>

          {/* Row 4: 8-col My Tenancy + 4-col Recent payments & Quick actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Card className="lg:col-span-8 flex flex-col">
              <CardHeader>
                <CardTitle>My Tenancy</CardTitle>
                <StatusChip status="verified" label="Active" />
              </CardHeader>
              <CardContent className="flex-1 flex flex-col sm:flex-row gap-5">
                <div className="sm:w-56 h-44 sm:h-auto rounded-[16px] bg-[var(--lodale-surface-muted)] overflow-hidden shrink-0 flex items-center justify-center">
                  {propertyRecord?.cover_image ? (
                    <img
                      src={propertyRecord.cover_image}
                      alt={activeTenancy.property_title || activeTenancy.property_name || propertyRecord.title || propertyRecord.name || "Property"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-4 text-center text-[var(--lodale-ink-muted)]">
                      <Home className="h-7 w-7" />
                      <span className="text-xs font-medium">{activeTenancy.property_title || activeTenancy.property_name || propertyRecord?.title}</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[var(--lodale-ink)] truncate">
                      {activeTenancy.property_title || activeTenancy.property_name || propertyRecord?.title || propertyRecord?.name || "My Home"}
                    </h2>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      {propertyRecord?.address || propertyRecord?.location}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Unit</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">{activeTenancy.unit_name || "Main Unit"}</span>
                    </div>
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Property type</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">{propertyRecord?.property_type || "Apartment"}</span>
                    </div>
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Lease term</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">
                        {formatDate(activeTenancy.start_date)} – {formatDate(activeTenancy.end_date)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Landlord</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">{activeTenancy.landlord_name || propertyRecord?.landlordName}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--lodale-border)] flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--lodale-ink-muted)] capitalize">
                      {activeTenancy.rent_period || "annual"} plan
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                      <MessageSquare className="h-3.5 w-3.5" /> Message
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-4 flex flex-col gap-6">
              <Card className="flex-1">
                <CardHeader>
                  <CardTitle>Recent payments</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {recentPayments.length === 0 ? (
                    <p className="text-xs text-[var(--lodale-ink-muted)]">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--lodale-border)]">
                      {recentPayments.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold tabular-nums text-[var(--lodale-ink)]">
                              {formatNaira(p.paid_amount ?? p.amount)}
                            </p>
                            <p className="text-[11px] text-[var(--lodale-ink-muted)]">
                              {formatDate(p.paid_at || p.issue_date)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusChip status="paid" label="Confirmed" />
                            <button
                              type="button"
                              aria-label="Download receipt"
                              onClick={() => navigate("/dashboard/tenant/receipts")}
                              className="rounded-lg p-1.5 text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" size="sm" onClick={() => navigate("/dashboard/tenant/maintenance")}>
                  <Wrench className="h-3.5 w-3.5" /> Report an issue
                </Button>
                <Button variant="secondary" size="sm" onClick={() => navigate("/dashboard/tenant/chat")}>
                  <MessageSquare className="h-3.5 w-3.5" /> Message landlord
                </Button>
                <Button variant="secondary" size="sm" onClick={() => navigate("/dashboard/tenant/documents")}>
                  <FileText className="h-3.5 w-3.5" /> View lease
                </Button>
                <Button variant="secondary" size="sm" onClick={() => navigate("/dashboard/tenant/receipts")}>
                  <Download className="h-3.5 w-3.5" /> Latest receipt
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Balance Breakdown Drawer */}
      <Drawer
        isOpen={balanceDrawerOpen}
        onClose={() => setBalanceDrawerOpen(false)}
        title="Balance Breakdown"
        description="Unpaid and upcoming invoices for your current tenancy."
        footer={
          totalBalance > 0 ? (
            <Button onClick={() => navigate("/dashboard/tenant/receipts")}>Pay now</Button>
          ) : null
        }
      >
        {unpaidInvoices.length === 0 ? (
          <p className="text-sm text-[var(--lodale-ink-muted)]">You have no unpaid invoices.</p>
        ) : (
          <div className="divide-y divide-[var(--lodale-border)]">
            {unpaidInvoices.map((inv) => (
              <div key={inv.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">
                    {inv.description || inv.invoiceNumber}
                  </p>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    Due {formatDate(inv.due_date || inv.dueDate)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold tabular-nums text-[var(--lodale-ink)]">
                    {formatNaira(inv.balance ?? inv.amount)}
                  </p>
                  <StatusChip
                    status={inv.status === "overdue" ? "overdue" : "pending"}
                    label={inv.status === "overdue" ? "Overdue" : "Pending"}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  );
}
