import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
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
  PreviewTag,
  SkeletonTable,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import {
  listVerificationRequests,
  updateVerificationRequestStatus,
} from "../../services/mock/verificationStore";
import { recordAuditLog } from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

function isOver48Hours(iso) {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() > 48 * 3600000;
}

export default function AdminVerifications({ embedded = false }) {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("name_correction");
  const [cases, setCases] = useState([]);
  const [selected, setSelected] = useState(null);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoNote, setInfoNote] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const list = await listVerificationRequests();
      setCases(Array.isArray(list) ? list : []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load verification queue."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const buckets = useMemo(() => {
    return {
      lookup_failed: cases.filter((c) => c.type === "lookup_failed" && c.status !== "rejected"),
      name_correction: cases.filter((c) => c.type === "name_correction" && c.status !== "rejected"),
      alternative_id: cases.filter((c) => c.type === "alternative_id" && c.status !== "rejected"),
      rejected: cases.filter((c) => c.status === "rejected"),
    };
  }, [cases]);

  const visible = buckets[tab] || [];

  const handleDecision = async (item, status, note = "", auditLabel = "") => {
    await updateVerificationRequestStatus(item.id, status, note);
    recordAuditLog({
      action: auditLabel || `Verification ${status}`,
      target: `${item.requestedName || item.fullName || item.id}`,
      reason: note,
      before: { status: item.status },
      after: { status },
    });
    triggerToast(`Case marked ${status}.`, status === "approved" ? "success" : "info");
    setSelected(null);
    loadData();
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          title="Verifications"
          description="Review failed NIN lookups, name corrections, and foreign-resident alternative IDs."
          actions={<PreviewTag />}
        />
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "lookup_failed", label: "Lookup Failed", count: buckets.lookup_failed.length },
          { id: "name_correction", label: "Name Corrections", count: buckets.name_correction.length },
          { id: "alternative_id", label: "Alternative ID", count: buckets.alternative_id.length },
          { id: "rejected", label: "Rejected", count: buckets.rejected.length },
        ]}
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
        <SkeletonTable rows={5} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No cases in this queue"
          text="User-submitted verification issues and alternative IDs appear here."
        />
      ) : (
        <Table
          data={visible}
          onRowClick={(c) => setSelected(c)}
          columns={[
            {
              key: "user",
              label: "User",
              render: (c) => (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{c.requestedName || c.fullName || "Applicant"}</span>
                  {c.status === "pending" && isOver48Hours(c.createdAt) && (
                    <Badge variant="danger"><Clock className="h-3 w-3" /> &gt;48h</Badge>
                  )}
                </div>
              ),
            },
            { key: "role", label: "Role", render: (c) => <Badge variant="info" className="capitalize">{c.role || "tenant"}</Badge> },
            { key: "reason", label: "Reason / Document", render: (c) => c.reason || c.documentType || "Manual review" },
            { key: "attempts", label: "Attempts", numeric: true, render: (c) => c.attemptsUsed ?? 1 },
            { key: "createdAt", label: "Submitted", render: (c) => formatDate(c.createdAt) },
            {
              key: "status",
              label: "Status",
              render: (c) => (
                <StatusChip
                  status={c.status === "approved" ? "verified" : c.status === "rejected" ? "overdue" : "pending"}
                  label={c.status || "Pending"}
                />
              ),
            },
          ]}
          rowActions={(c) => (
            <Button size="sm" variant="ghost" onClick={() => setSelected(c)}>Review</Button>
          )}
        />
      )}

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Verification Case"
        description={`Role: ${selected?.role || "tenant"} · Submitted ${selected?.createdAt ? formatDate(selected.createdAt) : "—"}`}
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleDecision(selected, "approved", "Manually verified by admin", "Approve verification")}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setInfoOpen(true)}>
                <FileText className="h-3.5 w-3.5" /> Request More Info
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleDecision(selected, "retry_granted", "Granted 1 extra NIN lookup attempt", "Allow extra NIN lookup")}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Allow +1 Lookup
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleDecision(selected, "escalated", "Escalated to senior compliance", "Escalate verification")}
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Escalate
              </Button>
              <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4">
              {selected.ninLast4 && (
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--lodale-ink-muted)]">NIN (Last 4)</span>
                  <span className="font-mono">•••••••{selected.ninLast4}</span>
                </div>
              )}
              {selected.returnedName && (
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--lodale-ink-muted)]">NIN Service Returned</span>
                  <span className="font-medium">{selected.returnedName}</span>
                </div>
              )}
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">User Submitted Name</span>
                <span className="font-semibold">{selected.requestedName || selected.fullName || "—"}</span>
              </div>
              {selected.fileName && (
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--lodale-ink-muted)]">Uploaded ID</span>
                  <span className="font-mono text-xs">{selected.fileName}</span>
                </div>
              )}
            </div>
            {selected.reason && (
              <div className="rounded-[12px] bg-[var(--lodale-surface-muted)] p-3 text-xs">
                <strong>User note:</strong> {selected.reason}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        isOpen={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject Verification"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!selected || !rejectReason.trim()) {
                  triggerToast("Enter a reason the user will see.", "error");
                  return;
                }
                handleDecision(selected, "rejected", rejectReason.trim(), "Reject verification");
                setRejectOpen(false);
                setRejectReason("");
              }}
            >
              Reject Case
            </Button>
          </>
        }
      >
        <Input id="ver-rej-reason" label="Reason (shown to user)" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Blurry document or mismatch" />
      </Modal>

      <Modal
        isOpen={infoOpen}
        onClose={() => setInfoOpen(false)}
        title="Request More Information"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInfoOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!selected || !infoNote.trim()) return;
                handleDecision(selected, "info_requested", infoNote.trim(), "Request verification info");
                setInfoOpen(false);
                setInfoNote("");
              }}
            >
              Send Request
            </Button>
          </>
        }
      >
        <Input id="ver-info-note" label="Message to User" value={infoNote} onChange={(e) => setInfoNote(e.target.value)} placeholder="Please upload a clearer photo of your passport bio page" />
      </Modal>
    </div>
  );
}

