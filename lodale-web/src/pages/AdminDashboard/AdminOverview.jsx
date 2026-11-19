import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Flag,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  AreaChart,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  errorMessage,
  PageHeader,
  SkeletonCard,
  StatCard,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import { propertyService } from "../../services/propertyService";
import { supportService } from "../../services/supportService";
import { listVerificationRequests } from "../../services/mock/verificationStore";
import { getPlatformHealth, listFlaggedReviews } from "../../services/mock/adminStore";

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

  const health = useMemo(() => getPlatformHealth(), []);
  const serviceDown =
    health.ninService?.status !== "operational" ||
    health.paymentPartner?.status !== "operational";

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

    const pendingVerifications = verifications.filter((v) => v.status === "pending").length;
    const liveListings = properties.filter((p) => ["approved", "active", "live"].includes(String(p.status).toLowerCase())).length;
    const flaggedListings = requests.length + pendingProps.length;
    const flaggedReviews = reviews.filter((r) => r.status === "pending").length;
    const openSupport = supportThreads.filter((t) => String(t.status || "open").toLowerCase() !== "resolved").length;

    return {
      landlords,
      tenants,
      managers,
      pendingVerifications,
      liveListings,
      flaggedListings,
      flaggedReviews,
      openSupport,
    };
  }, [users, verifications, properties, requests, pendingProps, reviews, supportThreads]);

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

  const needsAttention = [
    { label: "Pending verifications", count: metrics.pendingVerifications, to: "/admin/users?tab=verifications", icon: ShieldCheck },
    { label: "Flagged listings & requests", count: metrics.flaggedListings, to: "/admin/listings?tab=flagged", icon: ClipboardCheck },
    { label: "Flagged reviews", count: metrics.flaggedReviews, to: "/admin/reviews", icon: Flag },
    { label: "Open support threads", count: metrics.openSupport, to: "/admin/support", icon: MessageSquare },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Key platform metrics, items needing attention, and sign-up activity." />

      {serviceDown && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--lodale-danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Service alert: {health.ninService?.status !== "operational" ? "NIN lookup" : "Payment partner"} is currently degraded.
            </span>
          </div>
        </Card>
      )}

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={Users}
              label="Total users"
              value={users.length}
              action={<span className="text-xs text-[var(--lodale-ink-muted)] truncate">{metrics.landlords}L · {metrics.tenants}T · {metrics.managers}M</span>}
            />
            <StatCard icon={Building2} label="Live listings" value={metrics.liveListings} state="success" />
            <StatCard
              icon={ShieldCheck}
              label="Pending verifications"
              value={metrics.pendingVerifications}
              state={metrics.pendingVerifications > 0 ? "warning" : "success"}
            />
            <StatCard icon={MessageSquare} label="Open support" value={metrics.openSupport} state="info" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-5 min-w-0">
              <CardHeader>
                <CardTitle>Needs attention</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--lodale-border)]">
                {needsAttention.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="flex items-center justify-between py-3 hover:opacity-80 transition-opacity"
                    >
                      <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--lodale-ink)] min-w-0">
                        <Icon className="h-4 w-4 text-[var(--lodale-primary)] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <Badge variant={item.count > 0 ? "warning" : "neutral"} className="tabular-nums">{item.count}</Badge>
                        <ArrowRight className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                      </span>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7 min-w-0">
              <CardHeader><CardTitle>Sign-ups over time</CardTitle></CardHeader>
              <CardContent>
                {signupSeries.length > 0 ? (
                  <AreaChart data={signupSeries} />
                ) : (
                  <EmptyState icon={Users} title="No sign-ups yet" text="Monthly sign-up trends will appear here." />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
