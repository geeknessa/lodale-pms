import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Eye,
  KeyRound,
  MailCheck,
  PauseCircle,
  PlayCircle,
  Trash2,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  StatusChip,
  Table,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import { listVerificationRequests, updateVerificationRequestStatus } from "../../services/mock/verificationStore";
import { recordAuditLog } from "../../services/mock/adminStore";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function maskNinLast4(nin) {
  const s = String(nin || "").replace(/\D/g, "");
  if (!s) return "Not provided";
  return `•••••••${s.slice(-4)}`;
}

export default function AdminUsers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const needsIdOnly = searchParams.get("filter") === "needs_id";
  const myId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [users, setUsers] = useState([]);
  const [pendingVerDocs, setPendingVerDocs] = useState([]);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verFilter, setVerFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);

  const [profileUser, setProfileUser] = useState(null);
  const [reviewDocTarget, setReviewDocTarget] = useState(null);
  const [reviewReason, setReviewReason] = useState("");
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendDuration, setSuspendDuration] = useState("7 days");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteReason, setDeleteReason] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [res, verRes] = await Promise.all([
        adminService.getUsers(),
        listVerificationRequests().catch(() => []),
      ]);
      setUsers(Array.isArray(res) ? res : res?.users || []);
      setPendingVerDocs(
        (Array.isArray(verRes) ? verRes : []).filter(
          (v) => v.status === "pending" && (!v.type || v.type === "alternative_id")
        )
      );
    } catch (e) {
      setErr(errorMessage(e, "Unable to load users."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const adminCount = useMemo(
    () => users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "admin").length,
    [users]
  );

  const isSelfOrLastAdmin = useCallback(
    (u) => {
      if (!u) return false;
      if (myId && String(u.id) === String(myId)) return true;
      return String(u.primary_role || u.role).toLowerCase() === "admin" && adminCount <= 1;
    },
    [myId, adminCount]
  );

  const enrichedUsers = useMemo(
    () =>
      users.map((u) => {
        const name = `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.name || "User";
        const role = String(u.primary_role || u.role || "tenant").toLowerCase();
        const status = String(u.status || "active").toLowerCase();
        const ver = String(u.id_verification_status || "verified").toLowerCase();
        const pendingIdDoc = pendingVerDocs.find(
          (v) => String(v.userId) === String(u.id) || (v.email && v.email === u.email)
        );
        return { ...u, displayName: name, roleNorm: role, statusNorm: status, verNorm: ver, pendingIdDoc };
      }),
    [users, pendingVerDocs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedUsers.filter((u) => {
      if (needsIdOnly && !u.pendingIdDoc) return false;
      if (q && !`${u.displayName} ${u.email}`.toLowerCase().includes(q)) return false;
      if (roleFilter !== "all" && u.roleNorm !== roleFilter) return false;
      if (statusFilter !== "all" && u.statusNorm !== statusFilter) return false;
      if (verFilter !== "all" && u.verNorm !== verFilter) return false;
      return true;
    });
  }, [enrichedUsers, needsIdOnly, search, roleFilter, statusFilter, verFilter]);

  const handleSuspend = async () => {
    if (!suspendTarget) return;
    if (isSelfOrLastAdmin(suspendTarget)) {
      triggerToast("Cannot suspend yourself or the last admin.", "error");
      return;
    }
    if (!suspendReason.trim()) {
      triggerToast("Provide a reason for suspension.", "error");
      return;
    }
    try {
      await adminService.updateUserStatus(suspendTarget.id, "suspended");
      recordAuditLog({
        action: "Suspend user",
        target: `${suspendTarget.displayName} (${suspendTarget.email})`,
        reason: `${suspendReason.trim()} · Duration: ${suspendDuration}`,
        before: { status: suspendTarget.statusNorm },
        after: { status: "suspended", duration: suspendDuration },
      });
      triggerToast(`${suspendTarget.displayName} suspended (${suspendDuration}). User notified.`, "info");
      setSuspendTarget(null);
      setSuspendReason("");
      loadUsers();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to suspend user."), "error");
    }
  };

  const handleReactivate = async (u) => {
    try {
      await adminService.updateUserStatus(u.id, "active");
      recordAuditLog({
        action: "Reactivate user",
        target: `${u.displayName} (${u.email})`,
        before: { status: u.statusNorm },
        after: { status: "active" },
      });
      triggerToast(`${u.displayName} reactivated.`, "success");
      loadUsers();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to reactivate user."), "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (isSelfOrLastAdmin(deleteTarget)) {
      triggerToast("Cannot delete yourself or the last admin.", "error");
      return;
    }
    if (Number(deleteTarget.active_leases_count || 0) > 0 || deleteTarget.has_active_tenancy) {
      triggerToast("Blocked: user has an active tenancy or lease.", "error");
      return;
    }
    try {
      await adminService.deleteUser(deleteTarget.id);
      recordAuditLog({
        action: "Soft delete user to Recycle Bin",
        target: `${deleteTarget.displayName} (${deleteTarget.email})`,
        reason: deleteReason.trim() || "Admin deletion",
      });
      triggerToast(`${deleteTarget.displayName} moved to Recycle Bin.`, "info");
      setDeleteTarget(null);
      setDeleteReason("");
      loadUsers();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to delete user."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage accounts, ID document reviews, and user access."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchParams(needsIdOnly ? {} : { filter: "needs_id" })}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                needsIdOnly
                  ? "border-[var(--lodale-warning)] bg-[var(--lodale-warning-soft)] text-[var(--lodale-ink)]"
                  : "border-[var(--lodale-border)] bg-[var(--lodale-surface)] text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
              }`}
            >
              <span>Needs ID review ({pendingVerDocs.length})</span>
            </button>
            {selectedIds.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => {
                  recordAuditLog({ action: "Bulk resend verification", target: `${selectedIds.length} users` });
                  triggerToast(`Verification reminders queued for ${selectedIds.length} users.`, "info");
                  setSelectedIds([]);
                }}
              >
                Resend verification ({selectedIds.length})
              </Button>
            )}
          </div>
        }
      />

          <FilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name or email..."
            activeCount={(search ? 1 : 0) + (roleFilter !== "all" ? 1 : 0) + (statusFilter !== "all" ? 1 : 0) + (verFilter !== "all" ? 1 : 0)}
            onClear={() => {
              setSearch("");
              setRoleFilter("all");
              setStatusFilter("all");
              setVerFilter("all");
            }}
          >
            <div className="w-full md:w-36">
              <Select
                id="usr-role"
                label="Role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Roles" },
                  { value: "landlord", label: "Landlord" },
                  { value: "tenant", label: "Tenant" },
                  { value: "manager", label: "Manager" },
                  { value: "admin", label: "Admin" },
                ]}
              />
            </div>
            <div className="w-full md:w-36">
              <Select
                id="usr-status"
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "active", label: "Active" },
                  { value: "suspended", label: "Suspended" },
                ]}
              />
            </div>
            <div className="w-full md:w-36">
              <Select
                id="usr-ver"
                label="Verification"
                value={verFilter}
                onChange={(e) => setVerFilter(e.target.value)}
                options={[
                  { value: "all", label: "All" },
                  { value: "verified", label: "Verified" },
                  { value: "pending", label: "Pending" },
                ]}
              />
            </div>
          </FilterBar>

          {err && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
                <Button size="sm" variant="secondary" onClick={loadUsers}>Retry</Button>
              </div>
            </Card>
          )}

          {loading ? (
            <SkeletonTable rows={6} />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Users} title="No matching users" text="Adjust your search or role filters." />
          ) : (
            <Table
              data={filtered}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              columns={[
                {
                  key: "displayName",
                  label: "User",
                  sortable: true,
                  render: (u) => (
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] font-bold text-xs flex items-center justify-center shrink-0">
                        {u.displayName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">{u.displayName}</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{u.email}</p>
                      </div>
                    </div>
                  ),
                },
                {
                  key: "roleNorm",
                  label: "Role",
                  render: (u) => <Badge variant="info" className="capitalize">{u.roleNorm}</Badge>,
                },
                {
                  key: "verNorm",
                  label: "Verification",
                  render: (u) => (
                    u.pendingIdDoc ? (
                      <StatusChip status="pending" label="ID document" />
                    ) : (
                      <StatusChip
                        status={u.verNorm === "verified" ? "verified" : "pending"}
                        label={u.verNorm === "verified" ? "ID Verified" : "Pending"}
                      />
                    )
                  ),
                },
                {
                  key: "statusNorm",
                  label: "Status",
                  render: (u) => (
                    <StatusChip
                      status={u.statusNorm === "suspended" ? "overdue" : "paid"}
                      label={u.statusNorm === "suspended" ? "Suspended" : "Active"}
                    />
                  ),
                },
              ]}
              rowActions={(u) => (
                <div className="inline-flex items-center gap-1">
                  {u.pendingIdDoc && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setReviewDocTarget({ user: u, doc: u.pendingIdDoc });
                        setReviewReason("");
                      }}
                    >
                      Review document
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setProfileUser(u)} aria-label="View profile">
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  {u.statusNorm === "suspended" ? (
                    <Button size="sm" variant="ghost" onClick={() => handleReactivate(u)} aria-label="Reactivate">
                      <PlayCircle className="h-3.5 w-3.5 text-[var(--lodale-success)]" />
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isSelfOrLastAdmin(u)}
                      onClick={() => setSuspendTarget(u)}
                      aria-label="Suspend"
                    >
                      <PauseCircle className="h-3.5 w-3.5 text-[var(--lodale-warning)]" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isSelfOrLastAdmin(u)}
                    onClick={() => setDeleteTarget(u)}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                  </Button>
                </div>
              )}
            />
          )}

          {/* Profile Drawer */}
          <Drawer
            isOpen={Boolean(profileUser)}
            onClose={() => setProfileUser(null)}
            title={profileUser?.displayName || "User Profile"}
            description={profileUser?.email}
            footer={
              profileUser && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      recordAuditLog({ action: "Send password reset link", target: profileUser.email });
                      triggerToast("Password reset link sent.", "info");
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Send password reset
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      recordAuditLog({ action: "Resend verification", target: profileUser.email });
                      triggerToast("Verification email resent.", "info");
                    }}
                  >
                    <MailCheck className="h-3.5 w-3.5" /> Resend verification
                  </Button>
                </div>
              )
            }
          >
            {profileUser && (
              <div className="space-y-4 text-sm">
                <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4">
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Phone</span>
                    <span>{profileUser.phone || "—"}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Role</span>
                    <span className="capitalize font-medium">{profileUser.roleNorm}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">NIN (Last 4)</span>
                    <span className="font-mono">{maskNinLast4(profileUser.nin)}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Joined</span>
                    <span>{profileUser.created_at ? formatDate(profileUser.created_at) : "—"}</span>
                  </div>
                </div>
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  Properties/Tenancies: {profileUser.properties_count ?? 0} · Reports against user: {profileUser.reports_count ?? 0}
                </p>
              </div>
            )}
          </Drawer>

          {/* Suspend Modal */}
          <Modal
            isOpen={Boolean(suspendTarget)}
            onClose={() => setSuspendTarget(null)}
            title={`Suspend ${suspendTarget?.displayName || "User"}`}
            description="Suspended users cannot sign in and their listings pause."
            footer={
              <>
                <Button variant="secondary" onClick={() => setSuspendTarget(null)}>Cancel</Button>
                <Button variant="danger" onClick={handleSuspend}>Suspend User</Button>
              </>
            }
          >
            <div className="space-y-4">
              <Select
                id="susp-dur"
                label="Duration"
                value={suspendDuration}
                onChange={(e) => setSuspendDuration(e.target.value)}
                options={[
                  { value: "7 days", label: "7 days" },
                  { value: "30 days", label: "30 days" },
                  { value: "Indefinite", label: "Indefinite" },
                ]}
              />
              <Input id="susp-reason" label="Reason (shown to user)" value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Policy violation or chargeback" />
            </div>
          </Modal>

          {/* Review ID Document Drawer */}
          <Drawer
            isOpen={Boolean(reviewDocTarget)}
            onClose={() => setReviewDocTarget(null)}
            title="Review ID document"
            description={reviewDocTarget ? `${reviewDocTarget.user.displayName} · ${reviewDocTarget.doc.docType || "Alternative ID"}` : ""}
            footer={
              reviewDocTarget && (
                <div className="flex w-full items-center justify-end gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      if (!reviewReason.trim()) {
                        triggerToast("Enter a reason before rejecting.", "error");
                        return;
                      }
                      await updateVerificationRequestStatus(reviewDocTarget.doc.id, "rejected", reviewReason.trim());
                      recordAuditLog({
                        action: "Reject ID document",
                        target: `${reviewDocTarget.user.displayName} (${reviewDocTarget.doc.id})`,
                        reason: reviewReason.trim(),
                      });
                      triggerToast("ID document rejected.", "info");
                      setReviewDocTarget(null);
                      loadUsers();
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      await updateVerificationRequestStatus(reviewDocTarget.doc.id, "approved", reviewReason.trim() || "Approved by admin");
                      recordAuditLog({
                        action: "Approve ID document",
                        target: `${reviewDocTarget.user.displayName} (${reviewDocTarget.doc.id})`,
                        reason: reviewReason.trim() || "Document verified",
                      });
                      triggerToast(`${reviewDocTarget.user.displayName} marked ID Verified.`, "success");
                      setReviewDocTarget(null);
                      loadUsers();
                    }}
                  >
                    Approve
                  </Button>
                </div>
              )
            }
          >
            {reviewDocTarget && (
              <div className="space-y-4 text-sm">
                <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3">
                  {reviewDocTarget.doc.documentUrl ? (
                    <img
                      src={reviewDocTarget.doc.documentUrl}
                      alt="Submitted ID document"
                      className="w-full max-h-64 object-contain rounded-[10px]"
                    />
                  ) : (
                    <div className="py-10 text-center text-xs text-[var(--lodale-ink-muted)]">
                      {reviewDocTarget.doc.docType || "Government ID"} · Ref #{reviewDocTarget.doc.id}
                    </div>
                  )}
                </div>
                <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4">
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Document type</span>
                    <span className="font-medium">{reviewDocTarget.doc.docType || "Passport / Driver's Licence"}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Submitted</span>
                    <span>{reviewDocTarget.doc.submittedAt ? formatDate(reviewDocTarget.doc.submittedAt) : "—"}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-[var(--lodale-ink-muted)]">Notes</span>
                    <span className="text-right">{reviewDocTarget.doc.note || "Alternative ID submission"}</span>
                  </div>
                </div>
                <Input
                  id="ver-review-reason"
                  label="Review note / rejection reason"
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="Required if rejecting..."
                />
              </div>
            )}
          </Drawer>

          {/* Delete ConfirmDialog */}
          <ConfirmDialog
            isOpen={Boolean(deleteTarget)}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleDelete}
            title={`Delete ${deleteTarget?.displayName || "User"}`}
            message={`Move ${deleteTarget?.displayName} to the Recycle Bin? Blocked if the user has an active tenancy or lease.`}
            confirmLabel="Move to Recycle Bin"
          >
            <div className="mt-3">
              <Input id="del-reason" label="Reason" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Account cleanup or duplicate" />
            </div>
          </ConfirmDialog>
    </div>
  );
}

