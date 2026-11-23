import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Bell, CheckCircle2, Mail, MessageSquare, RotateCw, Users, Wallet, XCircle } from "lucide-react";
import Avatar from "../../components/Avatar";
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  SkeletonTable,
  StatCard,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import { LockedAction } from "../../components/Permitted";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { maintenanceService } from "../../services/maintenanceService";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import { reminderService } from "../../services/reminderService";
import { apiClient } from "../../lib/apiClient";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";
import { usePagePrimaryAction } from "../../hooks/usePageActions";
import WriteReviewDrawer from "../../components/WriteReviewDrawer";

function rentStatusOf(invoices) {
  const unpaid = invoices.filter((i) => String(i.status).toLowerCase() !== "paid");
  if (unpaid.length === 0) return { status: "paid", label: "Paid", balance: 0 };
  const now = new Date();
  const balance = unpaid.reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0);
  const hasOverdue = unpaid.some((i) => String(i.status).toLowerCase() === "overdue" || (i.due_date && new Date(i.due_date) < now));
  if (hasOverdue) return { status: "overdue", label: "Overdue", balance };
  const hasPartial = unpaid.some((i) => String(i.status).toLowerCase() === "part_paid");
  if (hasPartial) return { status: "due", label: "Part-paid", balance };
  return { status: "due", label: "Due soon", balance };
}

