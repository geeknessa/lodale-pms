import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BellOff,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  Home,
  Info,
  MessageSquare,
  Plus,
  ShieldAlert,
  Star,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  PreviewTag,
  Select,
  SkeletonCard,
  StatCard,
  StatusChip,
} from "../../components/ui";
import { useProfileSync } from "../../hooks/useProfileSync";
import { propertyService } from "../../services/propertyService";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { applicationService } from "../../services/applicationService";
import { maintenanceService } from "../../services/maintenanceService";
import { ratingService } from "../../services/ratingService";
import { notificationService } from "../../services/notificationService";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

const SNOOZE_KEY = "lodale_needs_attention_snooze";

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

function plural(n, word) {
  const num = Number(n) || 0;
  return `${num} ${num === 1 ? word : `${word}s`}`;
}

function propertyMetaSummary(prop) {
  const unitsCount = Array.isArray(prop?.units) ? prop.units.length : Number(prop?.unit_count || 0);
  if (unitsCount > 0) return plural(unitsCount, "unit");
  const beds = Number(prop?.bedrooms || 0);
  const baths = Number(prop?.bathrooms || 0);
  const parts = [];
  if (beds > 0) parts.push(plural(beds, "Bed"));
  if (baths > 0) parts.push(plural(baths, "Bath"));
  return parts.join(" · ");
}

function relativeTime(iso) {
  if (!iso) return "Just now";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

function propertyChipStatus(status = "") {
  const s = String(status).toLowerCase();
  if (s === "approved" || s === "active" || s === "live") return { status: "verified", label: "Live" };
  if (s === "pending" || s === "pending_review" || s === "in_review") return { status: "pending", label: "In review" };
  return { status: "neutral", label: "Draft" };
}

function readSnoozed() {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const now = Date.now();
    const active = {};
    for (const [k, until] of Object.entries(parsed)) {
      if (Number(until) > now) active[k] = until;
    }
    return active;
  } catch {
    return {};
  }
}

