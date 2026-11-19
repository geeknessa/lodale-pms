import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Columns3, List, Wrench } from "lucide-react";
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
  PreviewTag,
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
import { listRecurringServices, toggleRecurringServicePause } from "../../../services/mock/recurringServicesMock";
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

function ageLabel(iso) {
  if (!iso) return "New";
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  return days === 0 ? "Today" : `${days}d ago`;
}

export default function LandlordMaintenance({ managerMode = false } = {}) {
  const { costLimitNgn } = usePermissions();
  const [tab, setTab] = useState("requests");
  const [viewMode, setViewMode] = useState("board");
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
        listRecurringServices(),
      ]);
      setRequests(Array.isArray(reqRes) ? reqRes : reqRes?.requests || []);
      setRecurring(recRes);
    } catch (e) {
      setErr(errorMessage(e, "Failed to load maintenance requests."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .map((r) => ({
        ...r,
        col: normalizeCol(r.status),
        category: CATEGORIES.includes(String(r.category).toLowerCase()) ? String(r.category).toLowerCase() : "other",
        unitLabel: r.property_title || r.unit_name || "Property Unit",
      }))
      .filter((r) => (!q ? true : `${r.title} ${r.unitLabel} ${r.category}`.toLowerCase().includes(q)));
  }, [requests, search]);

  const openDrawer = (r) => {
    setActiveReq(r);
    setCostInput(String(r.actual_cost ?? r.estimated_cost ?? ""));
    setAssigneeInput(r.assignee || "");
    setNoteInput(r.notes || "");
  };

  const updateRequest = async (reqItem, nextStatus) => {
    setSaving(true);
    try {
      await maintenanceService.updateRequestStatus(reqItem.id, {
        status: nextStatus,
        actual_cost: costInput ? Number(costInput) : undefined,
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
    await toggleRecurringServicePause(svc.id, paused);
    triggerToast(`${svc.title} ${paused ? "paused" : "resumed"}.`, "info");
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
          <FilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Search maintenance requests...">
            <div className="inline-flex rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("board")}
                aria-label="Board view"
                className={`p-2 rounded-[8px] cursor-pointer ${viewMode === "board" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"}`}
              >
                <Columns3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                className={`p-2 rounded-[8px] cursor-pointer ${viewMode === "list" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"}`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </FilterBar>

          {err && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
                <Button size="sm" variant="secondary" onClick={load}>Retry</Button>
              </div>
            </Card>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No maintenance requests"
              text="All properties are in good shape. Tenant repair requests will appear here."
            />
          ) : viewMode === "board" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
              {BOARD_COLS.map((col) => {
                const items = filtered.filter((r) => r.col === col.id);
                return (
                  <div key={col.id} className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]/60 p-3 space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs font-bold uppercase text-[var(--lodale-ink)]">{col.label}</h3>
                      <Badge variant="neutral" className="tabular-nums">{items.length}</Badge>
                    </div>
                    <div className="space-y-2.5">
                      {items.map((r) => {
                        const urgent = String(r.priority).toLowerCase() === "urgent" || String(r.priority).toLowerCase() === "emergency";
                        return (
                          <Card
                            key={r.id}
                            padding="p-3.5"
                            onClick={() => openDrawer(r)}
                            className="cursor-pointer hover:border-[var(--lodale-primary)] space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-bold text-[var(--lodale-ink)]">{r.title}</p>
                              {urgent && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lodale-danger-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--lodale-danger)]">
                                  <AlertTriangle className="h-3 w-3" /> Urgent
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{r.unitLabel}</p>
                            <div className="flex items-center justify-between text-[11px]">
                              <Badge variant="neutral" className="capitalize">{r.category}</Badge>
                              <span className="text-[var(--lodale-ink-muted)]">{ageLabel(r.created_at)}</span>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Table
              data={filtered}
              onRowClick={openDrawer}
              columns={[
                { key: "title", label: "Title", sortable: true },
                { key: "unitLabel", label: "Unit" },
                { key: "category", label: "Category", render: (r) => <Badge variant="neutral" className="capitalize">{r.category}</Badge> },
                { key: "priority", label: "Priority", render: (r) => <StatusChip status={String(r.priority).toLowerCase() === "urgent" ? "overdue" : "neutral"} label={r.priority || "medium"} /> },
                { key: "status", label: "Status", render: (r) => <StatusChip status={r.col === "resolved" ? "paid" : "pending"} label={r.col.replace("_", " ")} /> },
              ]}
            />
          )}
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-ink-muted)]">Scheduled building services &amp; meter reminders</p>
            <PreviewTag />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recurring.map((svc) => (
              <Card key={svc.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-display font-bold text-base">{svc.title}</h4>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">{svc.property}</p>
                  </div>
                  <Badge variant="neutral" className="capitalize">{svc.category}</Badge>
                </div>
                <div className="text-xs text-[var(--lodale-ink-muted)] space-y-1">
                  <p>Cadence: <strong className="text-[var(--lodale-ink)]">{svc.cadence}</strong></p>
                  <p>Next due: <strong className="text-[var(--lodale-ink)]">{formatDate(svc.nextDue)}</strong></p>
                </div>
                <div className="pt-2 border-t border-[var(--lodale-border)] flex items-center justify-between">
                  <Switch
                    id={`pause-${svc.id}`}
                    checked={svc.paused}
                    onChange={(val) => handleTogglePause(svc, val)}
                    label={svc.paused ? "Paused" : "Active"}
                  />
                </div>
              </Card>
            ))}
          </div>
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
