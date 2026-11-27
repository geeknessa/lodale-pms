import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Wrench } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  formatNaira,
  Input,
  PageHeader,
  Select,
  SkeletonCard,
  StatusChip,
  Switch,
  Table,
  Tabs,
  Timeline,
} from "../../../components/ui";
import { LockedAction } from "../../../components/Permitted";
import { usePermissions } from "../../../hooks/usePermissions";
import { maintenanceService } from "../../../services/maintenanceService";
import { notificationService } from "../../../services/notificationService";
import { apiClient } from "../../../lib/apiClient";
import { triggerToast } from "../../../context/ToastContext";

const BOARD_COLS = [
  { id: "pending", label: "New" },
  { id: "acknowledged", label: "Acknowledged" },
  { id: "assigned", label: "Assigned" },
  { id: "in_progress", label: "In Progress" },
  { id: "resolved", label: "Resolved" },
];

const CATEGORIES = ["plumbing", "electrical", "generator", "borehole", "roofing", "security", "other"];

function normalizeCol(status = "") {
  const s = String(status).toLowerCase();
  if (s === "acknowledged") return "acknowledged";
  if (s === "assigned") return "assigned";
  if (s === "in_progress") return "in_progress";
  if (s === "resolved" || s === "completed") return "resolved";
  return "pending";
}

const PRIORITY_ORDER = { emergency: 0, urgent: 1, high: 2, medium: 3, low: 4 };

