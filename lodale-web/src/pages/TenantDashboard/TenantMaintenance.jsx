import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, RotateCcw, Send, Wrench } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  StatusChip,
  Timeline,
} from "../../components/ui";
import { maintenanceService } from "../../services/maintenanceService";
import { addMaintenanceComment, getMaintenanceComments } from "../../services/mock/tenantMaintenanceMock";
import { triggerToast } from "../../context/ToastContext";

function maintChip(status = "") {
  const s = String(status).toLowerCase();
  if (s === "resolved" || s === "completed") return { status: "verified", label: "Resolved" };
  if (s === "in_progress" || s === "assigned") return { status: "pending", label: "In Progress" };
  return { status: "info", label: "Open" };
}

function canReopenWithin7Days(req) {
  const s = String(req?.status || "").toLowerCase();
  if (s !== "resolved" && s !== "completed") return false;
  const ref = new Date(req.resolved_at || req.updated_at || req.created_at || Date.now()).getTime();
  return (Date.now() - ref) / 86400000 <= 7;
}

export default function TenantMaintenance() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState("");

  // New request modal
  const [newOpen, setNewOpen] = useState(false);
  const [category, setCategory] = useState("Plumbing");
  const [urgency, setUrgency] = useState("normal");
  const [description, setDescription] = useState("");
  const [mediaNames, setMediaNames] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await maintenanceService.getMyRequests();
      setRequests(Array.isArray(res) ? res : res?.requests || []);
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
    if (selected) {
      setComments(getMaintenanceComments(selected.id));
    }
  }, [selected]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!description.trim()) {
      triggerToast("Describe the issue first.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await maintenanceService.createRequest({
        title: `${category} issue`,
        category,
        urgency,
        description: description.trim(),
        attachments: mediaNames,
      });
      triggerToast("Maintenance request submitted.", "success");
      setNewOpen(false);
      setDescription("");
      setMediaNames([]);
      loadData();
    } catch (errCreate) {
      triggerToast(errorMessage(errCreate, "Unable to submit request."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (req, nextStatus, label) => {
    try {
      await maintenanceService.updateRequestStatus(req.id, { status: nextStatus });
      triggerToast(label, "success");
      setSelected((s) => (s ? { ...s, status: nextStatus } : null));
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to update request status."), "error");
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selected || !commentText.trim()) return;
    const next = await addMaintenanceComment(selected.id, commentText.trim());
    setComments(next);
    setCommentText("");
  };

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
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No maintenance requests"
          text="Need something fixed? Submit a request with photos or video."
          action={<Button onClick={() => setNewOpen(true)}>New Request</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((r) => {
            const chip = maintChip(r.status);
            return (
              <Card
                key={r.id}
                className="cursor-pointer hover:border-[var(--lodale-primary)] transition-colors"
              >
                <CardContent className="space-y-2" onClick={() => setSelected(r)}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">{r.title || r.category || "Repair Request"}</h3>
                    <StatusChip status={chip.status} label={chip.label} />
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)] line-clamp-2">{r.description}</p>
                  <div className="flex items-center justify-between pt-2 text-xs text-[var(--lodale-ink-muted)]">
                    <Badge variant={String(r.urgency).toLowerCase() === "urgent" ? "danger" : "neutral"}>
                      {r.urgency || "Normal"}
                    </Badge>
                    <span>{r.created_at ? formatDate(r.created_at) : "—"}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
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
          <div className="grid grid-cols-2 gap-3">
            <Select
              id="mnt-cat"
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: "Plumbing", label: "Plumbing" },
                { value: "Electrical", label: "Electrical" },
                { value: "Appliances", label: "Appliances" },
                { value: "Structural", label: "Structural" },
                { value: "Other", label: "Other" },
              ]}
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
            onChange={(e) => setMediaNames(Array.from(e.target.files || []).map((f) => f.name))}
          />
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
              {String(selected.status).toLowerCase() !== "resolved" && (
                <Button onClick={() => handleStatusChange(selected, "resolved", "Marked as resolved.")}>
                  <CheckCircle2 className="h-4 w-4" /> Confirm resolved
                </Button>
              )}
              {canReopenWithin7Days(selected) && (
                <Button variant="secondary" onClick={() => handleStatusChange(selected, "open", "Request reopened.")}>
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

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">Status Timeline</h4>
              <Timeline
                items={[
                  { id: "open", title: "Submitted", time: selected.created_at ? formatDate(selected.created_at) : "—", status: "done" },
                  {
                    id: "prog",
                    title: "In Progress",
                    status: ["in_progress", "assigned", "resolved", "completed"].includes(String(selected.status).toLowerCase()) ? "done" : "active",
                  },
                  {
                    id: "res",
                    title: "Resolved",
                    status: ["resolved", "completed"].includes(String(selected.status).toLowerCase()) ? "done" : "pending",
                  },
                ]}
              />
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--lodale-border)]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Comments</h4>
                <PreviewTag />
              </div>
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

