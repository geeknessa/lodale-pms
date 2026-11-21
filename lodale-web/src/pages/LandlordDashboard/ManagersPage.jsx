import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Info, Lock, Plus, ShieldCheck, UserCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  SkeletonCard,
  StatusChip,
  Stepper,
  Switch,
  Table,
} from "../../components/ui";
import { propertyService } from "../../services/propertyService";
import {
  buildDefaultPermissionMap,
  DEFAULT_MANAGER_PERMISSIONS,
  inviteManager,
  listApprovalRequests,
  listManagers,
  respondToApprovalRequest,
} from "../../services/mock/managersMock";
import { safeGetItem } from "../../utils/safeStorage";
import { IS_LIVE_MODE } from "../../lib/mode";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

function managerChip(status = "") {
  const s = String(status).toLowerCase();
  if (s === "active") return { status: "verified", label: "Active" };
  if (s === "suspended") return { status: "overdue", label: "Suspended" };
  return { status: "pending", label: "Invited" };
}

export default function ManagersPage() {
  const navigate = useNavigate();
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [managers, setManagers] = useState([]);
  const [approvals, setApprovals] = useState(() => (IS_LIVE_MODE ? [] : listApprovalRequests()));
  const [properties, setProperties] = useState([]);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedPropIds, setSelectedPropIds] = useState([]);
  const [permissions, setPermissions] = useState(buildDefaultPermissionMap);
  const [exclusive, setExclusive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      if (IS_LIVE_MODE) {
        const [mgrRows, appRows, propRes] = await Promise.all([
          apiClient("/managers").catch(() => []),
          apiClient("/managers/approvals").catch(() => []),
          landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        ]);
        const normalizedMgrs = (Array.isArray(mgrRows) ? mgrRows : []).map((m) => ({
          ...m,
          name: m.invitee_name || m.invited_email || "Manager",
          email: m.invited_email || "",
          propertyIds: m.property_ids || [],
          status: m.status || "INVITED",
          lastActive: m.accepted_at || m.created_at,
        }));
        const normalizedApps = (Array.isArray(appRows) ? appRows : []).map((a) => ({
          ...a,
          managerName: a.manager_name || "Manager",
          target: a.title || a.action_type,
        }));
        setManagers(normalizedMgrs);
        setApprovals(normalizedApps);
        setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
        return;
      }
      const [mgrRes, propRes] = await Promise.all([
        listManagers(),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
      ]);
      setManagers(Array.isArray(mgrRes) ? mgrRes : []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load managers."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetWizard = () => {
    setStep(0);
    setName("");
    setEmail("");
    setPhone("");
    setSelectedPropIds([]);
    setPermissions(buildDefaultPermissionMap());
    setExclusive(false);
  };

  const toggleProp = (id) => {
    setSelectedPropIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSendInvite = async () => {
    if (!name.trim() || (!email.trim() && !phone.trim())) {
      triggerToast("Enter a name and either email or phone.", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (IS_LIVE_MODE) {
        await apiClient("/managers/invite", {
          method: "POST",
          body: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim() || undefined,
            propertyIds: selectedPropIds,
            permissions,
            exclusive,
          },
        });
      } else {
        await inviteManager({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          propertyIds: selectedPropIds,
          permissions,
          exclusive,
        });
      }
      triggerToast(`Invitation sent to ${name.trim()}.`, "success");
      setWizardOpen(false);
      resetWizard();
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to invite manager."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Managers"
        description="Delegate day-to-day property operations with granular, per-property permissions."
        actions={
          <div className="flex items-center gap-2">
            <PreviewTag />
            <Button onClick={() => setWizardOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Manager
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-[var(--lodale-surface-muted)]" padding="p-4">
          <div className="flex items-start gap-2.5 text-xs text-[var(--lodale-ink)]">
            <Info className="h-4 w-4 shrink-0 text-[var(--lodale-info)] mt-0.5" />
            <span>Managers can work for more than one landlord. You only ever see your own data.</span>
          </div>
        </Card>
        <Card className="bg-[var(--lodale-surface-muted)]" padding="p-4">
          <div className="flex items-start gap-2.5 text-xs text-[var(--lodale-ink)]">
            <Lock className="h-4 w-4 shrink-0 text-[var(--lodale-primary)] mt-0.5" />
            <span>Conversations between a manager and a tenant are private.</span>
          </div>
        </Card>
      </div>

      {approvals.filter((a) => a.status === "pending").length > 0 && (
        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">Approval requests</h3>
              <PreviewTag />
            </div>
            <div className="divide-y divide-[var(--lodale-border)]">
              {approvals
                .filter((a) => a.status === "pending")
                .map((req) => (
                  <div key={req.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs">
                      <p className="font-semibold text-[var(--lodale-ink)]">
                        {req.managerName}: {req.target || req.permKey}
                      </p>
                      {req.note && <p className="text-[var(--lodale-ink-muted)]">{req.note}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          if (IS_LIVE_MODE) {
                            await apiClient(`/managers/approvals/${req.id}`, { method: "PATCH", body: { decision: "approved_once" } });
                            loadData();
                          } else {
                            setApprovals(respondToApprovalRequest(req.id, "approved_once"));
                          }
                          triggerToast("Approved once.", "success");
                        }}
                      >
                        Approve once
                      </Button>
                      <Button
                        size="sm"
                        onClick={async () => {
                          if (IS_LIVE_MODE) {
                            await apiClient(`/managers/approvals/${req.id}`, { method: "PATCH", body: { decision: "granted" } });
                            loadData();
                          } else {
                            setApprovals(respondToApprovalRequest(req.id, "granted"));
                            loadData();
                          }
                          triggerToast("Permission granted permanently.", "success");
                        }}
                      >
                        Grant permanently
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (IS_LIVE_MODE) {
                            await apiClient(`/managers/approvals/${req.id}`, { method: "PATCH", body: { decision: "declined" } });
                            loadData();
                          } else {
                            setApprovals(respondToApprovalRequest(req.id, "declined"));
                          }
                          triggerToast("Request declined.", "info");
                        }}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonCard /><SkeletonCard />
        </div>
      ) : managers.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No managers yet"
          text="Invite a trusted property manager and choose exactly what they can access."
          action={<Button onClick={() => setWizardOpen(true)}>Add Manager</Button>}
        />
      ) : (
        <Table
          data={managers}
          onRowClick={(m) => navigate(`/dashboard/landlord/managers/${m.id}`)}
          columns={[
            {
              key: "name",
              label: "Manager",
              sortable: true,
              render: (m) => (
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] font-bold text-xs flex items-center justify-center shrink-0">
                    {m.photo ? <img src={m.photo} alt={m.name} className="h-9 w-9 rounded-full object-cover" /> : m.name?.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">{m.name}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{[m.email, m.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
              ),
            },
            {
              key: "propertyIds",
              label: "Properties",
              numeric: true,
              render: (m) => (
                <Badge variant="neutral">{(m.propertyIds || []).length}</Badge>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (m) => {
                const c = managerChip(m.status);
                return <StatusChip status={c.status} label={c.label} />;
              },
            },
            {
              key: "lastActive",
              label: "Last Active",
              render: (m) => (m.lastActive ? formatDate(m.lastActive) : "—"),
            },
          ]}
          rowActions={(m) => (
            <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/landlord/managers/${m.id}`)}>
              Manage
            </Button>
          )}
        />
      )}

      <Modal
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Add Property Manager"
        description="Invite a manager and configure property scope and permissions."
        size="lg"
        footer={
          <div className="flex justify-between w-full">
            <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              Back
            </Button>
            {step < 3 ? (
              <Button
                onClick={() => {
                  if (step === 0 && (!name.trim() || (!email.trim() && !phone.trim()))) {
                    triggerToast("Enter name and email or phone first.", "error");
                    return;
                  }
                  setStep((s) => s + 1);
                }}
              >
                Continue
              </Button>
            ) : (
              <Button loading={submitting} onClick={handleSendInvite}>
                Send Invitation
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-6">
          <Stepper
            steps={["Contact", "Properties", "Permissions", "Review"]}
            current={step}
          />

          {step === 0 && (
            <div className="space-y-4">
              <Input id="mgr-name" label="Full Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chinedu Okafor" />
              <Input id="mgr-email" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="chinedu@example.com" />
              <Input id="mgr-phone" label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 800 000 0000" />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--lodale-ink-muted)]">Choose which properties this manager can access.</p>
              {properties.length === 0 ? (
                <p className="text-sm text-[var(--lodale-ink-muted)]">No properties available yet. You can assign properties later.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {properties.map((p) => (
                    <div key={p.id} className="rounded-[12px] border border-[var(--lodale-border)] p-3">
                      <Checkbox
                        checked={selectedPropIds.includes(String(p.id))}
                        onChange={() => toggleProp(String(p.id))}
                        label={p.title || "Property"}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {DEFAULT_MANAGER_PERMISSIONS.map((perm) => (
                  <div key={perm.key} className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-[var(--lodale-ink)]">{perm.label}</span>
                      {perm.locked && <Lock className="h-3.5 w-3.5 text-[var(--lodale-ink-muted)]" />}
                    </div>
                    <Switch
                      checked={Boolean(permissions[perm.key])}
                      disabled={perm.locked}
                      onChange={(val) => setPermissions((prev) => ({ ...prev, [perm.key]: val }))}
                    />
                  </div>
                ))}
              </div>
              <Card className="bg-[var(--lodale-surface-muted)]" padding="p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--lodale-ink)]">Exclusive manager</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      Manager cannot accept other landlords&apos; invitations while linked.
                    </p>
                  </div>
                  <Switch checked={exclusive} onChange={setExclusive} />
                </div>
              </Card>
            </div>
          )}

          {step === 3 && (
            <Card className="bg-[var(--lodale-surface-muted)]">
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center gap-2 font-semibold text-[var(--lodale-ink)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--lodale-primary)]" />
                  Review Invitation
                </div>
                <p><strong>Name:</strong> {name}</p>
                <p><strong>Contact:</strong> {[email, phone].filter(Boolean).join(" · ")}</p>
                <p><strong>Assigned properties:</strong> {selectedPropIds.length}</p>
                <p><strong>Exclusive manager:</strong> {exclusive ? "Yes" : "No"}</p>
                <p>
                  <strong>Enabled permissions:</strong>{" "}
                  {Object.values(permissions).filter(Boolean).length} of {DEFAULT_MANAGER_PERMISSIONS.length}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </Modal>
    </div>
  );
}