export default function LandlordMaintenance({ managerMode = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { costLimitNgn } = usePermissions();
  const [tab, setTab] = useState("requests");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [requests, setRequests] = useState([]);
  const [search, setSearch] = useState("");
  const [activeReq, setActiveReq] = useState(null);
  const [costInput, setCostInput] = useState("");
  const [assigneeInput, setAssigneeInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [saving, setSaving] = useState(false);

  const [recurring, setRecurring] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [reqRes, recRes] = await Promise.all([
        maintenanceService.getMyRequests(),
        apiClient("/maintenance/recurring").catch(() => []),
      ]);
      setRequests(Array.isArray(reqRes) ? reqRes : reqRes?.requests || []);
      setRecurring(
        (Array.isArray(recRes) ? recRes : []).map((s) => ({
          ...s,
          cadence: s.frequency || s.cadence || "Monthly",
          property: s.property_title || s.property || "All properties",
          nextDue: s.next_due_date || s.nextDue || null,
          paused: Boolean(s.paused),
        }))
      );
    } catch (e) {
      setErr(errorMessage(e, "Failed to load maintenance requests."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const normalizedRequests = useMemo(
    () =>
      requests
        .map((r) => ({
          ...r,
          col: normalizeCol(r.status),
          priorityNorm: String(r.priority || "medium").toLowerCase(),
          category: CATEGORIES.includes(String(r.category).toLowerCase()) ? String(r.category).toLowerCase() : "other",
          unitLabel: [r.property_title, r.unit_name].filter(Boolean).join(" · ") || "Property Unit",
        }))
        .sort((a, b) => (PRIORITY_ORDER[a.priorityNorm] ?? 3) - (PRIORITY_ORDER[b.priorityNorm] ?? 3)),
    [requests]
  );

  const statusCounts = useMemo(() => {
    const map = { all: normalizedRequests.length, pending: 0, acknowledged: 0, assigned: 0, in_progress: 0, resolved: 0 };
    for (const r of normalizedRequests) {
      map[r.col] = (map[r.col] || 0) + 1;
    }
    return map;
  }, [normalizedRequests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedRequests.filter((r) => {
      if (statusFilter !== "all" && r.col !== statusFilter) return false;
      if (priorityFilter !== "all" && r.priorityNorm !== priorityFilter) return false;
      if (q && !`${r.title} ${r.unitLabel} ${r.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [normalizedRequests, statusFilter, priorityFilter, search]);

  const openDrawer = useCallback((r) => {
    setActiveReq(r);
    setCostInput(String(r.actual_cost ?? r.estimated_cost ?? ""));
    setAssigneeInput(r.assigned_contractor || r.vendor_name || r.assignee || "");
    setNoteInput(r.notes || "");
    if (r?.id) {
      notificationService.markEntityRead("maintenance", r.id);
    }
  }, []);

  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId || normalizedRequests.length === 0) return;
    const matched = normalizedRequests.find((r) => String(r.id) === String(openId));
    if (matched) {
      openDrawer(matched);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("open");
      setSearchParams(nextParams, { replace: true });
    }
  }, [normalizedRequests, openDrawer, searchParams, setSearchParams]);

  const updateRequest = async (reqItem, nextStatus) => {
    setSaving(true);
    try {
      await maintenanceService.updateRequestStatus(reqItem.id, {
        status: nextStatus,
        actual_cost: costInput ? Number(costInput) : undefined,
        assignedContractor: assigneeInput || undefined,
        notes: noteInput || undefined,
      });
      setRequests((prev) =>
        prev.map((r) =>
          r.id === reqItem.id ? { ...r, status: nextStatus, actual_cost: costInput || r.actual_cost, notes: noteInput || r.notes } : r,
        ),
      );
      if (activeReq?.id === reqItem.id) {
        setActiveReq((prev) => ({ ...prev, status: nextStatus, col: normalizeCol(nextStatus) }));
      }
      triggerToast(`Updated to ${nextStatus.replace("_", " ")}.`, "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not update request."), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePause = async (svc, paused) => {
    setRecurring((prev) => prev.map((s) => (s.id === svc.id ? { ...s, paused } : s)));
    try {
      await apiClient(`/maintenance/recurring/${svc.id}`, {
        method: "PATCH",
        body: { paused },
      });
      triggerToast(`${svc.title} ${paused ? "paused" : "resumed"}.`, "info");
    } catch (e) {
      setRecurring((prev) => prev.map((s) => (s.id === svc.id ? { ...s, paused: !paused } : s)));
      triggerToast(errorMessage(e, "Failed to update recurring service."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance"
        description="Track repair tickets from tenants and manage recurring property servicing."
        actions={
          <Tabs
            activeId={tab}
            onChange={setTab}
            tabs={[
              { id: "requests", label: "Requests", count: filtered.length },
              { id: "recurring", label: "Recurring Services", count: recurring.length },
            ]}
          />
        }
      />

      {tab === "requests" ? (
        <>
          <FilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search maintenance requests..."
            activeCount={(search ? 1 : 0) + (statusFilter !== "all" ? 1 : 0) + (priorityFilter !== "all" ? 1 : 0)}
            onClear={() => {
              setSearch("");
              setStatusFilter("all");
              setPriorityFilter("all");
            }}
          >
            <div className="w-full md:w-40">
              <Select
                id="mnt-prio"
                label="Priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Priorities" },
                  { value: "urgent", label: "Urgent" },
                  { value: "high", label: "High" },
                  { value: "medium", label: "Medium" },
                  { value: "low", label: "Low" },
                ]}
              />
            </div>
          </FilterBar>

          <div className="flex flex-wrap items-center gap-2">
            {[{ id: "all", label: "All" }, ...BOARD_COLS].map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer ${active
                    ? "border-[var(--lodale-primary)] bg-[var(--lodale-primary)] text-white"
                    : "border-[var(--lodale-border)] bg-[var(--lodale-surface)] text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
                    }`}
                >
                  <span>{chip.label}</span>
                  <span className={`tabular-nums ${active ? "text-white/85" : "text-[var(--lodale-ink-muted)]"}`}>
                    ({statusCounts[chip.id] || 0})
                  </span>
                </button>
              );
            })}
          </div>

          {err && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
                <Button size="sm" variant="secondary" onClick={load}>Retry</Button>
              </div>
            </Card>
          )}

          {loading ? (
            <div className="space-y-3">
              <SkeletonCard /><SkeletonCard /><SkeletonCard />
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No maintenance requests"
              text="All properties are in good shape. Tenant repair requests will appear here."
            />
          ) : (
            <Table
              data={filtered}
              onRowClick={openDrawer}
              columns={[
                { key: "title", label: "Title", sortable: true },
                { key: "unitLabel", label: "Unit" },
                { key: "category", label: "Category", render: (r) => <Badge variant="neutral" className="capitalize">{r.category}</Badge> },
                { key: "priority", label: "Priority", render: (r) => <StatusChip status={r.priorityNorm === "urgent" || r.priorityNorm === "emergency" ? "overdue" : "neutral"} label={r.priority || "medium"} /> },
                { key: "status", label: "Status", render: (r) => <StatusChip status={r.col === "resolved" ? "paid" : "pending"} label={r.col.replace("_", " ")} /> },
              ]}
            />
          )}
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-ink-muted)]">Scheduled building services &amp; meter reminders</p>
          </div>
          {recurring.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No recurring services scheduled"
              text="Scheduled generator, borehole, and building service reminders will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--lodale-border)] rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-4">
              {recurring.map((svc) => (
                <div key={svc.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[var(--lodale-ink)]">{svc.title}</p>
                      <Badge variant="neutral" className="capitalize">{svc.category}</Badge>
                      <Badge variant={svc.paused ? "neutral" : "info"}>{svc.paused ? "Paused" : svc.cadence || "Monthly"}</Badge>
                    </div>
                    <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">
                      {svc.property || "All properties"} · Next due: {svc.nextDue ? formatDate(svc.nextDue) : "Scheduled"}
                    </p>
                  </div>
                  <Switch
                    id={`pause-${svc.id}`}
                    checked={svc.paused}
                    onChange={(val) => handleTogglePause(svc, val)}
                    label={svc.paused ? "Paused" : "Active"}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Request Detail Drawer */}
      <Drawer
        isOpen={Boolean(activeReq)}
        onClose={() => setActiveReq(null)}
        title={activeReq?.title || "Maintenance Request"}
        description={activeReq?.unitLabel}
      >
        {activeReq && (
          <div className="space-y-5 text-sm">
            <p className="text-[var(--lodale-ink-muted)]">{activeReq.description}</p>
            {Array.isArray(activeReq.attachments) && activeReq.attachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">Tenant Attachments</p>
                <div className="grid grid-cols-2 gap-2">
                  {activeReq.attachments.map((att, idx) => {
                    const url = typeof att === "string" ? (att.startsWith("data:") || att.startsWith("http") || att.startsWith("/") ? att : "") : att?.url;
                    const label = typeof att === "string" ? att : att?.name || `Attachment ${idx + 1}`;
                    return url && (att?.mime?.startsWith("image/") || url.startsWith("data:image/")) ? (
                      <img key={idx} src={url} alt={label} className="h-28 w-full rounded-[10px] border border-[var(--lodale-border)] object-cover" />
                    ) : (
                      <div key={idx} className="rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs truncate">
                        {label}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {activeReq.actual_cost && (
              <p className="font-semibold tabular-nums">Recorded Cost: {formatNaira(activeReq.actual_cost)}</p>
            )}
            <Timeline
              items={[
                { title: "Request submitted", time: formatDate(activeReq.created_at), tone: "info" },
                { title: `Current status: ${activeReq.col.replace("_", " ")}`, time: formatDate(activeReq.updated_at || activeReq.created_at), tone: activeReq.col === "resolved" ? "success" : "warning" },
              ]}
            />
            <Input id="mnt-cost" label="Repair Cost (₦)" type="number" value={costInput} onChange={(e) => setCostInput(e.target.value)} />
            <Input id="mnt-assignee" label="Assignee / Vendor" value={assigneeInput} onChange={(e) => setAssigneeInput(e.target.value)} placeholder="e.g. Chinedu Electrical" />
            <Input id="mnt-note" label="Comment / Note" multiline rows={2} value={noteInput} onChange={(e) => setNoteInput(e.target.value)} />
            <Select
              id="mnt-status"
              label="Move Status"
              value={activeReq.col}
              onChange={(e) => updateRequest(activeReq, e.target.value)}
              options={BOARD_COLS.map((c) => ({ value: c.id, label: c.label }))}
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--lodale-border)]">
              {managerMode && Number(costInput || 0) > costLimitNgn ? (
                <LockedAction
                  perm="approve_high_cost"
                  target={`${activeReq.title} (₦${Number(costInput).toLocaleString()})`}
                  label="Confirm vendor"
                  onAction={() => updateRequest(activeReq, "assigned")}
                />
              ) : (
                <Button loading={saving} onClick={() => updateRequest(activeReq, "resolved")}>
                  <CheckCircle2 className="h-4 w-4" /><span>Mark resolved</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
