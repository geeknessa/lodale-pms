import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Calendar, CheckCircle2, ClipboardList, MessageSquare, ShieldCheck, Star } from "lucide-react";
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
  MediaPreviewModal,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  StatusChip,
  Table,
} from "../../../components/ui";
import { applicationService } from "../../../services/applicationService";
import { ratingService } from "../../../services/ratingService";
import { chatService } from "../../../services/chatService";
import { inspectionService } from "../../../services/inspectionService";
import { apiClient } from "../../../lib/apiClient";
import { usePermissions } from "../../../hooks/usePermissions";
import LeaseBuilderModal from "../../../components/LeaseBuilderModal";
import ApplicationTimeline from "../../../components/applications/ApplicationTimeline";
import NextStepCard from "../../../components/applications/NextStepCard";
import { triggerToast } from "../../../context/ToastContext";

const COLUMNS = [
  { id: "pending", label: "New" },
  { id: "under_review", label: "Under Review" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "approved", label: "Offer / Lease" },
  { id: "rejected", label: "Closed" },
];

function normalizeStage(status = "") {
  const s = String(status).toLowerCase();
  if (s === "under_review" || s === "info_requested") return "under_review";
  if (s === "shortlisted") return "shortlisted";
  if (["approved", "offer_sent", "offer_accepted", "lease_in_progress", "awaiting_move_in_payment", "ready_for_move_in", "active", "accepted", "leased"].includes(s)) {
    return "approved";
  }
  if (["rejected", "declined", "withdrawn", "offer_expired", "closed_unit_let"].includes(s)) return "rejected";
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
  const canDecide = !managerMode || hasPerm("approve_applications") || hasPerm("decide_applications");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [apps, setApps] = useState([]);
  const [viewings, setViewings] = useState([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [leaseApp, setLeaseApp] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [activeApp, setActiveApp] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [infoNote, setInfoNote] = useState("");
  const [infoItems, setInfoItems] = useState(["Recent bank statement"]);
  const [noteInput, setNoteInput] = useState("");
  const [viewingDate, setViewingDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [res, vList] = await Promise.all([
        applicationService.getLandlordApplications(),
        applicationService.getViewings().catch(() => []),
      ]);
      setApps(Array.isArray(res) ? res : res?.applications || []);
      setViewings(Array.isArray(vList) ? vList : []);
    } catch (e) {
      setErr(errorMessage(e, "Failed to load applications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const normalizedApps = useMemo(
    () =>
      apps.map((a) => {
        const form = a.form && typeof a.form === "object" ? a.form : {};
        const applicantName =
          a.tenant_name ||
          a.tenant?.name ||
          [a.first_name || a.tenant_first_name || a.tenant?.firstName, a.last_name || a.tenant_last_name || a.tenant?.lastName]
            .filter(Boolean)
            .join(" ") ||
          "Applicant";
        const propertyTitle = a.property_title || a.propertyTitle || a.property?.title || "Property";
        const occupation = a.occupation || a.tenant?.occupation || form.occupation || "";
        const employerName = a.employer_name || a.tenant?.employerName || form.employerName || "";
        const monthlyIncome = Number(a.monthly_income ?? a.tenant?.monthlyIncome ?? form.monthlyIncome ?? 0) || 0;
        const moveInDate = a.preferred_move_in_date || a.tenant?.preferredMoveInDate || form.moveInDate || "";
        const guarantorName = a.guarantor_name || a.tenant?.guarantorName || form.guarantorName || "";
        const guarantorPhone = a.guarantor_phone || a.tenant?.guarantorPhone || form.guarantorPhone || "";
        const guarantorEmail = a.guarantor_email || a.tenant?.guarantorEmail || form.guarantorEmail || "";
        const guarantorRelationship = a.guarantor_relationship || a.tenant?.guarantorRelationship || form.guarantorRelationship || "";
        return {
          ...a,
          stage: normalizeStage(a.status),
          applicantName,
          propertyTitle,
          unitLabel: [propertyTitle, a.unit_name || form.unitName].filter(Boolean).join(" · "),
          occupation,
          employer_name: employerName,
          monthly_income: monthlyIncome,
          preferred_move_in_date: moveInDate,
          guarantor_name: guarantorName,
          guarantor_phone: guarantorPhone,
          guarantor_email: guarantorEmail,
          guarantor_relationship: guarantorRelationship,
          notes: a.notes || form.notes || "",
          idDocName: form.idDocName || "",
          idDocUrl: form.idDocUrl || "",
          incomeDocName: form.incomeDocName || "",
          incomeDocUrl: form.incomeDocUrl || "",
        };
      }),
    [apps]
  );

  const openId = searchParams.get("open");
  useEffect(() => {
    if (!openId || normalizedApps.length === 0) return;
    const match = normalizedApps.find((a) => String(a.id) === String(openId));
    if (match && activeApp?.id !== match.id) {
      setActiveApp(match);
    }
  }, [openId, normalizedApps, activeApp?.id]);

  const propertyOptions = useMemo(() => {
    const names = [...new Set(normalizedApps.map((a) => a.propertyTitle).filter(Boolean))];
    return [{ value: "all", label: "All Properties" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [normalizedApps]);

  const stageCounts = useMemo(() => {
    const map = { all: normalizedApps.length, pending: 0, under_review: 0, shortlisted: 0, approved: 0, rejected: 0 };
    for (const a of normalizedApps) {
      map[a.stage] = (map[a.stage] || 0) + 1;
    }
    return map;
  }, [normalizedApps]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedApps.filter((a) => {
      if (stageFilter !== "all" && a.stage !== stageFilter) return false;
      if (propertyFilter !== "all" && a.propertyTitle !== propertyFilter) return false;
      if (q && !`${a.applicantName} ${a.unitLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [normalizedApps, stageFilter, propertyFilter, search]);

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

  const updateStage = async (app, nextStatus, reason, extra = {}) => {
    setSubmitting(true);
    try {
      const updated = await applicationService.updateStatus(app.id, nextStatus, reason, extra);
      const finalStatus = updated?.status || nextStatus;
      setApps((prev) => prev.map((a) => (a.id === app.id ? { ...a, ...updated, status: finalStatus } : a)));
      if (activeApp?.id === app.id) {
        setActiveApp((prev) => ({ ...prev, ...updated, status: finalStatus, stage: normalizeStage(finalStatus) }));
      }
      triggerToast(`Application updated to ${finalStatus.replace(/_/g, " ")}.`, "success");
      if (nextStatus === "approved") {
        setLeaseApp({ ...app, ...updated, status: finalStatus });
      }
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
      await apiClient(`/applications/${app.id}/guarantor-confirmation`, {
        method: "POST",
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

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search applicants or units..."
        activeCount={(search ? 1 : 0) + (propertyFilter !== "all" ? 1 : 0) + (stageFilter !== "all" ? 1 : 0)}
        onClear={() => {
          setSearch("");
          setPropertyFilter("all");
          setStageFilter("all");
        }}
      >
        <div className="w-full md:w-48">
          <Select
            id="app-prop-filter"
            label="Property"
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            options={propertyOptions}
          />
        </div>
      </FilterBar>

      <div className="flex flex-wrap items-center gap-2">
        {[{ id: "all", label: "All" }, ...COLUMNS].map((chip) => {
          const active = stageFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStageFilter(chip.id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer ${active
                ? "border-[var(--lodale-primary)] bg-[var(--lodale-primary)] text-white"
                : "border-[var(--lodale-border)] bg-[var(--lodale-surface)] text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
                }`}
            >
              <span>{chip.label}</span>
              <span className={`tabular-nums ${active ? "text-white/85" : "text-[var(--lodale-ink-muted)]"}`}>
                ({stageCounts[chip.id] || 0})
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
          icon={ClipboardList}
          title="No matching applications"
          text="When tenants apply to your live properties, they will appear here."
          action={<Button onClick={() => navigate("/dashboard/landlord/properties")}>View Properties</Button>}
        />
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
            { key: "unitLabel", label: "Property / Unit" },
            { key: "created_at", label: "Date", render: (a) => formatDate(a.created_at) },
            { key: "stage", label: "Status", render: (a) => <StatusChip status={stageChip(a.stage)} label={a.stage.replace("_", " ")} /> },
          ]}
          rowActions={(a) => (
            <div className="inline-flex gap-1">
              {a.stage === "approved" ? (
                <Button size="sm" variant="primary" onClick={() => setLeaseApp(a)}>Create Lease</Button>
              ) : canDecide ? (
                <Button size="sm" variant="secondary" onClick={() => updateStage(a, "approved")}>Approve</Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await applicationService.recommend(a.id, "Recommended for approval").catch(() => { });
                    triggerToast("Recommended to landlord for approval.", "success");
                  }}
                >
                  Recommend
                </Button>
              )}
              {canDecide && (
                <Button size="sm" variant="danger" onClick={() => { setActiveApp(a); setRejectOpen(true); }}>Reject</Button>
              )}
            </div>
          )}
        />
      )}

      {compareIds.length >= 2 && (
        <div className="sticky bottom-4 z-30 flex items-center justify-between rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-4 py-3 shadow-[var(--shadow-lg)]">
          <span className="text-sm font-medium text-[var(--lodale-ink)]">
            {compareIds.length} applicants selected for comparison
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>Clear</Button>
            <Button size="sm" onClick={() => setCompareOpen(true)}>Compare ({compareIds.length})</Button>
          </div>
        </div>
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
              <p>Occupation: {activeApp.occupation || "Not provided"}</p>
              {activeApp.employer_name && <p>Employer: {activeApp.employer_name}</p>}
              <p>Monthly Income: {activeApp.monthly_income ? formatNaira(activeApp.monthly_income) : "Not provided"}</p>
              <p>Desired Move-in: {activeApp.preferred_move_in_date ? formatDate(activeApp.preferred_move_in_date) : "—"}</p>
            </Card>

            <Card padding="p-4" className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Guarantor</p>
              </div>
              {activeApp.guarantor_name ? (
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--lodale-ink)]">
                    {activeApp.guarantor_name}
                    {activeApp.guarantor_relationship ? ` (${activeApp.guarantor_relationship})` : ""}
                  </p>
                  {activeApp.guarantor_phone && (
                    <p className="text-xs text-[var(--lodale-ink-muted)]">Phone: {activeApp.guarantor_phone}</p>
                  )}
                  {activeApp.guarantor_email && (
                    <p className="text-xs text-[var(--lodale-ink-muted)]">Email: {activeApp.guarantor_email}</p>
                  )}
                </div>
              ) : (
                <p>No guarantor provided</p>
              )}
              <Button size="sm" variant="secondary" onClick={() => handleGuarantorConfirm(activeApp)}>
                Request guarantor confirmation
              </Button>
            </Card>

            <Card padding="p-4" className="space-y-3">
              <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Message & Documents</p>
              <p className="text-[var(--lodale-ink-muted)]">{activeApp.notes || "No cover note included."}</p>
              {(activeApp.idDocName || activeApp.idDocUrl || activeApp.incomeDocName || activeApp.incomeDocUrl) && (
                <div className="pt-2 border-t border-[var(--lodale-border)] space-y-2.5 text-xs">
                  {[
                    { label: "Government ID", name: activeApp.idDocName, url: activeApp.idDocUrl },
                    { label: "Proof of Employment / Income", name: activeApp.incomeDocName, url: activeApp.incomeDocUrl },
                  ]
                    .filter((d) => d.name || d.url)
                    .map((doc) => {
                      const isImg =
                        typeof doc.url === "string" &&
                        (doc.url.toLowerCase().startsWith("data:image/") || /\.(png|jpe?g|webp|gif|jfif)(\?.*)?$/i.test(doc.url));
                      return (
                        <div key={doc.label} className="space-y-1.5">
                          <p className="font-semibold text-[var(--lodale-ink)]">{doc.label}</p>
                          {isImg && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewMedia({
                                  title: doc.name || doc.label,
                                  subtitle: `Applicant: ${activeApp.applicantName}`,
                                  url: doc.url,
                                  kind: "image",
                                })
                              }
                              className="block w-full overflow-hidden rounded-[10px] border border-[var(--lodale-border)] bg-white cursor-pointer"
                            >
                              <img src={doc.url} alt={doc.name || doc.label} className="max-h-40 w-full object-contain" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                title: doc.name || doc.label,
                                subtitle: `Applicant: ${activeApp.applicantName}`,
                                url: doc.url,
                                kind: isImg ? "image" : undefined,
                                meta: [
                                  { label: "Document Type", value: doc.label },
                                  { label: "File Name", value: doc.name || "Uploaded file" },
                                  { label: "Status", value: doc.url ? "Attached" : "Filename recorded only (re-upload needed for preview)" },
                                ],
                              })
                            }
                            className="flex w-full items-center justify-between rounded-[10px] bg-[var(--lodale-surface-muted)] px-3 py-2 text-left hover:bg-[var(--lodale-border)]/40 transition-colors cursor-pointer"
                          >
                            <span className="truncate font-medium text-[var(--lodale-ink)]">{doc.name || doc.label}</span>
                            <span className="font-semibold text-[var(--lodale-primary)] shrink-0 ml-2">
                              {doc.url ? "View" : "Details"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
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

            <NextStepCard application={activeApp} role={managerMode ? "manager" : "landlord"} />
            <ApplicationTimeline application={activeApp} />

            <div className="space-y-2">
              <Input id="view-date" label="Schedule Viewing Date" type="date" value={viewingDate} onChange={(e) => setViewingDate(e.target.value)} />
              <Button size="sm" variant="secondary" onClick={() => handleScheduleViewing(activeApp)}>
                <Calendar className="h-4 w-4" /><span>Schedule viewing</span>
              </Button>
            </div>

            {viewings.filter((v) => String(v.application_id) === String(activeApp.id) || (String(v.property_id) === String(activeApp.property_id) && String(v.tenant_id) === String(activeApp.tenant_id))).map((v) => (
              <Card key={v.id} padding="p-4" className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Viewing Request</p>
                  <Badge variant={v.status === "confirmed" ? "verified" : "neutral"}>{v.status}</Badge>
                </div>
                {v.confirmed_slot ? (
                  <p className="text-xs">Confirmed slot: <strong>{v.confirmed_slot}</strong></p>
                ) : (
                  <div className="space-y-1.5">
                    {(v.slots || []).map((slot) => (
                      <div key={slot} className="flex items-center justify-between gap-2 text-xs">
                        <span>{slot}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await applicationService.updateViewing(v.id, { status: "confirmed", confirmedSlot: slot });
                            triggerToast("Viewing slot confirmed.", "success");
                            load();
                          }}
                        >
                          Confirm
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}

            <Card padding="p-4" className="space-y-2">
              <p className="text-xs font-bold uppercase text-[var(--lodale-ink-muted)]">Internal Team Notes (Private)</p>
              {(activeApp.internal_notes || []).length === 0 ? (
                <p className="text-xs text-[var(--lodale-ink-muted)]">No internal notes yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {activeApp.internal_notes.map((n) => (
                    <div key={n.id} className="rounded-[8px] bg-[var(--lodale-surface-muted)]/60 p-2 text-xs">
                      <p className="font-semibold">{n.author_name}</p>
                      <p className="text-[var(--lodale-ink-muted)]">{n.text}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <Input
                  placeholder="Add private note for landlord/manager..."
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    if (!noteInput.trim()) return;
                    const res = await applicationService.addInternalNote(activeApp.id, noteInput.trim());
                    setNoteInput("");
                    setActiveApp(res.application);
                    load();
                  }}
                >
                  Save
                </Button>
              </div>
            </Card>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[var(--lodale-border)]">
              {activeApp.stage === "approved" ? (
                <Button size="sm" onClick={() => setLeaseApp(activeApp)}>
                  <CheckCircle2 className="h-4 w-4" /><span>Create & Sign Lease</span>
                </Button>
              ) : canDecide ? (
                <Button size="sm" onClick={() => updateStage(activeApp, "approved")} loading={submitting}>
                  <CheckCircle2 className="h-4 w-4" /><span>Approve & Send Offer</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={async () => {
                    await applicationService.recommend(activeApp.id, "Recommended for approval").catch(() => { });
                    triggerToast("Recommended to landlord for approval.", "success");
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" /><span>Recommend</span>
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => updateStage(activeApp, "shortlisted")} loading={submitting}>Shortlist</Button>
              <Button size="sm" variant="secondary" onClick={() => setInfoModalOpen(true)} loading={submitting}>Request more info</Button>
              <Button size="sm" variant="ghost" onClick={() => handleMessageApplicant(activeApp)}>
                <MessageSquare className="h-4 w-4" /><span>Message</span>
              </Button>
              {canDecide && (
                <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>Reject</Button>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Request More Info Modal */}
      <Modal
        isOpen={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
        title="Request Additional Information"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setInfoModalOpen(false)}>Cancel</Button>
            <Button
              loading={submitting}
              onClick={async () => {
                if (activeApp) {
                  await updateStage(activeApp, "info_requested", "", {
                    items: infoItems,
                    note: infoNote || "Please upload the requested verification items.",
                  });
                }
                setInfoModalOpen(false);
                setInfoNote("");
              }}
            >
              Send Request
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-xs text-[var(--lodale-ink-muted)]">Select items needed from the applicant:</p>
          {["Recent bank statement", "Employment / offer letter", "Valid government ID", "Previous landlord reference"].map((item) => (
            <label key={item} className="flex items-center gap-2 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={infoItems.includes(item)}
                onChange={(e) => {
                  setInfoItems((prev) =>
                    e.target.checked ? [...prev, item] : prev.filter((x) => x !== item)
                  );
                }}
              />
              <span>{item}</span>
            </label>
          ))}
          <Input
            label="Note to applicant"
            multiline
            rows={2}
            value={infoNote}
            onChange={(e) => setInfoNote(e.target.value)}
            placeholder="Clarify what you need..."
          />
        </div>
      </Modal>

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
              <h4 className="font-sans font-bold text-base">{a.applicantName}</h4>
              <p className="text-xs text-[var(--lodale-ink-muted)]">{a.unitLabel}</p>
              <p>Income: {a.monthly_income ? formatNaira(a.monthly_income) : "—"}</p>
              <p>Occupation: {a.occupation || "—"}</p>
              <p>Move-in: {formatDate(a.preferred_move_in_date)}</p>
              <StatusChip status={stageChip(a.stage)} label={a.stage} />
            </Card>
          ))}
        </div>
      </Modal>

      <LeaseBuilderModal
        isOpen={Boolean(leaseApp)}
        onClose={() => setLeaseApp(null)}
        application={leaseApp}
        property={{
          id: leaseApp?.property_id || leaseApp?.propertyId,
          title: leaseApp?.propertyTitle || leaseApp?.property_title || "Property",
          rent_amount: Number(
            leaseApp?.property?.rent_amount ??
            leaseApp?.propertyRentAmount ??
            leaseApp?.property_rent_amount ??
            leaseApp?.rent_amount ??
            0
          ),
          rent_period:
            leaseApp?.property?.rent_period ||
            leaseApp?.propertyRentPeriod ||
            leaseApp?.property_rent_period ||
            "annually",
        }}
        tenant={{
          id: leaseApp?.tenant_id || leaseApp?.tenantId,
          full_name: leaseApp?.applicantName || leaseApp?.tenant_name,
          email: leaseApp?.email || leaseApp?.tenant_email,
          preferred_move_in_date: leaseApp?.preferred_move_in_date,
        }}
        onSuccess={() => {
          setLeaseApp(null);
          triggerToast("Lease generated and sent to tenant for signature.", "success");
        }}
      />

      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
}