export default function LandlordHome() {
  const navigate = useNavigate();
  const { profile } = useProfileSync();

  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [properties, setProperties] = useState([]);
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [applications, setApplications] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ avg: 0, count: 0 });

  const [chartPeriod, setChartPeriod] = useState("this_year");
  const [incomeMode, setIncomeMode] = useState("cash"); // "cash" | "earned"
  const [snoozed, setSnoozed] = useState(readSnoozed);

  const landlordId =
    profile?.id ||
    safeGetItem("session", "db_user_id") ||
    safeGetItem("local", "db_user_id");

  const loadHome = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const [propsRes, leasesRes, invRes, appsRes, maintRes, notifRes, ratRes] =
        await Promise.all([
          landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
          leaseService.getMyLeases().catch(() => []),
          rentService.getMyInvoices().catch(() => []),
          applicationService.getLandlordApplications().catch(() => []),
          maintenanceService.getMyRequests().catch(() => []),
          notificationService.getMyNotifications().catch(() => []),
          landlordId ? ratingService.getLandlordReviews(landlordId).catch(() => null) : null,
        ]);

      setProperties(Array.isArray(propsRes) ? propsRes : propsRes?.properties || []);
      setLeases(Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setApplications(Array.isArray(appsRes) ? appsRes : appsRes?.applications || []);
      setMaintenance(Array.isArray(maintRes) ? maintRes : maintRes?.requests || []);
      setNotifications(Array.isArray(notifRes) ? notifRes : notifRes?.notifications || []);
      if (ratRes) {
        const list = Array.isArray(ratRes) ? ratRes : ratRes.ratings || [];
        const avg = ratRes.averageRating ?? (list.length ? list.reduce((s, r) => s + Number(r.rating || 0), 0) / list.length : 0);
        setRatingSummary({ avg: Number(avg) || 0, count: list.length });
      }
    } catch (err) {
      setLoadErr(errorMessage(err, "Unable to load your dashboard right now."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const firstName = toTitleCase(profile?.first_name || "Landlord");
  const isManualReview = String(profile?.id_verification_status || "").toLowerCase() === "pending";
  const inReviewProps = useMemo(
    () => properties.filter((p) => ["pending", "pending_review", "in_review"].includes(String(p.status).toLowerCase())),
    [properties]
  );

  const metrics = useMemo(() => {
    const liveCount = properties.filter((p) => ["approved", "active", "live"].includes(String(p.status).toLowerCase())).length;
    const reviewCount = properties.filter((p) => ["pending", "pending_review", "in_review"].includes(String(p.status).toLowerCase())).length;
    const activeLeases = leases.filter((l) => ["active", "signed"].includes(String(l.status).toLowerCase()));
    const pendingApps = applications.filter((a) => ["pending", "submitted", "under_review"].includes(String(a.status).toLowerCase()));

    const now = new Date();
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

    let thisMonthPaid = 0;
    let prevMonthPaid = 0;
    let totalCollected = 0;
    const paidTenantsThisMonth = new Set();

    for (const inv of invoices) {
      const amt = Number(inv.grand_total ?? inv.amount ?? 0);
      if (String(inv.status).toLowerCase() === "paid") {
        totalCollected += amt;
        const ym = String(inv.paid_at || inv.updated_at || inv.due_date || "").slice(0, 7);
        if (ym === curYm) {
          thisMonthPaid += amt;
          if (inv.tenant_id) paidTenantsThisMonth.add(inv.tenant_id);
        } else if (ym === prevYm) {
          prevMonthPaid += amt;
        }
      }
    }

    const changePct =
      prevMonthPaid > 0
        ? `${Math.round(((thisMonthPaid - prevMonthPaid) / prevMonthPaid) * 100)}%`
        : "New";

    const overdueCount = invoices.filter((inv) => {
      const st = String(inv.status).toLowerCase();
      return st === "overdue" || (st === "unpaid" && inv.due_date && new Date(inv.due_date) < now);
    }).length;

    const openMaintenance = maintenance.filter((m) => !["resolved", "cancelled"].includes(String(m.status).toLowerCase())).length;

    const in60Days = new Date(now.getTime() + 60 * 86400000);
    const endingSoon = activeLeases.filter((l) => l.end_date && new Date(l.end_date) <= in60Days && new Date(l.end_date) >= now).length;

    return {
      totalProps: properties.length,
      liveCount,
      reviewCount,
      activeTenants: activeLeases.length,
      pendingAppsCount: pendingApps.length,
      thisMonthPaid,
      prevMonthPaid,
      changePct,
      paidTenantsCount: paidTenantsThisMonth.size,
      totalCollected,
      overdueCount,
      openMaintenance,
      endingSoon,
    };
  }, [properties, leases, invoices, applications, maintenance]);

  const chartData = useMemo(() => {
    const monthsCount = chartPeriod === "last_6" ? 6 : 12;
    const now = new Date();
    const baseYear = chartPeriod === "last_year" ? now.getFullYear() - 1 : now.getFullYear();
    const buckets = [];
    for (let i = 0; i < monthsCount; i++) {
      const d = chartPeriod === "last_6"
        ? new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
        : new Date(baseYear, i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      buckets.push({
        key,
        name: d.toLocaleString("en-NG", { month: "short" }),
        collected: 0,
        expected: 0,
      });
    }
    const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]));

    for (const inv of invoices) {
      const amt = Number(inv.grand_total ?? inv.amount ?? 0);
      const dueYm = String(inv.due_date || "").slice(0, 7);
      if (byKey[dueYm]) byKey[dueYm].expected += amt;

      if (String(inv.status).toLowerCase() === "paid") {
        if (incomeMode === "earned" && inv.billing_period_start && inv.billing_period_end) {
          const s = new Date(inv.billing_period_start);
          const e = new Date(inv.billing_period_end);
          const span = Math.max(1, (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth()) + 1);
          const monthly = Math.round(amt / span);
          for (let m = 0; m < span; m++) {
            const cur = new Date(s.getFullYear(), s.getMonth() + m, 1);
            const k = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}`;
            if (byKey[k]) byKey[k].collected += monthly;
          }
        } else {
          const paidYm = String(inv.paid_at || inv.due_date || "").slice(0, 7);
          if (byKey[paidYm]) byKey[paidYm].collected += amt;
        }
      }
    }
    return buckets;
  }, [invoices, chartPeriod, incomeMode]);

  const hasChartData = chartData.some((d) => d.collected > 0 || d.expected > 0);

  const attentionItems = useMemo(() => {
    const items = [
      { id: "overdue", icon: AlertCircle, label: "Overdue rent", count: metrics.overdueCount, to: "/dashboard/landlord/tenants", tone: "text-[var(--lodale-danger)]" },
      { id: "apps", icon: ClipboardList, label: "New applications", count: metrics.pendingAppsCount, to: "/dashboard/landlord/applications", tone: "text-[var(--lodale-warning)]" },
      { id: "maint", icon: Wrench, label: "Open maintenance requests", count: metrics.openMaintenance, to: "/dashboard/landlord/maintenance", tone: "text-[var(--lodale-warning)]" },
      { id: "ending", icon: FileWarning, label: "Leases ending within 60 days", count: metrics.endingSoon, to: "/dashboard/landlord/tenants", tone: "text-[var(--lodale-info)]" },
      { id: "review", icon: Clock, label: "Listings in review", count: metrics.reviewCount, to: "/dashboard/landlord/properties", tone: "text-[var(--lodale-ink-muted)]" },
    ];
    return items.filter((item) => item.count > 0 && !snoozed[item.id]);
  }, [metrics, snoozed]);

  const snoozeItem = (id) => {
    const until = Date.now() + 24 * 60 * 60 * 1000;
    const next = { ...snoozed, [id]: until };
    setSnoozed(next);
    try {
      localStorage.setItem(SNOOZE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    triggerToast("Snoozed for 24 hours.", "info");
  };

  const recentActivity = useMemo(() => {
    const events = [];
    for (const inv of invoices.slice(0, 5)) {
      if (String(inv.status).toLowerCase() === "paid") {
        events.push({
          id: `inv-${inv.id}`,
          icon: Wallet,
          text: `Rent paid (${formatNaira(inv.grand_total ?? inv.amount)})`,
          at: inv.paid_at || inv.updated_at || inv.created_at,
        });
      }
    }
    for (const app of applications.slice(0, 5)) {
      events.push({
        id: `app-${app.id}`,
        icon: ClipboardList,
        text: `Application from ${app.tenant_name || app.first_name || "Tenant"}`,
        at: app.created_at,
      });
    }
    for (const m of maintenance.slice(0, 5)) {
      events.push({
        id: `mnt-${m.id}`,
        icon: Wrench,
        text: `Maintenance: ${m.title || "Repair request"}`,
        at: m.updated_at || m.created_at,
      });
    }
    for (const n of notifications.slice(0, 5)) {
      if (String(n.type || "").includes("message")) {
        events.push({
          id: `msg-${n.id}`,
          icon: MessageSquare,
          text: n.title || n.message || "New message",
          at: n.created_at,
        });
      }
    }
    return events
      .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime())
      .slice(0, 8);
  }, [invoices, applications, maintenance, notifications]);

  return (
    <div className="space-y-6">
      {/* Row 1: Greeting */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--lodale-ink)]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--lodale-ink-muted)]">
            Here&apos;s what&apos;s happening with your properties today.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {ratingSummary.count > 0 ? (
            <Badge variant="verified" className="px-3 py-1 text-xs">
              <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span className="tabular-nums">{ratingSummary.avg.toFixed(1)} ({ratingSummary.count})</span>
            </Badge>
          ) : isManualReview ? (
            <Badge variant="pending" className="px-3 py-1 text-xs">
              ID Verification Pending
            </Badge>
          ) : (
            <Badge variant="verified" className="px-3 py-1 text-xs">
              New · ID Verified
            </Badge>
          )}
        </div>
      </div>

      {/* Verification notice ONLY if ID is really pending; otherwise neutral info line for listings in review */}
      {isManualReview ? (
        <Card className="border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)]" padding="p-4">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-[var(--lodale-warning)] shrink-0" />
            <p className="text-sm font-medium text-[var(--lodale-ink)]">
              Your identity verification is currently under manual review. Listings will go live once approved.
            </p>
          </div>
        </Card>
      ) : inReviewProps.length > 0 && (
        <Card className="border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]" padding="p-3.5">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 text-[var(--lodale-info)] shrink-0" aria-hidden="true" />
            <p className="text-sm text-[var(--lodale-ink)]">
              {inReviewProps.length === 1
                ? `${inReviewProps[0].title || "Your listing"} is in review. It goes live once approved.`
                : `${inReviewProps.map((p) => p.title).filter(Boolean).join(", ") || `${inReviewProps.length} listings`} are in review. They go live once approved.`}
            </p>
          </div>
        </Card>
      )}

      {loadErr && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-[var(--lodale-danger)]">{loadErr}</p>
            <Button size="sm" variant="secondary" onClick={loadHome}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Row 2: 4 StatCards (2x2 on mobile, 4 cols on desktop) */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <Link to="/dashboard/landlord/properties" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] rounded-[24px]">
            <StatCard
              icon={Building2}
              label="Properties"
              value={metrics.totalProps}
              state="info"
              action={
                <span className="text-xs text-[var(--lodale-ink-muted)] tabular-nums">
                  {metrics.liveCount} live · {metrics.reviewCount} in review
                </span>
              }
            />
          </Link>

          <Link to="/dashboard/landlord/tenants" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] rounded-[24px]">
            <StatCard
              icon={Users}
              label="Tenants"
              value={metrics.activeTenants}
              state="success"
              action={
                <span className="text-xs text-[var(--lodale-ink-muted)] tabular-nums">
                  {metrics.activeTenants} active · {metrics.pendingAppsCount} pending
                </span>
              }
            />
          </Link>

          <Link to="/dashboard/landlord/finance/receipts" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] rounded-[24px]">
            <StatCard
              icon={Wallet}
              label="This Month's Rent Received"
              value={formatNaira(metrics.thisMonthPaid)}
              change={metrics.changePct}
              changeDirection={metrics.prevMonthPaid > metrics.thisMonthPaid ? "down" : "up"}
              state="success"
              action={
                <span className="text-xs text-[var(--lodale-ink-muted)] tabular-nums">
                  {metrics.paidTenantsCount} of {metrics.activeTenants} tenants paid
                </span>
              }
            />
          </Link>

          <Link to="/dashboard/landlord/finance/overview" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] rounded-[24px]">
            <StatCard
              icon={CheckCircle2}
              label="Total Collected Revenue"
              value={formatNaira(metrics.totalCollected)}
              state="neutral"
              action={
                <span className="text-xs text-[var(--lodale-ink-muted)]">Ledger total</span>
              }
            />
          </Link>
        </div>
      )}

      {/* Row 3: Rental Income Overview (8 cols) + Needs Attention (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8">
          <CardHeader className="flex-col sm:flex-row sm:items-center">
            <div>
              <CardTitle>Rental Income Overview</CardTitle>
              <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">
                Collected vs Expected rent
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setIncomeMode("cash")}
                  className={`px-2.5 py-1 rounded-[8px] font-medium cursor-pointer ${
                    incomeMode === "cash" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"
                  }`}
                >
                  Cash received
                </button>
                <button
                  type="button"
                  onClick={() => setIncomeMode("earned")}
                  className={`px-2.5 py-1 rounded-[8px] font-medium cursor-pointer ${
                    incomeMode === "earned" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"
                  }`}
                >
                  Rent earned
                </button>
              </div>
              <div className="w-36">
                <Select
                  id="income-period"
                  value={chartPeriod}
                  onChange={(e) => setChartPeriod(e.target.value)}
                  options={[
                    { value: "this_year", label: "This Year" },
                    { value: "last_6", label: "Last 6 Months" },
                    { value: "last_year", label: "Last Year" },
                  ]}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {hasChartData ? (
              <BarChart
                data={chartData}
                series={[
                  { key: "collected", label: "Collected", color: "var(--lodale-primary)" },
                  { key: "expected", label: "Expected", color: "var(--lodale-accent)" },
                ]}
              />
            ) : (
              <EmptyState
                icon={Wallet}
                title="No rent recorded yet"
                text="Issued invoices and recorded rent payments will appear here."
                action={
                  <Button onClick={() => navigate("/dashboard/landlord/finance/receipts")}>
                    Send an invoice
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Needs Attention</CardTitle>
            <PreviewTag />
          </CardHeader>
          <CardContent>
            {attentionItems.length === 0 ? (
              <div className="flex items-center gap-2.5 py-2 text-sm text-[var(--lodale-ink-muted)]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--lodale-success)]" aria-hidden="true" />
                <span>All clear — nothing needs attention right now.</span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--lodale-border)]">
                {attentionItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 py-3">
                      <Link
                        to={item.to}
                        className="flex flex-1 items-center gap-2.5 min-w-0 hover:opacity-80"
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${item.tone}`} aria-hidden="true" />
                        <span className="text-sm font-medium text-[var(--lodale-ink)] truncate">
                          {item.label}
                        </span>
                        <Badge variant="neutral" className="tabular-nums">{item.count}</Badge>
                      </Link>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => snoozeItem(item.id)}
                          aria-label={`Snooze ${item.label}`}
                          title="Snooze for 24h"
                          className="rounded-lg p-1.5 text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                        >
                          <BellOff className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          to={item.to}
                          aria-label={`Open ${item.label}`}
                          className="rounded-lg p-1.5 text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)]"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 4: My Properties (8 cols) + Recent Activity (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>My Properties</CardTitle>
            <Link
              to="/dashboard/landlord/properties"
              className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline"
            >
              View All
            </Link>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {properties.slice(0, 6).map((prop) => {
                const chip = propertyChipStatus(prop.status);
                const rentNum = Number(prop.rent_amount || 0);
                return (
                  <Link
                    key={prop.id}
                    to={`/dashboard/landlord/properties/${prop.id}`}
                    className="group rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] overflow-hidden hover:border-[var(--lodale-primary)] transition-colors"
                  >
                    <div className="h-32 bg-[var(--lodale-surface-muted)] overflow-hidden">
                      {prop.cover_image ? (
                        <img
                          src={prop.cover_image}
                          alt={prop.title}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[var(--lodale-ink-muted)]">
                          <Home className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-[var(--lodale-ink)] truncate">
                          {prop.title}
                        </h4>
                        <StatusChip status={chip.status} label={chip.label} />
                      </div>
                      <p className="text-xs text-[var(--lodale-ink-muted)] truncate">
                        {[prop.city, prop.state].filter(Boolean).join(", ") || prop.address_line1 || "Nigeria"}
                      </p>
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--lodale-border)]">
                        <span className="text-[var(--lodale-ink-muted)]">
                          {propertyMetaSummary(prop)}
                        </span>
                        <span className="font-bold text-[var(--lodale-ink)] tabular-nums">
                          {rentNum > 0 ? formatNaira(rentNum) : "Rent not set"}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}

              {properties.length < 3 && (
                <Link
                  to="/dashboard/landlord/add-property"
                  className="flex flex-col items-center justify-center gap-2 min-h-[210px] rounded-[16px] border-2 border-dashed border-[var(--lodale-border)] hover:border-[var(--lodale-primary)] text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-primary)] transition-colors p-4 text-center"
                >
                  <Plus className="h-6 w-6" />
                  <span className="text-sm font-semibold">Add a property</span>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <div className="flex items-center gap-2.5 py-2 text-sm text-[var(--lodale-ink-muted)]">
                <Clock className="h-4 w-4 shrink-0 text-[var(--lodale-ink-muted)]" aria-hidden="true" />
                <span>Recent activity will appear here.</span>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--lodale-border)]">
                {recentActivity.map((ev) => {
                  const Icon = ev.icon;
                  return (
                    <li key={ev.id} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)]">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[var(--lodale-ink)] truncate">{ev.text}</p>
                        <p className="text-[11px] text-[var(--lodale-ink-muted)] tabular-nums">
                          {relativeTime(ev.at)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
