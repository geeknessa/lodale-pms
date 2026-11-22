import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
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
  formatNaira,
  PreviewTag,
  SkeletonCard,
  StatCard,
} from "../../components/ui";
import { useActingFor } from "../../context/ActingForContext";
import { usePermissions } from "../../hooks/usePermissions";
import { propertyService } from "../../services/propertyService";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { applicationService } from "../../services/applicationService";
import { maintenanceService } from "../../services/maintenanceService";
import { useProfileSync } from "../../hooks/useProfileSync";

export default function ManagerHome() {
  const { profile } = useProfileSync();
  const { selectedLandlord } = useActingFor();
  const { hasPerm, approvalRequests } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [properties, setProperties] = useState([]);
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [applications, setApplications] = useState([]);
  const [maintenance, setMaintenance] = useState([]);

  const canSeeFinance = hasPerm("view_financials");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [propsRes, leaseRes, invRes, appRes, maintRes] = await Promise.all([
        propertyService.getProperties().catch(() => []),
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        applicationService.getLandlordApplications().catch(() => []),
        maintenanceService.getMyRequests().catch(() => []),
      ]);
      const assignedIds = new Set((selectedLandlord?.propertyIds || []).map(String));
      const rawProps = Array.isArray(propsRes) ? propsRes : propsRes?.properties || [];
      setProperties(assignedIds.size > 0 ? rawProps.filter((p) => assignedIds.has(String(p.id))) : rawProps);
      setLeases(Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || []);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setApplications(Array.isArray(appRes) ? appRes : appRes?.applications || []);
      setMaintenance(Array.isArray(maintRes) ? maintRes : maintRes?.requests || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load manager workspace."));
    } finally {
      setLoading(false);
    }
  }, [selectedLandlord]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const activeTenants = leases.filter((l) => ["active", "signed", "fully_signed", "executed", "ready_for_move_in"].includes(String(l.status).toLowerCase())).length;
    const overdueCount = invoices.filter((i) => String(i.status).toLowerCase() === "overdue").length;
    const pendingApps = applications.filter((a) => ["pending", "submitted", "under_review"].includes(String(a.status).toLowerCase())).length;
    const openMaint = maintenance.filter((m) => !["resolved", "cancelled"].includes(String(m.status).toLowerCase())).length;
    const pendingApprovals = approvalRequests.filter(
      (r) => String(r.managerId) === String(selectedLandlord?.id || "mgr-default") && r.status === "pending"
    ).length;
    const totalCollected = invoices
      .filter((i) => String(i.status).toLowerCase() === "paid")
      .reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0);

    return {
      totalProps: properties.length,
      activeTenants,
      overdueCount,
      pendingApps,
      openMaint,
      pendingApprovals,
      totalCollected,
      openTasks: pendingApps + openMaint + pendingApprovals,
    };
  }, [properties, leases, invoices, applications, maintenance, approvalRequests, selectedLandlord]);

  const chartData = useMemo(() => {
    const now = new Date();
    const buckets = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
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
        const paidYm = String(inv.paid_at || inv.due_date || "").slice(0, 7);
        if (byKey[paidYm]) byKey[paidYm].collected += amt;
      }
    }
    return buckets;
  }, [invoices]);

  const hasChartData = chartData.some((d) => d.collected > 0 || d.expected > 0);

  const attentionItems = [
    { id: "overdue", icon: AlertCircle, label: "Overdue rent", count: metrics.overdueCount, to: "/dashboard/manager/tenants" },
    { id: "apps", icon: ClipboardList, label: "New applications", count: metrics.pendingApps, to: "/dashboard/manager/applications" },
    { id: "maint", icon: Wrench, label: "Open maintenance", count: metrics.openMaint, to: "/dashboard/manager/maintenance" },
    { id: "leases", icon: FileWarning, label: "Leases ending", count: 0, to: "/dashboard/manager/documents" },
    { id: "approvals", icon: Clock, label: "Approvals waiting on landlord", count: metrics.pendingApprovals, to: "/dashboard/manager/properties" },
  ].filter((i) => i.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--lodale-ink)]">
            Welcome, {profile?.first_name || "Manager"}
          </h1>
          <p className="text-sm text-[var(--lodale-ink-muted)]">
            Operations overview for {selectedLandlord?.landlordName || "your assigned landlord"}.
          </p>
        </div>
        <Badge variant="verified">ID Verified</Badge>
      </div>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : (
        <div data-tour="kpi-cards" className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard icon={Building2} label="Assigned Properties" value={metrics.totalProps} state="info" />
          <StatCard icon={Users} label="Active Tenants" value={metrics.activeTenants} state="success" />
          {canSeeFinance ? (
            <>
              <StatCard icon={Wallet} label="Collected Rent" value={formatNaira(metrics.totalCollected)} state="success" />
              <StatCard icon={AlertCircle} label="Overdue Invoices" value={metrics.overdueCount} state={metrics.overdueCount > 0 ? "danger" : "neutral"} />
            </>
          ) : (
            <>
              <StatCard icon={ClipboardList} label="Open Tasks" value={metrics.openTasks} state="warning" />
              <StatCard icon={Wrench} label="Maintenance Due" value={metrics.openMaint} state={metrics.openMaint > 0 ? "warning" : "neutral"} />
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {canSeeFinance && (
          <Card data-tour="income-overview" className="lg:col-span-8">
            <CardHeader>
              <div>
                <CardTitle>Rental Income Overview</CardTitle>
                <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">
                  Collected vs Expected rent (last 6 months)
                </p>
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
                <EmptyState icon={Wallet} title="No rent recorded yet" text="Collected invoices for this landlord will chart here." />
              )}
            </CardContent>
          </Card>
        )}

        <Card data-tour="needs-attention" className={canSeeFinance ? "lg:col-span-4" : "lg:col-span-12"}>
          <CardHeader>
            <CardTitle>Needs Attention</CardTitle>
            <PreviewTag />
          </CardHeader>
          <CardContent>
            {attentionItems.length === 0 ? (
              <div className="flex items-center gap-2 py-2 text-sm text-[var(--lodale-ink-muted)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--lodale-success)]" />
                <span>All clear — no pending tasks right now.</span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--lodale-border)]">
                {attentionItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.id} to={item.to} className="flex items-center justify-between py-3 hover:opacity-80">
                      <span className="flex items-center gap-2.5 text-sm font-medium">
                        <Icon className="h-4 w-4 text-[var(--lodale-primary)]" />
                        {item.label}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge variant="neutral" className="tabular-nums">{item.count}</Badge>
                        <ArrowRight className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Assigned Properties</CardTitle>
            <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">
              Properties delegated to you under {selectedLandlord?.landlordName || "this landlord"}
            </p>
          </div>
          <Link to="/dashboard/manager/properties">
            <Button size="sm" variant="secondary">View all</Button>
          </Link>
        </CardHeader>
        <CardContent>
          {properties.length === 0 ? (
            <EmptyState icon={Building2} title="No assigned properties" text="Properties assigned to you will appear here." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {properties.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  to={`/dashboard/manager/properties/${p.id}`}
                  className="group rounded-[16px] border border-[var(--lodale-border)] overflow-hidden bg-[var(--lodale-surface)] hover:border-[var(--lodale-primary)] transition-colors"
                >
                  <div className="h-32 w-full bg-[var(--lodale-surface-muted)] overflow-hidden flex items-center justify-center">
                    {p.cover_image || p.images?.[0] ? (
                      <img src={p.cover_image || p.images[0]} alt={p.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <Building2 className="h-6 w-6 text-[var(--lodale-ink-muted)]" />
                    )}
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">{p.title}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{p.city || "Nigeria"}</p>
                    <p className="text-xs font-bold text-[var(--lodale-primary)] tabular-nums">{formatNaira(p.rent_amount || 0)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