export default function Tenants({ managerMode = false } = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [repairs, setRepairs] = useState([]);
  const [properties, setProperties] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);

  const [drawerTenant, setDrawerTenant] = useState(null);
  const [drawerTab, setDrawerTab] = useState("overview");
  const [drawerReviews, setDrawerReviews] = useState([]);

  const [endTarget, setEndTarget] = useState(null);
  const [ending, setEnding] = useState(false);
  const [moreTenant, setMoreTenant] = useState(null);
  const [reviewDrawerTarget, setReviewDrawerTarget] = useState(null);

  // Invite Tenant modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteUnitKey, setInviteUnitKey] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteStartDate, setInviteStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [inviteTermMonths, setInviteTermMonths] = useState("12");
  const [inviteNote, setInviteNote] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteSuccessEmail, setInviteSuccessEmail] = useState("");
  const [inviteBusyId, setInviteBusyId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leasesRes, invRes, repRes, propRes, invitesRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        maintenanceService.getMyRequests().catch(() => []),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        apiClient("/tenants/invitations").catch(() => ({ invitations: [] })),
      ]);
      setLeases(Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setRepairs(Array.isArray(repRes) ? repRes : repRes?.requests || []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
      setInvitations(Array.isArray(invitesRes?.invitations) ? invitesRes.invitations : []);
    } catch (e) {
      setErr(errorMessage(e, "Failed to load tenants."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const occupiedUnitIds = useMemo(() => {
    const set = new Set();
    for (const l of leases) {
      const st = String(l.status || "").toLowerCase();
      if (["active", "signed", "fully_signed", "executed", "ready_for_move_in", "ready"].includes(st)) {
        if (l.unit_id) set.add(String(l.unit_id));
      }
    }
    return set;
  }, [leases]);

  const vacantUnits = useMemo(() => {
    const list = [];
    for (const p of properties) {
      const units = Array.isArray(p.units) ? p.units : [];
      if (units.length > 0) {
        for (const u of units) {
          if (occupiedUnitIds.has(String(u.id))) continue;
          const occ = String(u.occupancy || "").toLowerCase();
          if (occ === "occupied") continue;
          list.push({
            key: `${p.id}::${u.id}`,
            propertyId: p.id,
            unitId: u.id,
            label: `${p.title || "Property"} — ${u.unit_name || u.name || "Unit"}`,
          });
        }
      } else {
        list.push({
          key: `${p.id}::`,
          propertyId: p.id,
          unitId: null,
          label: `${p.title || "Property"} (Whole property)`,
        });
      }
    }
    return list;
  }, [properties, occupiedUnitIds]);

  const openInviteModal = useCallback(() => {
    setInviteError("");
    setInviteSuccessEmail("");
    setInviteName("");
    setInviteEmail("");
    setInvitePhone("");
    setInviteStartDate(new Date().toISOString().slice(0, 10));
    setInviteTermMonths("12");
    setInviteNote("");
    setInviteUnitKey((prev) => prev || vacantUnits[0]?.key || "");
    setInviteOpen(true);
  }, [vacantUnits]);

  usePagePrimaryAction({
    label: "Invite Tenant",
    onClick: openInviteModal,
  });

  useEffect(() => {
    if (searchParams.get("action") === "invite") {
      openInviteModal();
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, openInviteModal]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setInviteError("");
    const chosen = vacantUnits.find((u) => u.key === inviteUnitKey) || vacantUnits[0];
    if (!chosen) {
      setInviteError("Select a vacant property/unit first.");
      return;
    }
    if (!inviteName.trim() || inviteName.trim().length < 2) {
      setInviteError("Enter the tenant's full name.");
      return;
    }
    if (!inviteEmail.trim() || !inviteEmail.includes("@")) {
      setInviteError("Enter a valid email address.");
      return;
    }
    if (!invitePhone.trim() || invitePhone.trim().length < 6) {
      setInviteError("Enter a valid phone number.");
      return;
    }
    const months = Number(inviteTermMonths || 12);
    if (!Number.isFinite(months) || months < 1 || months > 120) {
      setInviteError("Lease term must be between 1 and 120 months.");
      return;
    }
    setInviteSubmitting(true);
    try {
      await apiClient("/tenants/invite", {
        method: "POST",
        body: {
          propertyId: chosen.propertyId,
          unitId: chosen.unitId || null,
          name: inviteName.trim(),
          email: inviteEmail.trim(),
          phone: invitePhone.trim(),
          leaseStartDate: inviteStartDate,
          leaseTermMonths: months,
          note: inviteNote.trim() || undefined,
        },
      });
      const sentTo = inviteEmail.trim();
      setInviteSuccessEmail(sentTo);
      triggerToast(`Invitation sent to ${sentTo}`, "success");
      await loadData();
    } catch (errInvite) {
      setInviteError(errorMessage(errInvite, "Unable to send tenant invitation."));
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleResendInvite = async (inv) => {
    setInviteBusyId(inv.id);
    try {
      await apiClient(`/tenants/invitations/${encodeURIComponent(inv.id)}/resend`, { method: "POST" });
      triggerToast(`Invitation resent to ${inv.email}`, "success");
      await loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to resend invitation."), "error");
    } finally {
      setInviteBusyId("");
    }
  };

  const handleCancelInvite = async (inv) => {
    setInviteBusyId(inv.id);
    try {
      await apiClient(`/tenants/invitations/${encodeURIComponent(inv.id)}/cancel`, { method: "POST" });
      triggerToast("Invitation cancelled.", "info");
      await loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to cancel invitation."), "error");
    } finally {
      setInviteBusyId("");
    }
  };

  const rows = useMemo(() => {
    return leases
      .filter((l) => ["active", "signed", "fully_signed", "executed", "ready_for_move_in", "pending"].includes(String(l.status).toLowerCase()))
      .map((l) => {
        const tenantInvs = invoices.filter(
          (i) => String(i.lease_id) === String(l.id) || String(i.tenant_id) === String(l.tenant_id),
        );
        const rentMeta = rentStatusOf(tenantInvs);
        return {
          id: l.id,
          lease: l,
          tenantId: l.tenant_id,
          name: l.tenant_name || [l.tenant_first_name, l.tenant_last_name].filter(Boolean).join(" ") || l.tenant_email || "Tenant",
          email: l.tenant_email || "",
          avatar: l.tenant_avatar || "",
          propertyUnit: [l.property_title || "Property", l.unit_name].filter(Boolean).join(" · "),
          startDate: l.start_date,
          endDate: l.end_date,
          rentStatus: rentMeta.status,
          rentLabel: rentMeta.label,
          balance: rentMeta.balance,
          invoices: tenantInvs,
          repairs: repairs.filter((r) => String(r.lease_id) === String(l.id) || String(r.tenant_id) === String(l.tenant_id)),
        };
      })
      .filter((r) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return `${r.name} ${r.email} ${r.propertyUnit}`.toLowerCase().includes(q);
      });
  }, [leases, invoices, repairs, search]);

  const summary = useMemo(() => {
    const overdueCount = rows.filter((r) => r.rentStatus === "overdue").length;
    const totalReceived = invoices.reduce((s, i) => {
      const st = String(i.status || "").toLowerCase();
      if (st === "paid") return s + Number(i.paid_amount ?? i.grand_total ?? i.amount ?? 0);
      return s + Number(i.paid_amount || 0);
    }, 0);
    return { total: rows.length, overdueCount, totalReceived };
  }, [rows, invoices]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openDrawer = async (row) => {
    setDrawerTenant(row);
    setDrawerTab("overview");
    if (row.tenantId) {
      const rev = await ratingService.getTenantReviews(row.tenantId, row.email).catch(() => []);
      setDrawerReviews(Array.isArray(rev) ? rev : rev?.ratings || []);
    }
  };

  const sendReminder = async (row) => {
    try {
      await reminderService.dispatchRentReminder(row.tenantId, row.name, row.balance, row.endDate);
      triggerToast(`Reminder sent to ${row.name}.`, "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not send reminder."), "error");
    }
  };

  const sendBulkReminders = async () => {
    const targets = rows.filter((r) => selectedIds.includes(r.id));
    for (const r of targets) {
      await sendReminder(r);
    }
    setSelectedIds([]);
  };

  const handleEndTenancy = async () => {
    if (!endTarget) return;
    setEnding(true);
    try {
      await leaseService.endLease(endTarget.id);
      triggerToast("Tenancy ended. Please write your review to complete move-out.", "success");
      const ended = endTarget;
      setEndTarget(null);
      loadData();
      setReviewDrawerTarget({
        tenancyId: ended.lease?.tenancy_id || null,
        leaseId: ended.id,
        counterpartName: ended.name,
        propertyTitle: ended.propertyUnit,
      });
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to end tenancy."), "error");
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        description="Track active leases, rent balances, reminders, and Lodale payment history."
        actions={
          selectedIds.length > 0 && (
            <Button onClick={sendBulkReminders}>
              <Bell className="h-4 w-4" />
              <span>Send reminders ({selectedIds.length})</span>
            </Button>
          )
        }
      />

      <p className="text-xs text-[var(--lodale-ink-muted)]" data-testid="tenants-all-rent-through-lodale">
        All rent is paid through Lodale.
      </p>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
          <SkeletonTable rows={5} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard icon={Users} label="Total Tenants" value={summary.total} state="info" />
            <StatCard icon={AlertCircle} label="Overdue" value={summary.overdueCount} state={summary.overdueCount > 0 ? "danger" : "success"} />
            <StatCard icon={Wallet} label="Total Received" value={formatNaira(summary.totalReceived)} state="success" />
          </div>

          <FilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Search tenants, properties, or units..." />

          {err && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
                <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
              </div>
            </Card>
          )}

          {rows.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No active tenants yet"
              text="Approved applications with signed leases or accepted invitations will appear here."
              action={<Button onClick={openInviteModal}>Invite Tenant</Button>}
            />
          ) : (
            <Table
              data={rows}
              onRowClick={openDrawer}
              columns={[
                {
                  key: "select",
                  label: "",
                  render: (r) => (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        id={`sel-${r.id}`}
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleSelect(r.id)}
                      />
                    </div>
                  ),
                },
                {
                  key: "name",
                  label: "Tenant",
                  sortable: true,
                  render: (r) => (
                    <div className="flex items-center gap-2.5">
                      <Avatar src={r.avatar} name={r.name} className="h-8 w-8 rounded-full" />
                      <div>
                        <p className="font-semibold text-[var(--lodale-ink)]">{r.name}</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)]">{r.email}</p>
                      </div>
                    </div>
                  ),
                },
                { key: "propertyUnit", label: "Property & Unit", sortable: true },
                {
                  key: "startDate",
                  label: "Lease Dates",
                  render: (r) => `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`,
                },
                {
                  key: "rentStatus",
                  label: "Status",
                  render: (r) => <StatusChip status={r.rentStatus} label={r.rentLabel} />,
                },
                {
                  key: "balance",
                  label: "Balance",
                  numeric: true,
                  sortable: true,
                  render: (r) => formatNaira(r.balance),
                },
              ]}
              rowActions={(r) => (
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--lodale-ink-muted)] px-2">
                    All rent is paid through Lodale
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setMoreTenant(r)}>
                    More
                  </Button>
                </div>
              )}
            />
          )}

          {invitations.length > 0 && (
            <Card padding="p-5" className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[var(--lodale-ink)]">Tenant Invitations</h2>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    Single-use invitation links valid for 7 days.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[var(--lodale-ink-muted)] tabular-nums">
                  {invitations.filter((i) => i.status === "invited").length} pending
                </span>
              </div>
              <div className="divide-y divide-[var(--lodale-border)]">
                {invitations.map((inv) => {
                  const statusLabel =
                    inv.status === "invited"
                      ? "Invited"
                      : inv.status === "accepted"
                        ? "Accepted"
                        : inv.status === "declined"
                          ? "Declined"
                          : inv.status === "cancelled"
                            ? "Cancelled"
                            : "Expired";
                  const chipStatus =
                    inv.status === "accepted"
                      ? "paid"
                      : inv.status === "invited"
                        ? "due"
                        : "overdue";
                  const isBusy = inviteBusyId === inv.id;
                  return (
                    <div
                      key={inv.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--lodale-ink)]">
                            {inv.invited_name || inv.email}
                          </span>
                          <StatusChip status={chipStatus} label={statusLabel} />
                        </div>
                        <p className="text-xs text-[var(--lodale-ink-muted)] truncate">
                          {inv.email}
                          {inv.phone ? ` · ${inv.phone}` : ""}
                          {inv.property_title ? ` · ${inv.property_title}` : ""}
                          {inv.unit_name ? ` (${inv.unit_name})` : ""}
                        </p>
                      </div>
                      {(inv.status === "invited" || inv.status === "expired") && (
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => handleResendInvite(inv)}
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                            <span>Resend</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => handleCancelInvite(inv)}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancel invitation</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}

      {/* Tenant Detail Drawer */}
      <Drawer
        isOpen={Boolean(drawerTenant)}
        onClose={() => setDrawerTenant(null)}
        title={drawerTenant?.name || "Tenant"}
        description={drawerTenant?.propertyUnit}
      >
        {drawerTenant && (
          <div className="space-y-4">
            <Tabs
              activeId={drawerTab}
              onChange={setDrawerTab}
              tabs={[
                { id: "overview", label: "Overview" },
                { id: "payments", label: "Payments", count: drawerTenant.invoices.length },
                { id: "lease", label: "Lease" },
                { id: "maintenance", label: "Maintenance", count: drawerTenant.repairs.length },
                { id: "messages", label: "Messages" },
                { id: "reviews", label: "Reviews", count: drawerReviews.length },
              ]}
            />
            {drawerTab === "overview" && (() => {
              const l = drawerTenant.lease || {};
              const appForm = l.application_form && typeof l.application_form === "object" ? l.application_form : {};
              const tenantSettings = l.tenant_settings && typeof l.tenant_settings === "object" ? l.tenant_settings : {};
              const phone = l.tenant_phone || appForm.phone || tenantSettings.phone || "—";
              const occupation = l.tenant_occupation || appForm.occupation || tenantSettings.occupation || "—";
              const employer = l.tenant_employer || appForm.employer || appForm.employerName || tenantSettings.employer || tenantSettings.employerName || "—";
              const rawIncome = l.tenant_monthly_income ?? appForm.monthlyIncome ?? appForm.monthly_income ?? tenantSettings.monthlyIncome ?? tenantSettings.monthly_income;
              const incomeNum = Number(String(rawIncome ?? "").replace(/[^0-9.]/g, ""));
              const monthlyIncome = rawIncome !== undefined && rawIncome !== null && rawIncome !== "" && !Number.isNaN(incomeNum) && incomeNum > 0
                ? formatNaira(incomeNum)
                : (rawIncome || "—");
              const moveInDate = appForm.moveInDate || appForm.desiredMoveInDate || appForm.move_in_date || l.tenant_preferred_move_in_date || null;
              const guarantorName = l.guarantor_name || appForm.guarantorName || appForm.guarantor?.name || "";
              const guarantorPhone = l.guarantor_phone || appForm.guarantorPhone || appForm.guarantor?.phone || "";
              const guarantorEmail = l.guarantor_email || appForm.guarantorEmail || appForm.guarantor?.email || "";
              const guarantorRel = l.guarantor_relationship || appForm.guarantorRelationship || appForm.guarantor?.relationship || "";
              const coverNote = appForm.message || appForm.coverNote || l.application_notes || "";
              const occupants = Array.isArray(l.application_occupants) ? l.application_occupants : [];

              return (
                <div className="space-y-4 text-sm">
                  <Card padding="p-4" className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Lease & Payment Summary</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[var(--lodale-ink-muted)] block">Lease Start Date</span>
                        <span className="font-semibold text-[var(--lodale-ink)]">{drawerTenant.startDate ? formatDate(drawerTenant.startDate) : "—"}</span>
                      </div>
                      <div>
                        <span className="text-[var(--lodale-ink-muted)] block">Lease End Date</span>
                        <span className="font-semibold text-[var(--lodale-ink)]">{drawerTenant.endDate ? formatDate(drawerTenant.endDate) : "—"}</span>
                      </div>
                      <div>
                        <span className="text-[var(--lodale-ink-muted)] block">Agreed Rent</span>
                        <span className="font-semibold tabular-nums text-[var(--lodale-ink)]">{formatNaira(l.rent_amount || 0)}</span>
                      </div>
                      <div>
                        <span className="text-[var(--lodale-ink-muted)] block">Outstanding Balance</span>
                        <span className="font-semibold tabular-nums text-[var(--lodale-ink)]">{formatNaira(drawerTenant.balance)}</span>
                      </div>
                    </div>
                    <div className="pt-1 flex items-center gap-2 text-xs">
                      <span className="text-[var(--lodale-ink-muted)]">Rent Status:</span>
                      <StatusChip status={drawerTenant.rentStatus} label={drawerTenant.rentLabel} />
                    </div>
                  </Card>

                  <Card padding="p-4" className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Tenant & Application Details</p>
                    <div className="space-y-1.5 text-xs">
                      <p><span className="text-[var(--lodale-ink-muted)]">Email:</span> <span className="font-medium text-[var(--lodale-ink)]">{drawerTenant.email || "—"}</span></p>
                      <p><span className="text-[var(--lodale-ink-muted)]">Phone:</span> <span className="font-medium text-[var(--lodale-ink)]">{phone}</span></p>
                      <p><span className="text-[var(--lodale-ink-muted)]">Occupation:</span> <span className="font-medium text-[var(--lodale-ink)]">{occupation}</span></p>
                      <p><span className="text-[var(--lodale-ink-muted)]">Employer:</span> <span className="font-medium text-[var(--lodale-ink)]">{employer}</span></p>
                      <p><span className="text-[var(--lodale-ink-muted)]">Monthly Income:</span> <span className="font-medium tabular-nums text-[var(--lodale-ink)]">{monthlyIncome}</span></p>
                      <p><span className="text-[var(--lodale-ink-muted)]">Desired Move-in:</span> <span className="font-medium text-[var(--lodale-ink)]">{moveInDate ? formatDate(moveInDate) : "—"}</span></p>
                      {occupants.length > 0 && (
                        <p><span className="text-[var(--lodale-ink-muted)]">Occupants:</span> <span className="font-medium text-[var(--lodale-ink)]">{occupants.map((o) => (typeof o === "string" ? o : o?.name || JSON.stringify(o))).join(", ")}</span></p>
                      )}
                      {coverNote && (
                        <p><span className="text-[var(--lodale-ink-muted)]">Application Note:</span> <span className="font-medium text-[var(--lodale-ink)]">{coverNote}</span></p>
                      )}
                    </div>
                  </Card>

                  <Card padding="p-4" className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Guarantor Details</p>
                      {l.guarantor_confirmation_status && l.guarantor_confirmation_status !== "none" && (
                        <StatusChip
                          status={l.guarantor_confirmation_status === "confirmed" ? "verified" : "pending"}
                          label={l.guarantor_confirmation_status}
                        />
                      )}
                    </div>
                    {guarantorName || guarantorPhone || guarantorEmail ? (
                      <div className="space-y-1.5 text-xs">
                        <p><span className="text-[var(--lodale-ink-muted)]">Name:</span> <span className="font-medium text-[var(--lodale-ink)]">{guarantorName || "—"}</span></p>
                        <p><span className="text-[var(--lodale-ink-muted)]">Phone:</span> <span className="font-medium text-[var(--lodale-ink)]">{guarantorPhone || "—"}</span></p>
                        <p><span className="text-[var(--lodale-ink-muted)]">Email:</span> <span className="font-medium text-[var(--lodale-ink)]">{guarantorEmail || "—"}</span></p>
                        {guarantorRel && (
                          <p><span className="text-[var(--lodale-ink-muted)]">Relationship:</span> <span className="font-medium text-[var(--lodale-ink)]">{guarantorRel}</span></p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--lodale-ink-muted)]">No guarantor details provided.</p>
                    )}
                  </Card>
                </div>
              );
            })()}
            {drawerTab === "payments" && (
              drawerTenant.invoices.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="No invoices" text="No invoices recorded for this tenancy." />
              ) : (
                <div className="space-y-2">
                  {drawerTenant.invoices.map((inv) => (
                    <Card key={inv.id} padding="p-3" className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold tabular-nums">{formatNaira(inv.grand_total ?? inv.amount)}</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)]">Due {formatDate(inv.due_date)}</p>
                      </div>
                      <StatusChip status={inv.status === "paid" ? "paid" : "due"} label={inv.status} />
                    </Card>
                  ))}
                </div>
              )
            )}
            {drawerTab === "lease" && (
              <div className="space-y-2 text-sm">
                <p><span className="text-[var(--lodale-ink-muted)]">Start:</span> {formatDate(drawerTenant.startDate)}</p>
                <p><span className="text-[var(--lodale-ink-muted)]">End:</span> {formatDate(drawerTenant.endDate)}</p>
                <p><span className="text-[var(--lodale-ink-muted)]">Rent:</span> {formatNaira(drawerTenant.lease?.rent_amount)}</p>
              </div>
            )}
            {drawerTab === "maintenance" && (
              drawerTenant.repairs.length === 0 ? (
                <EmptyState title="No maintenance requests" text="No requests logged by this tenant." />
              ) : (
                <div className="space-y-2">
                  {drawerTenant.repairs.map((m) => (
                    <Card key={m.id} padding="p-3">
                      <p className="text-sm font-semibold">{m.title}</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">{m.status}</p>
                    </Card>
                  ))}
                </div>
              )
            )}
            {drawerTab === "messages" && (
              <EmptyState
                icon={MessageSquare}
                title="Open Chat"
                text="Continue messaging this tenant in the Chat workspace."
                action={<Button onClick={() => navigate("/dashboard/landlord/chat")}>Go to Chat</Button>}
              />
            )}
            {drawerTab === "reviews" && (
              <div className="space-y-3">
                {["ended", "terminated", "expired", "completed"].includes(String(drawerTenant.lease?.status || "").toLowerCase()) && !managerMode && (
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      onClick={() =>
                        setReviewDrawerTarget({
                          tenancyId: drawerTenant.lease?.tenancy_id || null,
                          leaseId: drawerTenant.id,
                          counterpartName: drawerTenant.name,
                          propertyTitle: drawerTenant.propertyUnit,
                        })
                      }
                    >
                      Write review
                    </Button>
                  </div>
                )}
                {drawerReviews.length === 0 ? (
                  <EmptyState title="No reviews yet" text="Tenant reviews will appear here." />
                ) : (
                  <div className="space-y-2">
                    {drawerReviews.map((rv, i) => (
                      <Card key={rv.id || i} padding="p-3">
                        <p className="text-xs font-bold">Rating: {rv.rating}/5</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)]">{rv.comment}</p>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        isOpen={Boolean(moreTenant)}
        onClose={() => setMoreTenant(null)}
        title={moreTenant ? `Actions · ${moreTenant.name}` : "Tenant Actions"}
        description={moreTenant?.propertyUnit || ""}
        size="sm"
      >
        {moreTenant && (
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              className="justify-start"
              onClick={() => {
                const target = moreTenant;
                setMoreTenant(null);
                sendReminder(target);
              }}
            >
              <Bell className="h-4 w-4" /> Send Rent Reminder
            </Button>
            <Button
              variant="secondary"
              className="justify-start"
              onClick={() => {
                setMoreTenant(null);
                navigate(`/dashboard/${managerMode ? "manager" : "landlord"}/chat`);
              }}
            >
              <MessageSquare className="h-4 w-4" /> Message Tenant
            </Button>
            <Button
              variant="secondary"
              className="justify-start"
              onClick={() => {
                const target = moreTenant;
                setMoreTenant(null);
                openDrawer(target);
              }}
            >
              View Lease & History
            </Button>
            {managerMode ? (
              <LockedAction
                perm="manage_tenancies"
                target={moreTenant.name}
                label="End Tenancy"
                onAction={() => {
                  const target = moreTenant;
                  setMoreTenant(null);
                  setEndTarget(target);
                }}
              />
            ) : (
              <Button
                variant="danger"
                className="justify-start"
                onClick={() => {
                  const target = moreTenant;
                  setMoreTenant(null);
                  setEndTarget(target);
                }}
              >
                End Tenancy
              </Button>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(endTarget)}
        onClose={() => setEndTarget(null)}
        onConfirm={handleEndTenancy}
        title="End Tenancy"
        message={`End the lease for ${endTarget?.name}?`}
        confirmLabel="End Tenancy"
        loading={ending}
      />

      <WriteReviewDrawer
        isOpen={Boolean(reviewDrawerTarget)}
        onClose={() => setReviewDrawerTarget(null)}
        role="landlord"
        tenancyId={reviewDrawerTarget?.tenancyId}
        leaseId={reviewDrawerTarget?.leaseId}
        counterpartName={reviewDrawerTarget?.counterpartName}
        propertyTitle={reviewDrawerTarget?.propertyTitle}
        onSubmitted={() => loadData()}
      />

      {/* Invite Tenant Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Tenant"
        description="Send a single-use invitation link valid for 7 days. Never creates a password."
        size="md"
      >
        {inviteSuccessEmail ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lodale-success-soft)] text-[var(--lodale-success)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-bold text-[var(--lodale-ink)]">
                Invitation sent to {inviteSuccessEmail}
              </p>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                They can sign up via the link with their NIN and review their lease in Documents.
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <Button variant="secondary" onClick={openInviteModal}>Invite another</Button>
              <Button onClick={() => setInviteOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendInvite} className="space-y-3.5">
            {inviteError && (
              <div className="rounded-[12px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] px-3 py-2 text-xs text-[var(--lodale-danger)]">
                {inviteError}
              </div>
            )}

            <Select
              id="invite-unit"
              label="Vacant Property & Unit"
              value={inviteUnitKey}
              onChange={(e) => setInviteUnitKey(e.target.value)}
              options={
                vacantUnits.length > 0
                  ? vacantUnits.map((u) => ({ value: u.key, label: u.label }))
                  : [{ value: "", label: "No vacant units available" }]
              }
            />

            <Input
              id="invite-name"
              label="Tenant Full Name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Chinedu Okafor"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="invite-email"
                label="Email Address"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="tenant@example.com"
                required
              />
              <Input
                id="invite-phone"
                label="Phone Number"
                value={invitePhone}
                onChange={(e) => setInvitePhone(e.target.value)}
                placeholder="08030000000"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="invite-start-date"
                label="Lease Start Date"
                type="date"
                value={inviteStartDate}
                onChange={(e) => setInviteStartDate(e.target.value)}
                required
              />
              <Input
                id="invite-term-months"
                label="Lease Term (Months)"
                type="number"
                min={1}
                max={120}
                value={inviteTermMonths}
                onChange={(e) => setInviteTermMonths(e.target.value)}
                required
              />
            </div>

            <Input
              id="invite-note"
              label="Optional Note"
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="Welcome message or move-in instructions..."
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={inviteSubmitting} disabled={vacantUnits.length === 0}>
                <Mail className="h-4 w-4" />
                <span>Send Invitation</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
