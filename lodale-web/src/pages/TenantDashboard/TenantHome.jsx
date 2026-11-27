import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  Download,
  FileText,
  Home,
  Mail,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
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
  formatEnumLabel,
  formatNaira,
  formatPropertyType,
  ProgressBar,
  SkeletonCard,
  StatCard,
  StatusChip,
  toNormalAddressCase,
  toTitleCase,
} from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
import { useProfileSync } from "../../hooks/useProfileSync";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import { safeGetItem } from "../../utils/safeStorage";
import WriteReviewDrawer from "../../components/WriteReviewDrawer";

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
  const [receipts, setReceipts] = useState([]);
  const [properties, setProperties] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ avg: 0, count: 0 });
  const [balanceDrawerOpen, setBalanceDrawerOpen] = useState(false);
  const [tenancyDetail, setTenancyDetail] = useState(null);
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const [eligibleReview, setEligibleReview] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, invRes, recRes, propRes, ratRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        apiClient("/receipts").catch(() => []),
        propertyService.getProperties().catch(() => []),
        tenantId ? ratingService.getTenantReviews?.(tenantId).catch(() => null) : null,
      ]);
      const leaseList = Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || [];
      setLeases(leaseList);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setReceipts(Array.isArray(recRes) ? recRes : recRes?.receipts || []);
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

  useEffect(() => {
    let active = true;
    const tid = activeTenancy?.tenancy_id;
    if (!tid) {
      setTenancyDetail(null);
      return;
    }
    apiClient(`/tenancies/${encodeURIComponent(tid)}`)
      .then((res) => {
        if (active) setTenancyDetail(res || null);
      })
      .catch(() => {
        if (active) setTenancyDetail(null);
      });
    ratingService.getEligibleReviews?.()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const match = list.find((r) => String(r.tenancy_id) === String(tid));
        setEligibleReview(match || null);
      })
      .catch(() => { });
    return () => { active = false; };
  }, [activeTenancy?.tenancy_id]);

  const propertyRecord = useMemo(() => {
    if (!activeTenancy) return null;
    return properties.find((p) => String(p.id) === String(activeTenancy.property_id || activeTenancy.propertyId)) || null;
  }, [properties, activeTenancy]);

  const overdueInvoices = useMemo(() => {
    return invoices.filter((inv) => String(inv.status || "").toLowerCase() === "overdue");
  }, [invoices]);

  const unpaidInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const st = String(inv.status || "").toLowerCase();
      return !["paid", "void", "cancelled", "refunded"].includes(st);
    });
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
    if (receipts.length > 0) {
      return [...receipts]
        .sort((a, b) => new Date(b.issued_at || b.created_at || 0) - new Date(a.issued_at || a.created_at || 0))
        .slice(0, 3)
        .map((r) => ({
          id: r.id,
          isReceipt: true,
          amount: Number(r.amount ?? (r.amount_kobo ? Number(r.amount_kobo) / 100 : 0)),
          date: r.issued_at || r.created_at,
        }));
    }
    return invoices
      .filter((inv) => Number(inv.paid_amount || 0) > 0 || String(inv.status).toLowerCase() === "paid")
      .sort((a, b) => new Date(b.paid_at || b.issueDate || 0) - new Date(a.paid_at || a.issueDate || 0))
      .slice(0, 3)
      .map((inv) => ({
        id: inv.id,
        isReceipt: false,
        amount: Number(inv.paid_amount ?? inv.amount ?? 0),
        date: inv.paid_at || inv.issue_date || inv.issueDate,
      }));
  }, [receipts, invoices]);

  const leaseMeta = useMemo(() => {
    if (!activeTenancy?.start_date || !activeTenancy?.end_date) {
      return { daysLeft: 0, percent: 0, expiringSoon: false, startsInDays: 0 };
    }
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const startStr = String(activeTenancy.start_date).slice(0, 10);
    const startsInDays = startStr > todayStr ? Math.max(1, daysBetween(todayStr, startStr)) : 0;
    const total = Math.max(1, daysBetween(activeTenancy.start_date, activeTenancy.end_date));
    const elapsed = startsInDays > 0 ? 0 : Math.max(0, Math.min(total, daysBetween(activeTenancy.start_date, todayStr)));
    const daysLeft = Math.max(0, daysBetween(todayStr, activeTenancy.end_date));
    return {
      daysLeft,
      startsInDays,
      percent: Math.min(100, Math.max(0, Math.round((elapsed / total) * 100))),
      expiringSoon: daysLeft > 0 && daysLeft <= 90,
    };
  }, [activeTenancy]);

  const firstName = profile?.first_name || profile?.full_name?.split(" ")[0] || "there";
  const overdueAmount = overdueInvoices.reduce((s, i) => s + Number(i.balance ?? i.amount ?? 0), 0);
  const overdueDays = overdueInvoices[0]?.due_date
    ? Math.max(1, daysBetween(overdueInvoices[0].due_date, new Date().toISOString()))
    : 0;
  const nextUnpaidDue = useMemo(() => {
    const sorted = [...unpaidInvoices]
      .filter((i) => i.due_date || i.dueDate)
      .sort((a, b) => new Date(a.due_date || a.dueDate) - new Date(b.due_date || b.dueDate));
    const dueStr = sorted[0]?.due_date || sorted[0]?.dueDate;
    if (!dueStr) return 0;
    return Math.max(0, daysBetween(new Date().toISOString().slice(0, 10), String(dueStr).slice(0, 10)));
  }, [unpaidInvoices]);
  const tenancyStatusLower = String(tenancyDetail?.tenancy?.status || activeTenancy?.tenancy_status || activeTenancy?.status || "").toLowerCase();
  const hasUnpaidMoveIn = unpaidInvoices.some((inv) => String(inv.invoice_type || inv.type || "").toLowerCase() === "move_in");
  const isReadyForMoveIn =
    leaseMeta.startsInDays > 0 ||
    (tenancyStatusLower !== "active" && hasUnpaidMoveIn);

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

          {/* Before start date next-step card */}
          {leaseMeta.startsInDays > 0 && (
            <Card className="border-[var(--lodale-primary)]/25 bg-[var(--lodale-primary-soft)]/30" padding="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[var(--lodale-ink)]">
                    Your tenancy starts in {leaseMeta.startsInDays} {leaseMeta.startsInDays === 1 ? "day" : "days"}
                  </p>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    {!activeTenancy.tenant_signed_at
                      ? "Next step: review and sign your tenancy agreement."
                      : totalBalance > 0
                        ? "Next step: pay your move-in invoice to confirm your tenancy."
                        : `Move-in date: ${formatDate(activeTenancy.start_date)}. Everything is ready.`}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    navigate(
                      !activeTenancy.tenant_signed_at
                        ? "/dashboard/tenant/documents"
                        : totalBalance > 0
                          ? "/dashboard/tenant/receipts"
                          : "/dashboard/tenant/documents"
                    )
                  }
                >
                  {!activeTenancy.tenant_signed_at
                    ? "Sign lease"
                    : totalBalance > 0
                      ? "Pay move-in invoice"
                      : "View lease"}
                </Button>
              </div>
            </Card>
          )}

          {/* Row 3: Three equal StatCards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" data-tour="tenant-kpis">
            <StatCard
              icon={Wallet}
              label="Balance"
              value={formatNaira(totalBalance)}
              state={overdueInvoices.length > 0 ? "danger" : totalBalance > 0 ? "warning" : "success"}
              action={
                totalBalance <= 0 ? (
                  <span className="text-xs font-medium text-[var(--lodale-success)]">All caught up</span>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-medium ${overdueInvoices.length > 0 ? "text-[var(--lodale-danger)]" : "text-[var(--lodale-warning)]"
                        }`}
                    >
                      {overdueInvoices.length > 0
                        ? `Overdue by ${overdueDays} ${overdueDays === 1 ? "day" : "days"}`
                        : `Due in ${nextUnpaidDue} ${nextUnpaidDue === 1 ? "day" : "days"}`}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigate("/dashboard/tenant/receipts")}
                        className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                      >
                        Pay now
                      </button>
                      <button
                        type="button"
                        onClick={() => setBalanceDrawerOpen(true)}
                        className="text-xs font-medium text-[var(--lodale-ink-muted)] hover:underline cursor-pointer"
                      >
                        Breakdown
                      </button>
                    </div>
                  </div>
                )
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
                ) : null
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
                <StatusChip
                  status={isReadyForMoveIn ? "pending" : "verified"}
                  label={isReadyForMoveIn ? "Ready for move-in" : "Active"}
                />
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
                      <span className="text-xs font-medium">
                        {toTitleCase(activeTenancy.property_title || activeTenancy.property_name || propertyRecord?.title || "My Home")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[var(--lodale-ink)] truncate">
                      {toTitleCase(activeTenancy.property_title || activeTenancy.property_name || propertyRecord?.title || propertyRecord?.name || "My Home")}
                    </h2>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      {toNormalAddressCase(
                        propertyRecord?.address ||
                        [activeTenancy.property_address, activeTenancy.property_city, activeTenancy.property_location].filter(Boolean).join(", ")
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Unit</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">{activeTenancy.unit_name || "Main Unit"}</span>
                    </div>
                    <div>
                      <span className="text-[var(--lodale-ink-muted)] block">Property type</span>
                      <span className="font-semibold text-[var(--lodale-ink)]">
                        {formatPropertyType(activeTenancy.property_type || propertyRecord?.property_type || "apartment")}
                      </span>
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
                    <span className="text-xs text-[var(--lodale-ink-muted)]">
                      {formatEnumLabel(activeTenancy.rent_period || activeTenancy.payment_plan || "annual")} plan
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                      <MessageSquare className="h-3.5 w-3.5" /> Message
                    </Button>
                  </div>

                  {/* Landlord Card */}
                  {(tenancyDetail?.landlord || activeTenancy.landlord_name) && (() => {
                    const ld = tenancyDetail?.landlord;
                    const mgr = tenancyDetail?.manager;
                    const unlocked = Boolean(tenancyDetail?.contactsUnlocked);
                    const ldId = ld?.id || activeTenancy.landlord_id;
                    const ldName = ld?.name || activeTenancy.landlord_name || propertyRecord?.landlordName || "Landlord";
                    return (
                      <div className="mt-2 rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]/50 p-3 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--lodale-ink)]">{ldName}</span>
                            {ld?.verified !== false && (
                              <Badge variant="verified" className="gap-1">
                                <ShieldCheck className="h-3 w-3" /> Verified
                              </Badge>
                            )}
                            {ld?.reviewCount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[var(--lodale-ink)] font-medium">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                {Number(ld.stars || 0).toFixed(1)} ({ld.reviewCount})
                              </span>
                            ) : (
                              <span className="text-[var(--lodale-ink-muted)]">New · ID Verified</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                              <MessageSquare className="h-3.5 w-3.5" /> Message
                            </Button>
                            {ldId && (
                              <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/tenant/landlord/${ldId}`)}>
                                View profile
                              </Button>
                            )}
                          </div>
                        </div>
                        {unlocked && (ld?.phone || ld?.email) && (
                          <div className="flex flex-wrap items-center gap-4 pt-1 text-[var(--lodale-ink)]">
                            {ld.phone && (
                              <a href={`tel:${ld.phone}`} className="inline-flex items-center gap-1 hover:underline">
                                <Phone className="h-3.5 w-3.5 text-[var(--lodale-primary)]" /> {ld.phone}
                              </a>
                            )}
                            {ld.email && (
                              <a href={`mailto:${ld.email}`} className="inline-flex items-center gap-1 hover:underline">
                                <Mail className="h-3.5 w-3.5 text-[var(--lodale-primary)]" /> {ld.email}
                              </a>
                            )}
                          </div>
                        )}
                        {unlocked && mgr && (
                          <div className="pt-2 border-t border-[var(--lodale-border)] flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[var(--lodale-ink-muted)]">
                              Manager: <strong className="text-[var(--lodale-ink)]">{mgr.name}</strong>
                            </span>
                            <div className="flex flex-wrap items-center gap-3">
                              {mgr.phone && (
                                <a href={`tel:${mgr.phone}`} className="inline-flex items-center gap-1 hover:underline">
                                  <Phone className="h-3 w-3 text-[var(--lodale-primary)]" /> {mgr.phone}
                                </a>
                              )}
                              {mgr.email && (
                                <a href={`mailto:${mgr.email}`} className="inline-flex items-center gap-1 hover:underline">
                                  <Mail className="h-3 w-3 text-[var(--lodale-primary)]" /> {mgr.email}
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Rate your landlord card after tenancy ends */}
                  {["ended", "terminated", "expired", "completed"].includes(tenancyStatusLower) && (
                    <div className="mt-2 rounded-[14px] border border-[var(--lodale-primary)]/30 bg-[var(--lodale-primary-soft)]/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--lodale-ink)]">Your tenancy has ended</p>
                        <p className="text-[var(--lodale-ink-muted)]">
                          {eligibleReview?.my_review
                            ? (eligibleReview.my_review.status === "published" ? "Your review is published." : "Waiting for the other review.")
                            : "Share your experience to complete the review window."}
                        </p>
                      </div>
                      <Button size="sm" onClick={() => setReviewDrawerOpen(true)}>
                        {eligibleReview?.my_review ? "View review" : "Rate your landlord"}
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-4 flex flex-col gap-6">
              <Card>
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
                              {formatNaira(p.amount)}
                            </p>
                            <p className="text-[11px] text-[var(--lodale-ink-muted)]">
                              {formatDate(p.date)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusChip status="paid" label="Confirmed" />
                            <button
                              type="button"
                              aria-label="Download receipt"
                              onClick={() => navigate(p.isReceipt ? `/documents/receipt/${p.id}/print` : "/dashboard/tenant/receipts")}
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

      <WriteReviewDrawer
        isOpen={reviewDrawerOpen}
        onClose={() => setReviewDrawerOpen(false)}
        role="tenant"
        tenancyId={activeTenancy?.tenancy_id}
        leaseId={activeTenancy?.id}
        counterpartName={tenancyDetail?.landlord?.name || activeTenancy?.landlord_name}
        propertyTitle={activeTenancy?.property_title}
        existingReview={eligibleReview?.my_review}
        counterpartSubmitted={Boolean(eligibleReview?.counterpart_submitted)}
        onSubmitted={() => loadData()}
      />
    </div>
  );
}
