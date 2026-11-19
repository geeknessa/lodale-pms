import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Building2, Clock, Lock, PauseCircle, Shield, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  PageHeader,
  PreviewTag,
  SkeletonCard,
  StatCard,
  StatusChip,
  Switch,
  Tabs,
  Timeline,
} from "../../components/ui";
import { propertyService } from "../../services/propertyService";
import {
  DEFAULT_MANAGER_PERMISSIONS,
  getManagerById,
  removeManager,
  updateManager,
} from "../../services/mock/managersMock";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

export default function ManagerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [manager, setManager] = useState(null);
  const [properties, setProperties] = useState([]);
  const [tab, setTab] = useState("properties");
  const [confirmAction, setConfirmAction] = useState(null); // "suspend" | "remove"

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mgr, propsRes] = await Promise.all([
        getManagerById(id),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
      ]);
      setManager(mgr);
      setProperties(Array.isArray(propsRes) ? propsRes : propsRes?.properties || []);
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to load manager details."), "error");
    } finally {
      setLoading(false);
    }
  }, [id, landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const assignedProps = useMemo(() => {
    const ids = new Set((manager?.propertyIds || []).map(String));
    return properties.filter((p) => ids.has(String(p.id)));
  }, [manager, properties]);

  const handleTogglePerm = async (key, value) => {
    if (!manager) return;
    const updated = await updateManager(manager.id, {
      permissions: { ...manager.permissions, [key]: value },
      logAction: "Updated permissions",
      logDetail: `${key} set to ${value ? "ON" : "OFF"}`,
    });
    setManager(updated);
    triggerToast("Permission updated.", "success");
  };

  const handleConfirm = async () => {
    if (!manager) return;
    if (confirmAction === "suspend") {
      const nextStatus = manager.status === "Suspended" ? "Active" : "Suspended";
      const updated = await updateManager(manager.id, {
        status: nextStatus,
        logAction: nextStatus === "Suspended" ? "Manager suspended" : "Manager reactivated",
      });
      setManager(updated);
      triggerToast(`Manager ${nextStatus.toLowerCase()}.`, "info");
      setConfirmAction(null);
    } else if (confirmAction === "remove") {
      await removeManager(manager.id);
      triggerToast("Manager removed.", "info");
      navigate("/dashboard/landlord/managers");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard /><SkeletonCard />
      </div>
    );
  }

  if (!manager) {
    return (
      <EmptyState
        icon={Shield}
        title="Manager not found"
        text="This manager record may have been removed."
        action={<Button onClick={() => navigate("/dashboard/landlord/managers")}>Back to Managers</Button>}
      />
    );
  }

  const isSuspended = String(manager.status).toLowerCase() === "suspended";

  return (
    <div className="space-y-6">
      <PageHeader
        title={manager.name}
        description={[manager.email, manager.phone].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PreviewTag />
            <Button variant="ghost" onClick={() => navigate("/dashboard/landlord/managers")}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <Button variant="secondary" onClick={() => setConfirmAction("suspend")}>
              <PauseCircle className="h-4 w-4" /> {isSuspended ? "Reactivate" : "Suspend"}
            </Button>
            <Button variant="danger" onClick={() => setConfirmAction("remove")}>
              <Trash2 className="h-4 w-4" /> Remove
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-2">
        <StatusChip
          status={isSuspended ? "overdue" : manager.status === "Active" ? "verified" : "pending"}
          label={manager.status}
        />
        {manager.exclusive && <Badge variant="info">Exclusive Manager</Badge>}
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "properties", label: "Assigned Properties", count: assignedProps.length },
          { id: "permissions", label: "Permissions" },
          { id: "activity", label: "Activity Log", count: (manager.activityLog || []).length },
          { id: "performance", label: "Performance" },
        ]}
      />

      {tab === "properties" && (
        assignedProps.length === 0 ? (
          <EmptyState icon={Building2} title="No assigned properties" text="This manager currently has no properties assigned." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignedProps.map((p) => (
              <Card key={p.id}>
                <CardContent className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">{p.title}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">{[p.city, p.state].filter(Boolean).join(", ")}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/landlord/properties/${p.id}`)}>
                    Open
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === "permissions" && (
        <Card>
          <CardContent className="space-y-3">
            <div className="rounded-[12px] border border-[var(--lodale-border)] p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1">
                <Input
                  id="mgr-cost-limit"
                  label="Maintenance Cost Limit (NGN)"
                  type="number"
                  value={manager.costLimitNgn ?? 100000}
                  onChange={async (e) => {
                    const updated = await updateManager(manager.id, {
                      costLimitNgn: Number(e.target.value || 0),
                      logAction: "Updated maintenance cost limit",
                      logDetail: `₦${Number(e.target.value || 0).toLocaleString()}`,
                    });
                    setManager(updated);
                  }}
                />
              </div>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Costs above this limit require landlord approval before assigning a vendor.
              </p>
            </div>
            {DEFAULT_MANAGER_PERMISSIONS.map((perm) => (
              <div key={perm.key} className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-[var(--lodale-ink)]">{perm.label}</span>
                  {perm.locked && <Lock className="h-3.5 w-3.5 text-[var(--lodale-ink-muted)]" />}
                </div>
                <Switch
                  checked={Boolean(manager.permissions?.[perm.key])}
                  disabled={perm.locked}
                  onChange={(val) => handleTogglePerm(perm.key, val)}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "activity" && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-xs text-[var(--lodale-ink-muted)]">
              Shows actions taken on your properties only. Message content between managers and tenants stays private.
            </p>
            <Timeline
              items={(manager.activityLog || []).map((a) => ({
                id: a.id,
                title: a.action,
                description: a.detail,
                time: a.at ? formatDate(a.at) : "—",
                status: "done",
              }))}
            />
          </CardContent>
        </Card>
      )}

      {tab === "performance" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <StatCard icon={Clock} label="Avg Response Time" value={`${manager.performance?.responseTimeHours ?? 2.4}h`} state="info" />
          <StatCard icon={Clock} label="Avg Resolution Time" value={`${manager.performance?.resolutionTimeHours ?? 18}h`} state="neutral" />
          <StatCard icon={Building2} label="Collection Rate (Your Properties)" value={`${manager.performance?.collectionRate ?? 94}%`} state="success" />
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
        title={confirmAction === "remove" ? "Remove Manager" : isSuspended ? "Reactivate Manager" : "Suspend Manager"}
        message={
          confirmAction === "remove"
            ? `Remove ${manager.name} from your properties? Any open maintenance requests assigned to them will be reassigned to you (or another active manager).`
            : isSuspended
              ? `Reactivate ${manager.name}?`
              : `Suspend ${manager.name}? They will immediately lose access to your properties.`
        }
        confirmLabel={confirmAction === "remove" ? "Remove" : isSuspended ? "Reactivate" : "Suspend"}
      />
    </div>
  );
}

