import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  const navigate = useNavigate();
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
    const activeTenants = leases.filter((l) => ["active", "signed"].includes(String(l.status).toLowerCase())).length;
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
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
        <Card className={canSeeFinance ? "lg:col-span-5" : "lg:col-span-12"}>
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

        {canSeeFinance && (
          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Rental Income Overview</CardTitle></CardHeader>
            <CardContent>
              {metrics.totalCollected > 0 ? (
                <BarChart data={[{ name: "Collected", value: metrics.totalCollected }]} />
              ) : (
                <EmptyState icon={Wallet} title="No rent recorded yet" text="Collected invoices for this landlord will chart here." />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
