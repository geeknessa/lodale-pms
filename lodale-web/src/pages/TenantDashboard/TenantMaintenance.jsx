import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Plus, RotateCcw, Send, Wrench } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  StatusChip,
  Table,
  Timeline,
} from "../../components/ui";
import { maintenanceService } from "../../services/maintenanceService";
import { leaseService } from "../../services/leaseService";
import { notificationService } from "../../services/notificationService";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

const CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Generator",
  "Borehole",
  "Roofing",
  "Security",
  "Appliances",
  "Structural",
  "Other",
];

function maintChip(status = "") {
  const s = String(status).toLowerCase();
  if (s === "closed") return { status: "verified", label: "Closed" };
  if (s === "resolved" || s === "completed") return { status: "verified", label: "Resolved" };
  if (s === "in_progress" || s === "assigned" || s === "acknowledged") return { status: "pending", label: s.replace("_", " ") };
  return { status: "info", label: "Open" };
}

function canReopenWithin7Days(req) {
  const s = String(req?.status || "").toLowerCase();
  if (s !== "resolved" && s !== "completed") return false;
  const ref = new Date(req.resolved_at || req.updated_at || req.created_at || Date.now()).getTime();
  return (Date.now() - ref) / 86400000 <= 7;
}

export default function TenantMaintenance() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState("");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // New request modal
  const [newOpen, setNewOpen] = useState(false);
  const [activeLeases, setActiveLeases] = useState([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [category, setCategory] = useState("Plumbing");
  const [urgency, setUrgency] = useState("normal");
  const [description, setDescription] = useState("");
  const [mediaFiles, setMediaFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [res, leasesRes] = await Promise.all([
        maintenanceService.getMyRequests(),
        leaseService.getMyLeases().catch(() => []),
      ]);
      setRequests(Array.isArray(res) ? res : res?.requests || []);
      const leaseList = (Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []).filter((l) =>
        ["active", "leased", "signed", "fully_signed", "ready_for_move_in"].includes(String(l.status || "").toLowerCase())
      );
      setActiveLeases(leaseList);
      if (leaseList.length > 0) {
        setSelectedPropertyId((prev) => prev || String(leaseList[0].property_id || ""));
      }
    } catch (e) {
      setErr(errorMessage(e, "Unable to load maintenance requests."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId || requests.length === 0) return;
    const matched = requests.find((r) => String(r.id) === String(openId));
    if (matched) {
      setSelected(matched);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("open");
      setSearchParams(nextParams, { replace: true });
    }
  }, [requests, searchParams, setSearchParams]);

  useEffect(() => {
    if (!selected) return;
    notificationService.markEntityRead("maintenance", selected.id);
    apiClient(`/maintenance/${selected.id}/comments`)
      .then((rows) => {
        setComments(
          (Array.isArray(rows) ? rows : []).map((c) => ({
            id: c.id,
            author: c.author_name || "User",
            text: c.body,
          }))
        );
      })
      .catch(() => setComments([]));
  }, [selected]);

  const statusCounts = useMemo(() => {
    const counts = { all: requests.length, open: 0, in_progress: 0, resolved: 0, closed: 0 };
    for (const r of requests) {
      const s = String(r.status || "pending").toLowerCase();
      if (s === "closed") counts.closed += 1;
      else if (s === "resolved" || s === "completed") counts.resolved += 1;
      else if (["in_progress", "assigned", "acknowledged"].includes(s)) counts.in_progress += 1;
      else counts.open += 1;
    }
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      const s = String(r.status || "pending").toLowerCase();
      if (statusFilter === "open" && !["pending", "open"].includes(s)) return false;
      if (statusFilter === "in_progress" && !["in_progress", "assigned", "acknowledged"].includes(s)) return false;
      if (statusFilter === "resolved" && !["resolved", "completed"].includes(s)) return false;
      if (statusFilter === "closed" && s !== "closed") return false;
      if (categoryFilter !== "all" && String(r.category || "").toLowerCase() !== categoryFilter.toLowerCase()) return false;
      if (q && !`${r.title || ""} ${r.category || ""} ${r.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requests, searchQuery, statusFilter, categoryFilter]);

  const handleMediaSelection = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) {
      setMediaFiles([]);
      return;
    }
    const oversized = files.find((f) => f.size > 15 * 1024 * 1024);
    if (oversized) {
      triggerToast(`"${oversized.name}" exceeds the 15MB attachment limit.`, "error");
      return;
    }
    Promise.all(
      files.slice(0, 5).map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                name: file.name,
                mime: file.type || "application/octet-stream",
                url: String(reader.result || ""),
              });
            reader.onerror = () => resolve({ name: file.name, mime: file.type || "", url: "" });
            reader.readAsDataURL(file);
          })
      )
    ).then((items) => setMediaFiles(items));
  };

  const handleCreate = async (e) => {
    e?.preventDefault?.();
    if (!description.trim()) {
      triggerToast("Describe the issue first.", "error");
      return;
    }
    const matchedLease =
      activeLeases.find((l) => String(l.property_id) === String(selectedPropertyId)) || activeLeases[0] || null;
    setSubmitting(true);
    try {
      await maintenanceService.createRequest({
        ...(matchedLease?.property_id ? { propertyId: matchedLease.property_id } : {}),
        ...(matchedLease?.unit_id ? { unitId: matchedLease.unit_id } : {}),
        title: `${category} issue`,
        category,
        priority: urgency === "normal" ? "medium" : urgency,
        urgency,
        description: description.trim(),
        attachments: mediaFiles,
      });
      triggerToast("Maintenance request submitted.", "success");
      setNewOpen(false);
      setDescription("");
      setMediaFiles([]);
      loadData();
    } catch (errCreate) {
      triggerToast(errorMessage(errCreate, "Unable to submit request."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResolved = async (req) => {
    try {
      await apiClient(`/maintenance/${req.id}/confirm`, { method: "POST" });
      triggerToast("Repair confirmed and closed.", "success");
      setSelected((s) => (s ? { ...s, status: "closed" } : null));
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to confirm resolution."), "error");
    }
  };

  const handleReopen = async (req) => {
    try {
      await apiClient(`/maintenance/${req.id}/reopen`, { method: "POST" });
      triggerToast("Request reopened.", "success");
      setSelected((s) => (s ? { ...s, status: "in_progress" } : null));
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to reopen request."), "error");
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selected || !commentText.trim()) return;
    try {
      const created = await apiClient(`/maintenance/${selected.id}/comments`, {
        method: "POST",
        body: { body: commentText.trim() },
      });
      setComments((prev) => [...prev, { id: created.id, author: "You", text: created.body }]);
      setCommentText("");
    } catch (errCmt) {
      triggerToast(errorMessage(errCmt, "Unable to post comment."), "error");
    }
  };

  const columns = [
    {
      key: "title",
      label: "Issue",
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--lodale-ink)]">{r.title || r.category || "Repair Request"}</p>
          <p className="text-xs text-[var(--lodale-ink-muted)] line-clamp-1">{r.description}</p>
        </div>
      ),
    },
    {
      key: "category",
      label: "Category",
      render: (r) => <span className="text-xs text-[var(--lodale-ink-muted)]">{r.category || "General"}</span>,
    },
    {
      key: "priority",
      label: "Urgency",
      render: (r) => {
        const urg = String(r.priority || r.urgency || "normal").toLowerCase();
        return (
          <Badge variant={urg === "urgent" || urg === "high" ? "danger" : "neutral"} className="capitalize">
            {urg}
          </Badge>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      render: (r) => {
        const chip = maintChip(r.status);
        return <StatusChip status={chip.status} label={chip.label} />;
      },
    },
    {
      key: "created_at",
      label: "Reported",
      render: (r) => <span className="text-xs text-[var(--lodale-ink-muted)]">{r.created_at ? formatDate(r.created_at) : "—"}</span>,
    },
    {
      key: "actions",
      label: "",
      align: "right",
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setSelected(r); }}>
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance"
        description="Report repairs, upload photos or video, and track resolution."
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" /> New Request
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: "all", label: `All (${statusCounts.all})` },
          { id: "open", label: `Open (${statusCounts.open})` },
          { id: "in_progress", label: `In Progress (${statusCounts.in_progress})` },
          { id: "resolved", label: `Resolved (${statusCounts.resolved})` },
          { id: "closed", label: `Closed (${statusCounts.closed})` },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setStatusFilter(chip.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${statusFilter === chip.id
              ? "bg-[var(--lodale-primary)] text-white border-[var(--lodale-primary)]"
              : "bg-[var(--lodale-surface)] text-[var(--lodale-ink-muted)] border-[var(--lodale-border)] hover:text-[var(--lodale-ink)]"
              }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <FilterBar
        search={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search maintenance requests..."
        filters={
          <Select
            id="mnt-filter-cat"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={[{ value: "all", label: "All categories" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
          />
        }
      />

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="space-y-4"><SkeletonCard /><SkeletonCard /></div>
      ) : filteredRequests.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No maintenance requests"
          text="Need something fixed? Submit a request with photos or video."
          action={<Button onClick={() => setNewOpen(true)}>New Request</Button>}
        />
      ) : (
        <Table
          columns={columns}
          data={filteredRequests}
          keyField="id"
          onRowClick={(r) => setSelected(r)}
        />
      )}

      {/* New Request Modal */}
      <Modal
        isOpen={newOpen}
        onClose={() => setNewOpen(false)}
        title="New Maintenance Request"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button loading={submitting} onClick={handleCreate}>Submit Request</Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {activeLeases.length > 1 ? (
            <Select
              id="mnt-prop"
              label="Property"
              value={selectedPropertyId}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              options={activeLeases.map((l) => ({
                value: String(l.property_id),
                label: l.property_title || "Active Rental",
              }))}
            />
          ) : activeLeases.length === 1 ? (
            <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--lodale-ink-muted)]">Property: </span>
              <span className="font-semibold text-[var(--lodale-ink)]">
                {activeLeases[0].property_title || "Active Tenancy"}
                {activeLeases[0].unit_name ? ` · ${activeLeases[0].unit_name}` : ""}
              </span>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Select
              id="mnt-cat"
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <Select
              id="mnt-urg"
              label="Urgency"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              options={[
                { value: "low", label: "Low" },
                { value: "normal", label: "Normal" },
                { value: "urgent", label: "Urgent" },
              ]}
            />
          </div>
          <Input id="mnt-desc" label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue and room location..." />
          <Input
            id="mnt-media"
            label="Photos or Video"
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={handleMediaSelection}
          />
          {mediaFiles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {mediaFiles.map((m, idx) => (
                <div key={idx} className="flex items-center gap-2 rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-2.5 py-1.5 text-xs">
                  {m.url && m.mime?.startsWith("image/") && (
                    <img src={m.url} alt={m.name} className="h-7 w-7 rounded object-cover" />
                  )}
                  <span className="truncate max-w-[160px] text-[var(--lodale-ink)]">{m.name}</span>
                </div>
              ))}
            </div>
          )}
        </form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || "Maintenance Request"}
        description={selected?.created_at ? `Submitted ${formatDate(selected.created_at)}` : undefined}
        footer={
          selected && (
            <div className="flex gap-2">
              {String(selected.status).toLowerCase() === "resolved" && (
                <Button onClick={() => handleConfirmResolved(selected)}>
                  <CheckCircle2 className="h-4 w-4" /> Confirm resolved
                </Button>
              )}
              {canReopenWithin7Days(selected) && (
                <Button variant="secondary" onClick={() => handleReopen(selected)}>
                  <RotateCcw className="h-4 w-4" /> Reopen
                </Button>
              )}
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <StatusChip status={maintChip(selected.status).status} label={maintChip(selected.status).label} />
            <p className="text-sm text-[var(--lodale-ink)]">{selected.description}</p>
            {Array.isArray(selected.attachments) && selected.attachments.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Attachments</h4>
                <div className="grid grid-cols-2 gap-2">
                  {selected.attachments.map((att, idx) => {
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

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">Status Timeline</h4>
              <Timeline
                items={[
                  { id: "open", title: "Submitted", time: selected.created_at ? formatDate(selected.created_at) : "—", status: "done" },
                  {
                    id: "prog",
                    title: "In Progress",
                    status: ["acknowledged", "assigned", "in_progress", "resolved", "completed", "closed"].includes(String(selected.status).toLowerCase()) ? "done" : "active",
                  },
                  {
                    id: "res",
                    title: "Resolved",
                    status: ["resolved", "completed", "closed"].includes(String(selected.status).toLowerCase()) ? "done" : "pending",
                  },
                ]}
              />
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--lodale-border)]">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Comments</h4>
              {comments.length === 0 ? (
                <p className="text-xs text-[var(--lodale-ink-muted)]">No comments yet.</p>
              ) : (
                <div className="space-y-2">
                  {comments.map((c) => (
                    <div key={c.id} className="rounded-[12px] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs">
                      <p className="font-semibold text-[var(--lodale-ink)]">{c.author}</p>
                      <p className="text-[var(--lodale-ink)] mt-0.5">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={handleAddComment} className="flex gap-2">
                <div className="flex-1">
                  <Input id="mnt-cmt" value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add a comment..." />
                </div>
                <Button type="submit" size="sm" aria-label="Post comment">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
