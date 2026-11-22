import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, EyeOff, FileText, Flag, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  Modal,
  PageHeader,
  SkeletonTable,
  StatusChip,
  Table,
} from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [noteModal, setNoteModal] = useState(null); // { rev, action }
  const [note, setNote] = useState("");

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const rows = await apiClient("/admin/reviews");
      const mapped = (Array.isArray(rows) ? rows : []).map((r) => ({
        id: r.id,
        targetName: r.property_title || r.ratee_name || r.ratee_id || "User Review",
        author: r.rater_name || r.rater_id || "User",
        reporter: r.flagged_by || (r.flagged_at ? "Flagged by participant" : "—"),
        reason: r.flag_reason || r.moderation_note || "—",
        severity: r.flagged_at ? "high" : "low",
        date: r.flagged_at || r.created_at,
        rating: r.rating,
        text: r.comment || "",
        leaseRef: r.lease_id || "—",
        status: r.is_hidden ? "hidden" : r.moderation_action || (r.flagged_at ? "pending" : "published"),
      }));
      setReviews(mapped);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load reviews."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleModerate = async (rev, action, reason = "") => {
    setBusy(true);
    try {
      await apiClient(`/admin/reviews/${rev.id}`, {
        method: "PATCH",
        body: { action, reason: reason || undefined },
      });
      setSelected(null);
      setNoteModal(null);
      setNote("");
      triggerToast(`Review moderation action "${action.replace("_", " ")}" saved.`, "info");
      await loadReviews();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to moderate review."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review Moderation"
        description="Inspect flagged reviews against lease records. Admins never edit a user's review text."
      />

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadReviews}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <SkeletonTable rows={5} />
      ) : reviews.length === 0 ? (
        <EmptyState icon={Flag} title="No reviews to moderate" text="Flagged tenant and landlord reviews appear here." />
      ) : (
        <Table
          data={reviews}
          onRowClick={(r) => setSelected(r)}
          columns={[
            { key: "targetName", label: "Property / Subject", sortable: true },
            { key: "reporter", label: "Reporter" },
            { key: "reason", label: "Reason" },
            {
              key: "severity",
              label: "Severity",
              render: (r) => (
                <Badge variant={r.severity === "high" ? "danger" : "neutral"} className="capitalize">
                  {r.severity}
                </Badge>
              ),
            },
            { key: "date", label: "Date", render: (r) => formatDate(r.date) },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <StatusChip
                  status={r.status === "keep" || r.status === "published" ? "verified" : r.status === "hidden" ? "overdue" : "pending"}
                  label={r.status}
                />
              ),
            },
          ]}
          rowActions={(r) => <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>Inspect</Button>}
        />
      )}

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Review · ${selected?.targetName || ""}`}
        description={`Lease Ref: ${selected?.leaseRef || "—"}`}
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" loading={busy} onClick={() => handleModerate(selected, "keep", "Within guidelines")}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Keep
              </Button>
              <Button size="sm" variant="danger" loading={busy} onClick={() => setNoteModal({ rev: selected, action: "hide" })}>
                <EyeOff className="h-3.5 w-3.5" /> Hide
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => setNoteModal({ rev: selected, action: "request_evidence" })}>
                <FileText className="h-3.5 w-3.5" /> Request Evidence
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => handleModerate(selected, "warn_author", "Policy warning sent")}>
                <AlertTriangle className="h-3.5 w-3.5" /> Warn author
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => handleModerate(selected, "escalate", "Escalated to safety lead")}>
                <ShieldAlert className="h-3.5 w-3.5" /> Escalate
              </Button>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2">
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Author: <strong>{selected.author}</strong> · Rating: <strong>{selected.rating}/5</strong>
              </p>
              <p className="text-sm text-[var(--lodale-ink)]">{selected.text}</p>
            </div>
            <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4">
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Reported by</span>
                <span>{selected.reporter}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Report reason</span>
                <span className="text-right">{selected.reason}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Lease proof</span>
                <span className="font-mono text-xs">{selected.leaseRef}</span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        isOpen={Boolean(noteModal)}
        onClose={() => setNoteModal(null)}
        title="Moderation Note"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNoteModal(null)}>Cancel</Button>
            <Button loading={busy} onClick={() => noteModal && handleModerate(noteModal.rev, noteModal.action, note)}>Confirm</Button>
          </>
        }
      >
        <Input id="rev-mod-note" label="Reason / Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Explain moderation action" />
      </Modal>
    </div>
  );
}
