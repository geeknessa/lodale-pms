import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Flag,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import {
  AreaChart,
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DonutChart,
  EmptyState,
  errorMessage,
  formatNaira,
  PageHeader,
  PreviewTag,
  SkeletonCard,
  StatCard,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import { propertyService } from "../../services/propertyService";
import { supportService } from "../../services/supportService";
import { listVerificationRequests } from "../../services/mock/verificationStore";
import {
  getPlatformHealth,
  listFlaggedReviews,
  listPlatformTransactions,
} from "../../services/mock/adminStore";

export default function AdminOverview() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [users, setUsers] = useState([]);
  const [properties, setProperties] = useState([]);
  const [pendingProps, setPendingProps] = useState([]);
  const [requests, setRequests] = useState([]);
  const [supportThreads, setSupportThreads] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [transactions, setTransactions] = useState([]);

  const health = useMemo(() => getPlatformHealth(), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [uRes, pRes, pendRes, reqRes, supRes, verRes] = await Promise.all([
        adminService.getUsers().catch(() => []),
        propertyService.getProperties().catch(() => []),
        adminService.getPendingProperties().catch(() => []),
        adminService.getPendingRequests().catch(() => []),
        supportService.getAdminThreads().catch(() => []),
        listVerificationRequests().catch(() => []),
      ]);
      setUsers(Array.isArray(uRes) ? uRes : uRes?.users || []);
      setProperties(Array.isArray(pRes) ? pRes : pRes?.properties || []);
      setPendingProps(Array.isArray(pendRes) ? pendRes : pendRes?.properties || []);
      setRequests(Array.isArray(reqRes) ? reqRes : []);
      setSupportThreads(Array.isArray(supRes) ? supRes : supRes?.threads || []);
      setVerifications(Array.isArray(verRes) ? verRes : []);
      setReviews(listFlaggedReviews());
      setTransactions(listPlatformTransactions());
    } catch (e) {
      setErr(errorMessage(e, "Unable to load admin overview."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const landlords = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "landlord").length;
    const tenants = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "tenant").length;
    const managers = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "manager").length;
    const weekAgo = Date.now() - 7 * 86400000;
    const newSignupsWeek = users.filter((u) => u.created_at && new Date(u.created_at).getTime() >= weekAgo).length;

    const pendingVerifications = verifications.filter((v) => v.status === "pending").length;
    const approvedVerifications = verifications.filter((v) => v.status === "approved").length;
    const rejectedVerifications = verifications.filter((v) => v.status === "rejected").length;

    const liveListings = properties.filter((p) => ["approved", "active", "live"].includes(String(p.status).toLowerCase())).length;
    const flaggedRequests = requests.length + pendingProps.length;
    const flaggedReviews = reviews.filter((r) => r.status === "pending").length;
    const openSupport = supportThreads.filter((t) => String(t.status || "open").toLowerCase() !== "resolved").length;

    const paymentVolume = transactions.filter((t) => t.status === "success").reduce((s, t) => s + Number(t.amount || 0), 0);
    const failedPayments = transactions.filter((t) => t.status === "failed").length;

    return {
      landlords,
      tenants,
      managers,
      newSignupsWeek,
      pendingVerifications,
      approvedVerifications,
      rejectedVerifications,
      liveListings,
      flaggedRequests,
      flaggedReviews,
      openSupport,
      paymentVolume,
      failedPayments,
    };
  }, [users, verifications, properties, requests, pendingProps, reviews, supportThreads, transactions]);

  const signupSeries = useMemo(() => {
    const map = new Map();
    for (const u of users) {
      const ym = String(u.created_at || new Date().toISOString()).slice(0, 7);
      map.set(ym, (map.get(ym) || 0) + 1);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([name, value]) => ({ name, value }));
  }, [users]);

  const citySeries = useMemo(() => {
    const map = new Map();
    for (const p of properties) {
      const city = p.city || p.state || "Other";
      map.set(city, (map.get(city) || 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }));
  }, [properties]);

  const verificationDonut = useMemo(() => {
    const total = metrics.approvedVerifications + metrics.rejectedVerifications + metrics.pendingVerifications;
    if (total === 0) return [];
    return [
      { name: "Approved", value: metrics.approvedVerifications },
      { name: "Rejected", value: metrics.rejectedVerifications },
      { name: "Pending", value: metrics.pendingVerifications },
    ].filter((x) => x.value > 0);
  }, [metrics]);

  const todoQueue = [
    { label: "Pending verifications", count: metrics.pendingVerifications, to: "/admin/verifications", icon: ShieldCheck },
    { label: "Flagged property requests", count: metrics.flaggedRequests, to: "/admin/requests", icon: ClipboardCheck },
    { label: "Flagged reviews", count: metrics.flaggedReviews, to: "/admin/reviews", icon: Flag },
    { label: "Open support threads", count: metrics.openSupport, to: "/admin/support", icon: MessageSquare },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Admin Overview" description="Platform health, moderation queues, verification metrics, and volume." />

      {/* Health Strip */}
      <Card padding="p-4" className="bg-[var(--lodale-surface-muted)]">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 font-semibold text-[var(--lodale-ink)]">
              <Activity className="h-4 w-4 text-[var(--lodale-success)]" />
              NIN Lookup: <Badge variant="verified">{health.ninService.status}</Badge>
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-[var(--lodale-ink)]">
              Payment Partner ({health.paymentPartner.name}): <Badge variant="verified">{health.paymentPartner.status}</Badge>
            </span>
          </div>
          <PreviewTag />
        </div>
      </Card>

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
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <StatCard
              icon={Users}
              label="Users by Role"
              value={users.length}
              action={<span className="text-xs text-[var(--lodale-ink-muted)]">{metrics.landlords}L · {metrics.tenants}T · {metrics.managers}M</span>}
            />
            <StatCard icon={UserCheck} label="New Sign-ups (7d)" value={metrics.newSignupsWeek} state="info" />
            <StatCard icon={ShieldCheck} label="Pending Verifications" value={metrics.pendingVerifications} state={metrics.pendingVerifications > 0 ? "warning" : "success"} />
            <StatCard icon={Building2} label="Live Listings" value={metrics.liveListings} state="success" />
            <StatCard icon={ClipboardCheck} label="Flagged Requests" value={metrics.flaggedRequests} state={metrics.flaggedRequests > 0 ? "warning" : "neutral"} />
            <StatCard icon={Flag} label="Flagged Reviews" value={metrics.flaggedReviews} state={metrics.flaggedReviews > 0 ? "warning" : "neutral"} />
            <StatCard icon={MessageSquare} label="Open Support" value={metrics.openSupport} state="info" />
            <StatCard
              icon={Wallet}
              label="Platform Income"
              value={formatNaira(0)}
              action={<span className="text-xs text-[var(--lodale-ink-muted)]">Revenue stream off</span>}
            />
          </div>

          {/* Money Cards + To-Do Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              <StatCard
                icon={Wallet}
                label="Payment Volume (Mock)"
                value={formatNaira(metrics.paymentVolume)}
                state="success"
                action={<PreviewTag />}
              />
              <StatCard
                icon={AlertTriangle}
                label="Failed Payments (Mock)"
                value={metrics.failedPayments}
                state={metrics.failedPayments > 0 ? "danger" : "neutral"}
                action={<PreviewTag />}
              />
            </div>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>To-Do Queue</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--lodale-border)]">
                {todoQueue.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="flex items-center justify-between py-3 hover:opacity-80 transition-opacity"
                    >
                      <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--lodale-ink)]">
                        <Icon className="h-4 w-4 text-[var(--lodale-primary)]" />
                        {item.label}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge variant={item.count > 0 ? "warning" : "neutral"} className="tabular-nums">{item.count}</Badge>
                        <ArrowRight className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                      </span>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-5">
              <CardHeader><CardTitle>Sign-ups Over Time</CardTitle></CardHeader>
              <CardContent>
                {signupSeries.length > 0 ? (
                  <AreaChart data={signupSeries} />
                ) : (
                  <EmptyState icon={Users} title="No sign-ups yet" text="Monthly sign-up trends will appear here." />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader><CardTitle>Listings by City</CardTitle></CardHeader>
              <CardContent>
                {citySeries.length > 0 ? (
                  <BarChart data={citySeries} />
                ) : (
                  <EmptyState icon={Building2} title="No listings yet" text="Listings distribution by city will appear here." />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader><CardTitle>Verifications</CardTitle></CardHeader>
              <CardContent>
                {verificationDonut.length > 0 ? (
                  <DonutChart data={verificationDonut} />
                ) : (
                  <EmptyState icon={ShieldCheck} title="No cases" text="Approvals vs rejections appear here." />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
