import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Bell, CheckCircle2, MessageSquare, Users, Wallet } from "lucide-react";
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
  PreviewTag,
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
import { ratingService } from "../../services/ratingService";
import { reminderService } from "../../services/reminderService";
import { requestTenantPaymentConfirmation } from "../../services/mock/tenantConfirmationMock";
import { triggerToast } from "../../context/ToastContext";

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
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [repairs, setRepairs] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);

  const [drawerTenant, setDrawerTenant] = useState(null);
  const [drawerTab, setDrawerTab] = useState("overview");
  const [drawerReviews, setDrawerReviews] = useState([]);

  const [payModalTenant, setPayModalTenant] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState("cash");
  const [payRef, setPayRef] = useState("");
  const [payProof, setPayProof] = useState("");
  const [payNote, setPayNote] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const [endTarget, setEndTarget] = useState(null);
  const [ending, setEnding] = useState(false);
  const [moreTenant, setMoreTenant] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leasesRes, invRes, repRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        maintenanceService.getMyRequests().catch(() => []),
      ]);
      setLeases(Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setRepairs(Array.isArray(repRes) ? repRes : repRes?.requests || []);
    } catch (e) {
      setErr(errorMessage(e, "Failed to load tenants."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = useMemo(() => {
    return leases
      .filter((l) => ["active", "signed", "pending"].includes(String(l.status).toLowerCase()))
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

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payModalTenant) return;
    setSavingPay(true);
    try {
      const targetInv = payModalTenant.invoices.find((i) => String(i.status).toLowerCase() !== "paid");
      if (targetInv) {
        await rentService.recordPayment(targetInv.id, {
          amount: Number(payAmount),
          payment_date: payDate,
          payment_method: payMethod,
          reference_number: payRef,
          notes: payNote,
        });
      }
      await requestTenantPaymentConfirmation({
        leaseId: payModalTenant.id,
        invoiceId: targetInv?.id,
        amount: payAmount,
        method: payMethod,
        reference: payRef,
        note: payNote,
      });
      triggerToast("Payment recorded and confirmation sent to tenant.", "success");
      setPayModalTenant(null);
      setPayAmount("");
      setPayRef("");
      setPayProof("");
      setPayNote("");
      loadData();
    } catch (errPay) {
      triggerToast(errorMessage(errPay, "Could not record payment."), "error");
    } finally {
      setSavingPay(false);
    }
  };

  const handleEndTenancy = async () => {
    if (!endTarget) return;
    setEnding(true);
    try {
      await leaseService.endLease(endTarget.id);
      triggerToast("Tenancy ended.", "success");
      setEndTarget(null);
      loadData();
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
        description="Track active leases, rent balances, reminders, and manual payment records."
        actions={
          selectedIds.length > 0 && (
            <Button onClick={sendBulkReminders}>
              <Bell className="h-4 w-4" />
              <span>Send reminders ({selectedIds.length})</span>
            </Button>
          )
        }
      />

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
              text="Approved applications with signed leases will appear here."
              action={<Button onClick={() => navigate("/dashboard/landlord/applications")}>View Applications</Button>}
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
                <div className="inline-flex flex-wrap justify-end gap-1">
                  <Button size="sm" variant="secondary" onClick={() => { setPayModalTenant(r); setPayAmount(String(r.balance || "")); }}>
                    Record payment
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setMoreTenant(r)}>
                    More
                  </Button>
                </div>
              )}
            />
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
            {drawerTab === "overview" && (
              <div className="space-y-2 text-sm">
                <p><span className="text-[var(--lodale-ink-muted)]">Email:</span> {drawerTenant.email || "—"}</p>
                <p><span className="text-[var(--lodale-ink-muted)]">Balance:</span> <strong className="tabular-nums">{formatNaira(drawerTenant.balance)}</strong></p>
                <p><span className="text-[var(--lodale-ink-muted)]">Status:</span> <StatusChip status={drawerTenant.rentStatus} label={drawerTenant.rentLabel} /></p>
              </div>
            )}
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
              drawerReviews.length === 0 ? (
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
              )
            )}
          </div>
        )}
      </Drawer>

      {/* Record Payment Modal */}
      <Modal
        isOpen={Boolean(payModalTenant)}
        onClose={() => setPayModalTenant(null)}
        title="Record Manual Payment"
        description={payModalTenant ? `For ${payModalTenant.name}` : ""}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--lodale-ink-muted)]">Includes tenant confirmation request</span>
            <PreviewTag />
          </div>
          <Input id="pay-amt" label="Amount (₦)" type="number" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          <Input id="pay-date" label="Payment Date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          <Select
            id="pay-method"
            label="Method"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={[
              { value: "cash", label: "Cash" },
              { value: "transfer", label: "Bank Transfer" },
            ]}
          />
          <Input id="pay-ref" label="Reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="TRF-123456" />
          <Input id="pay-proof" label="Proof URL (optional)" value={payProof} onChange={(e) => setPayProof(e.target.value)} placeholder="https://..." />
          <Input id="pay-note" label="Note" multiline rows={2} value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPayModalTenant(null)}>Cancel</Button>
            <Button type="submit" loading={savingPay}>Save Payment</Button>
          </div>
        </form>
      </Modal>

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
    </div>
  );
}
