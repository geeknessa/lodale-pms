import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, CheckCircle2, ClipboardList, Columns3, List, MessageSquare, ShieldCheck, Star } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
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
  StatusChip,
  Table,
} from "../../../components/ui";
import { applicationService } from "../../../services/applicationService";
import { ratingService } from "../../../services/ratingService";
import { chatService } from "../../../services/chatService";
import { inspectionService } from "../../../services/inspectionService";
import { requestGuarantorConfirmation } from "../../../services/mock/guarantorMock";
import { usePermissions } from "../../../hooks/usePermissions";
import { triggerToast } from "../../../context/ToastContext";

const COLUMNS = [
  { id: "pending", label: "New" },
  { id: "under_review", label: "Under Review" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
];

function normalizeStage(status = "") {
  const s = String(status).toLowerCase();
  if (s === "under_review" || s === "info_requested") return "under_review";
  if (s === "shortlisted") return "shortlisted";
  if (s === "approved" || s === "accepted") return "approved";
  if (s === "rejected" || s === "declined") return "rejected";
  return "pending";
}

function stageChip(stage) {
  if (stage === "approved") return "paid";
  if (stage === "rejected") return "overdue";
  if (stage === "shortlisted") return "info";
  return "pending";
}

export default function LandlordApplications({ managerMode = false } = {}) {
  const { hasPerm } = usePermissions();
  const canDecide = !managerMode || hasPerm("decide_applications");
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [apps, setApps] = useState([]);
  const [viewMode, setViewMode] = useState("pipeline");
  const [search, setSearch] = useState("");
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [activeApp, setActiveApp] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [viewingDate, setViewingDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await applicationService.getLandlordApplications();
      setApps(Array.isArray(res) ? res : res?.applications || []);
    } catch (e) {
      setErr(errorMessage(e, "Failed to load applications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps
      .map((a) => ({
        ...a,
        stage: normalizeStage(a.status),
        applicantName:
          a.tenant_name ||
          [a.first_name, a.last_name].filter(Boolean).join(" ") ||
          a.tenant?.first_name ||
          "Applicant",
        unitLabel: [a.property_title || a.property?.title || "Property", a.unit_name].filter(Boolean).join(" · "),
      }))
      .filter((a) => (!q ? true : `${a.applicantName} ${a.unitLabel}`.toLowerCase().includes(q)));
  }, [apps, search]);

  const openDrawer = async (app) => {
    setActiveApp(app);
    setViewingDate("");
    const tid = app.tenant_id || app.tenantId;
    if (tid) {
      const rev = await ratingService.getTenantReviews(tid, app.email || app.tenant_email).catch(() => []);
      setReviews(Array.isArray(rev) ? rev : rev?.ratings || []);
    } else {
      setReviews([]);
    }
  };

  const updateStage = async (app, nextStatus, reason) => {
    setSubmitting(true);
    try {
      await applicationService.updateStatus(app.id, nextStatus, reason);
      setApps((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: nextStatus } : a)));
      if (activeApp?.id === app.id) setActiveApp((prev) => ({ ...prev, status: nextStatus, stage: normalizeStage(nextStatus) }));
      triggerToast(`Application updated to ${nextStatus}.`, "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not update application status."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        triggerToast("You can compare up to 3 applicants at once.", "warning");
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleGuarantorConfirm = async (app) => {
    try {
      await requestGuarantorConfirmation({
        applicationId: app.id,
        guarantorName: app.guarantor_name,
        guarantorEmail: app.guarantor_email,
        guarantorPhone: app.guarantor_phone,
      });
      triggerToast("Guarantor confirmation request sent.", "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not send guarantor request."), "error");
    }
  };

  const handleScheduleViewing = async (app) => {
    if (!viewingDate) {
      triggerToast("Choose a viewing date first.", "warning");
      return;
    }
    try {
      await inspectionService.saveInspection(app.id, { date: viewingDate, time: "11:00", property_id: app.property_id, tenant_id: app.tenant_id });
      triggerToast("Viewing scheduled.", "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not schedule viewing."), "error");
    }
  };

  const handleMessageApplicant = async (app) => {
    const tid = app.tenant_id || app.tenantId;
    if (tid) {
      await chatService.sendMessage(tid, `Hello ${app.applicantName}, regarding your application for ${app.unitLabel}.`, app.property_id).catch(() => { });
    }
    navigate("/dashboard/landlord/chat");
  };

  const comparedApps = filtered.filter((a) => compareIds.includes(a.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Review rental applicants, compare candidates, and manage your leasing pipeline."
        actions={
          compareIds.length >= 2 && (
            <Button onClick={() => setCompareOpen(true)}>
              Compare ({compareIds.length})
            </Button>
          )
        }
      />

      <FilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Search applicants or properties...">
        <div className="inline-flex rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("pipeline")}
            aria-label="Pipeline view"
            className={`p-2 rounded-[8px] cursor-pointer ${viewMode === "pipeline" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"}`}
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
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No applications yet"
          text="When tenants apply to your live properties, they will appear in this pipeline."
          action={<Button onClick={() => navigate("/dashboard/landlord/properties")}>View Properties</Button>}
        />
      ) : viewMode === "pipeline" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {COLUMNS.map((col) => {
            const colItems = filtered.filter((a) => a.stage === col.id);
            return (
              <div key={col.id} className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]/60 p-3 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--lodale-ink)]">{col.label}</h3>
                  <Badge variant="neutral" className="tabular-nums">{colItems.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {colItems.map((app) => (
                    <Card
                      key={app.id}
                      padding="p-3.5"
                      className="cursor-pointer hover:border-[var(--lodale-primary)] transition-colors space-y-2.5"
                      onClick={() => openDrawer(app)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[var(--lodale-ink)]">{app.applicantName}</p>
                          <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{app.unitLabel}</p>
                        </div>
                        <div onClick={(e) => e.stopPropagation()}>
                          <Checkbox id={`cmp-${app.id}`} checked={compareIds.includes(app.id)} onChange={() => toggleCompare(app.id)} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--lodale-ink-muted)]">
                        <span>{formatDate(app.created_at)}</span>
                        <Badge variant="verified">New · ID Verified</Badge>
                      </div>
                      <div onClick={(e) => e.stopPropagation()}>
                        <Select
                          id={`move-${app.id}`}
                          value={app.stage}
                          onChange={(e) => updateStage(app, e.target.value)}
                          options={COLUMNS.map((c) => ({ value: c.id, label: `Move: ${c.label}` }))}
                        />
                      </div>
                    </Card>
                  ))}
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
            {
              key: "compare",
              label: "Compare",
              render: (a) => (
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox id={`cmp-t-${a.id}`} checked={compareIds.includes(a.id)} onChange={() => toggleCompare(a.id)} />
                </div>
              ),
            },
            { key: "applicantName", label: "Applicant", sortable: true },
            { key: "unitLabel", label: "Unit" },
            { key: "created_at", label: "Date", render: (a) => formatDate(a.created_at) },
            { key: "stage", label: "Status", render: (a) => <StatusChip status={stageChip(a.stage)} label={a.stage.replace("_", " ")} /> },
          ]}
          rowActions={(a) => (
            <div className="inline-flex gap-1">
              {canDecide ? (
                <Button size="sm" variant="secondary" onClick={() => updateStage(a, "approved")}>Approve</Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => { triggerToast("Recommended to landlord for approval.", "success"); }}>Recommend</Button>
              )}
              <Button size="sm" variant="danger" onClick={() => { setActiveApp(a); setRejectOpen(true); }}>Reject</Button>
            </div>
          )}
        />
      )}

      {/* Applicant Detail Drawer */}
      <Drawer
        isOpen={Boolean(activeApp)}
        onClose={() => setActiveApp(null)}
        title={activeApp?.applicantName || "Applicant"}
        description={activeApp?.unitLabel}
      >
        {activeApp && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between">
              <StatusChip status={stageChip(activeApp.stage)} label={activeApp.stage.replace("_", " ")} />
              <Badge variant="verified"><ShieldCheck className="h-3.5 w-3.5" /> New · ID Verified</Badge>
            </div>

            <Card padding="p-4" className="space-y-2">
              <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Employment & Income</p>
              <p>Occupation: {activeApp.occupation || activeApp.tenant?.occupation || "Not provided"}</p>
              <p>Monthly Income: {activeApp.monthly_income ? formatNaira(activeApp.monthly_income) : "Not provided"}</p>
              <p>Desired Move-in: {formatDate(activeApp.preferred_move_in_date)}</p>
            </Card>

            <Card padding="p-4" className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Guarantor</p>
                <PreviewTag />
              </div>
              <p>{activeApp.guarantor_name || "No guarantor provided"}</p>
              <Button size="sm" variant="secondary" onClick={() => handleGuarantorConfirm(activeApp)}>
                Request guarantor confirmation
              </Button>
            </Card>

            <Card padding="p-4" className="space-y-2">
              <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Message & Documents</p>
              <p className="text-[var(--lodale-ink-muted)]">{activeApp.notes || "No cover note included."}</p>
            </Card>

            <Card padding="p-4" className="space-y-2">
              <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Trust Summary & Reviews (Free)</p>
              {reviews.length === 0 ? (
                <p className="text-xs text-[var(--lodale-ink-muted)]">No prior landlord reviews yet.</p>
              ) : (
                reviews.map((r, i) => (
                  <div key={r.id || i} className="border-t border-[var(--lodale-border)] pt-2">
                    <p className="text-xs font-bold flex items-center gap-1"><Star className="h-3.5 w-3.5" /> {r.rating}/5</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">{r.comment}</p>
                  </div>
                ))
              )}
            </Card>

            <div className="space-y-2">
              <Input id="view-date" label="Schedule Viewing Date" type="date" value={viewingDate} onChange={(e) => setViewingDate(e.target.value)} />
              <Button size="sm" variant="secondary" onClick={() => handleScheduleViewing(activeApp)}>
                <Calendar className="h-4 w-4" /><span>Schedule viewing</span>
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[var(--lodale-border)]">
              {canDecide ? (
                <Button size="sm" onClick={() => updateStage(activeApp, "approved")} loading={submitting}>
                  <CheckCircle2 className="h-4 w-4" /><span>Approve</span>
                </Button>
              ) : (
                <Button size="sm" onClick={() => triggerToast("Recommended to landlord for approval.", "success")}>
                  <CheckCircle2 className="h-4 w-4" /><span>Recommend</span>
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => updateStage(activeApp, "shortlisted")} loading={submitting}>Shortlist</Button>
              <Button size="sm" variant="secondary" onClick={() => updateStage(activeApp, "under_review")} loading={submitting}>Request more info</Button>
              <Button size="sm" variant="ghost" onClick={() => handleMessageApplicant(activeApp)}>
                <MessageSquare className="h-4 w-4" /><span>Message</span>
              </Button>
              <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>Reject</Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Decline Application"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              loading={submitting}
              onClick={async () => {
                if (activeApp) await updateStage(activeApp, "rejected", rejectReason);
                setRejectOpen(false);
                setRejectReason("");
              }}
            >
              Confirm Reject
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRejectReason("Thank you for your interest. Unfortunately, we have selected another applicant for this unit.")}
          >
            Insert courteous template
          </Button>
          <Input id="rej-reason" label="Reason" multiline rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
        </div>
      </Modal>

      {/* Compare Modal (up to 3) */}
      <Modal isOpen={compareOpen} onClose={() => setCompareOpen(false)} title="Compare Applicants" size="xl">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {comparedApps.map((a) => (
            <Card key={a.id} padding="p-4" className="space-y-2 text-sm">
              <h4 className="font-display font-bold text-base">{a.applicantName}</h4>
              <p className="text-xs text-[var(--lodale-ink-muted)]">{a.unitLabel}</p>
              <p>Income: {a.monthly_income ? formatNaira(a.monthly_income) : "—"}</p>
              <p>Occupation: {a.occupation || "—"}</p>
              <p>Move-in: {formatDate(a.preferred_move_in_date)}</p>
              <StatusChip status={stageChip(a.stage)} label={a.stage} />
            </Card>
          ))}
        </div>
      </Modal>
    </div>
  );
}
