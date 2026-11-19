import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, EyeOff, FileText, Flag, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  formatDate,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  StatusChip,
  Table,
} from "../../components/ui";
import { listFlaggedReviews, moderateFlaggedReview } from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [selected, setSelected] = useState(null);
  const [noteModal, setNoteModal] = useState(null); // { rev, decision }
  const [note, setNote] = useState("");

  useEffect(() => {
    setReviews(listFlaggedReviews());
  }, []);

  const handleModerate = (rev, decision, reason = "") => {
    const next = moderateFlaggedReview(rev.id, decision, reason);
    setReviews(next);
    setSelected(null);
    setNoteModal(null);
    setNote("");
    triggerToast(`Review marked ${decision}.`, "info");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review Moderation"
        description="Inspect flagged reviews against lease records. Admins never edit a user's review text."
        actions={<PreviewTag />}
      />

      {reviews.length === 0 ? (
        <EmptyState icon={Flag} title="No flagged reviews" text="Flagged tenant and landlord reviews appear here." />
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
                <Badge variant={r.severity === "high" ? "danger" : "warning"} className="capitalize">
                  {r.severity}
                </Badge>
              ),
            },
            { key: "date", label: "Flagged", render: (r) => formatDate(r.date) },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <StatusChip
                  status={r.status === "kept" ? "verified" : r.status === "hidden" ? "overdue" : "pending"}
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
        title={`Flagged Review · ${selected?.targetName || ""}`}
        description={`Lease Proof: ${selected?.leaseRef || "—"}`}
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleModerate(selected, "kept", "Within guidelines")}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Keep
              </Button>
              <Button size="sm" variant="danger" onClick={() => setNoteModal({ rev: selected, decision: "hidden" })}>
                <EyeOff className="h-3.5 w-3.5" /> Hide
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setNoteModal({ rev: selected, decision: "evidence_requested" })}>
                <FileText className="h-3.5 w-3.5" /> Request Evidence
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleModerate(selected, "warned_author", "Policy warning sent")}>
                <AlertTriangle className="h-3.5 w-3.5" /> Warn author
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleModerate(selected, "escalated", "Escalated to safety lead")}>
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
            <Button onClick={() => noteModal && handleModerate(noteModal.rev, noteModal.decision, note)}>Confirm</Button>
          </>
        }
      >
        <Input id="rev-mod-note" label="Reason / Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Explain moderation action" />
      </Modal>
    </div>
  );
}

