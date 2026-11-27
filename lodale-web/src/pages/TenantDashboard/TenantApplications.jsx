import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ClipboardList,
  Clock,
  CreditCard,
  FileSignature,
  Home,
  MessageSquare,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  StatusChip,
  Stepper,
  Table,
  Tabs,
} from "../../components/ui";
import { applicationService } from "../../services/applicationService";
import { propertyService } from "../../services/propertyService";
import { leaseService } from "../../services/leaseService";
import { useProfileSync } from "../../hooks/useProfileSync";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

import { getStatusLabel, normalizeAppStatus } from "../../lib/applications/stateMachine";

function getOfferCountdownLabel(app) {
  const expiresAt = app?.offer_expires_at ? new Date(app.offer_expires_at).getTime() : null;
  if (!expiresAt || Number.isNaN(expiresAt)) return "72h offer window";
  const diff = expiresAt - Date.now();
  if (diff <= 0) return "Offer expired";
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hours}h ${mins}m left`;
}

function normalizeDraftRow(row) {
  const payload = typeof row?.payload === "string" ? JSON.parse(row.payload || "{}") : row?.payload || {};
  return {
    ...payload,
    id: row.id || row.property_id,
    propertyId: String(row.property_id || payload.propertyId || ""),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function appBucket(status = "") {
  const s = normalizeAppStatus(status);
  if (["approved", "offer_sent", "offer_accepted", "lease_in_progress", "awaiting_move_in_payment", "ready_for_move_in", "active", "accepted"].includes(s)) {
    return "approved";
  }
  if (["rejected", "declined", "withdrawn", "offer_expired", "closed_unit_let"].includes(s)) return "rejected";
  return "submitted";
}

function appChip(status = "") {
  const s = normalizeAppStatus(status);
  const b = appBucket(s);
  if (b === "approved") return { status: "verified", label: getStatusLabel(s) };
  if (b === "rejected") return { status: "overdue", label: getStatusLabel(s) };
  if (s === "info_requested") return { status: "warning", label: "Info Requested" };
  if (s === "under_review" || s === "shortlisted") return { status: "pending", label: getStatusLabel(s) };
  return { status: "info", label: getStatusLabel(s) };
}

export default function TenantApplications() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useProfileSync();

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("submitted");
  const [applications, setApplications] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [properties, setProperties] = useState([]);

  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [leaseSignApp, setLeaseSignApp] = useState(null);
  const [signingLease, setSigningLease] = useState(false);
  const [infoRespondApp, setInfoRespondApp] = useState(null);
  const [infoResponseNote, setInfoResponseNote] = useState("");
  const [viewingApp, setViewingApp] = useState(null);
  const [viewingSlot1, setViewingSlot1] = useState("");
  const [viewingSlot2, setViewingSlot2] = useState("");

  // 5-step Application Modal
  const [applyOpen, setApplyOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    id: "",
    propertyId: "",
    unitName: "",
    fullName: "",
    email: "",
    phone: "",
    occupation: "",
    employer: "",
    monthlyIncome: "",
    guarantorName: "",
    guarantorPhone: "",
    guarantorEmail: "",
    idDocName: "",
    idDocUrl: "",
    incomeDocName: "",
    incomeDocUrl: "",
    moveInDate: "",
    message: "",
  });

  const handleApplicationFile = (file, nameField, urlField) => {
    if (!file) {
      setForm((f) => ({ ...f, [nameField]: "", [urlField]: "" }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      triggerToast("File must be 5MB or smaller.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        [nameField]: file.name,
        [urlField]: String(reader.result || ""),
      }));
    };
    reader.readAsDataURL(file);
  };

  const fetchDrafts = useCallback(async () => {
    const rows = await apiClient("/applications/drafts").catch(() => []);
    return (Array.isArray(rows) ? rows : []).map(normalizeDraftRow);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [appsRes, propsRes, draftsRes] = await Promise.all([
        applicationService.getMyApplications().catch(() => []),
        propertyService.getProperties().catch(() => []),
        fetchDrafts(),
      ]);
      setApplications(Array.isArray(appsRes) ? appsRes : []);
      setProperties(Array.isArray(propsRes) ? propsRes : propsRes?.properties || []);
      setDrafts(draftsRes);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load your applications."));
    } finally {
      setLoading(false);
    }
  }, [fetchDrafts]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const prefillName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim();
    setForm((f) => ({
      ...f,
      fullName: f.fullName || prefillName,
      email: f.email || profile?.email || "",
      phone: f.phone || profile?.phone || "",
    }));
  }, [profile]);

  useEffect(() => {
    const applyPropId = searchParams.get("apply");
    const applyUnit = searchParams.get("unit") || "";
    if (applyPropId) {
      setForm((f) => ({ ...f, propertyId: applyPropId, unitName: applyUnit || f.unitName || "" }));
      setApplyOpen(true);
    }
  }, [searchParams]);

  // Autosave draft to backend while modal is open (debounced)
  useEffect(() => {
    if (!applyOpen || !form.propertyId) return undefined;
    const timer = setTimeout(async () => {
      try {
        const saved = await apiClient("/applications/drafts", {
          method: "POST",
          body: { propertyId: form.propertyId, payload: form },
        });
        if (saved) {
          setDrafts(await fetchDrafts());
        }
      } catch {
        // Ignore transient autosave errors (e.g. non-UUID or offline)
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [applyOpen, form, fetchDrafts]);

  const grouped = useMemo(() => {
    return {
      drafts,
      submitted: applications.filter((a) => appBucket(a.status) === "submitted"),
      approved: applications.filter((a) => appBucket(a.status) === "approved"),
      rejected: applications.filter((a) => appBucket(a.status) === "rejected"),
    };
  }, [applications, drafts]);

  const selectedApplyProperty = useMemo(
    () => properties.find((p) => String(p.id) === String(form.propertyId)) || null,
    [properties, form.propertyId]
  );

  const handleSubmitApplication = async () => {
    if (!form.propertyId) {
      triggerToast("Select a property to apply for.", "error");
      return;
    }
    const propUnits = Array.isArray(selectedApplyProperty?.units) ? selectedApplyProperty.units : [];
    if (propUnits.length > 1 && !form.unitName) {
      setStep(0);
      triggerToast("Select the specific unit you are applying for.", "error");
      return;
    }
    const matchedUnit = propUnits.find(
      (u) => String(u.unit_name || "").trim().toLowerCase() === String(form.unitName || "").trim().toLowerCase()
    ) || (propUnits.length === 1 ? propUnits[0] : null);
    setSubmitting(true);
    try {
      await applicationService.apply(form.propertyId, {
        unitId: matchedUnit?.id || undefined,
        unitName: matchedUnit?.unit_name || form.unitName || undefined,
        notes: form.message,
        moveInDate: form.moveInDate,
        occupation: form.occupation,
        employerName: form.employer,
        employer: form.employer,
        monthlyIncome: form.monthlyIncome,
        guarantorName: form.guarantorName,
        guarantorPhone: form.guarantorPhone,
        guarantorEmail: form.guarantorEmail,
        idDocName: form.idDocName,
        idDocUrl: form.idDocUrl,
        incomeDocName: form.incomeDocName,
        incomeDocUrl: form.incomeDocUrl,
      });
      await apiClient(`/applications/drafts/${form.propertyId}`, { method: "DELETE" }).catch(() => { });
      setDrafts(await fetchDrafts());
      triggerToast("Application submitted.", "success");
      setApplyOpen(false);
      setStep(0);
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to submit application."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await applicationService.withdrawApplication(withdrawTarget.id);
      triggerToast("Application withdrawn.", "info");
      setWithdrawTarget(null);
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to withdraw application."), "error");
    }
  };

  const handleSignLease = async () => {
    if (!leaseSignApp) return;
    setSigningLease(true);
    try {
      const lease = await leaseService.getLeaseByApplicationId(leaseSignApp.id);
      if (lease?.id) await leaseService.signLease(lease.id);
      triggerToast("Lease signed! Proceed to pay your deposit.", "success");
      setLeaseSignApp(null);
      navigate("/dashboard/tenant/receipts");
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to sign lease right now."), "error");
    } finally {
      setSigningLease(false);
    }
  };

  const visibleList = grouped[tab] || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Track submitted applications, continue saved drafts, and accept approved offers."
        actions={
          <Button
            onClick={() => {
              setStep(0);
              setApplyOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> New Application
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "drafts", label: "Drafts", count: grouped.drafts.length },
          { id: "submitted", label: "Submitted", count: grouped.submitted.length },
          { id: "approved", label: "Approved", count: grouped.approved.length },
          { id: "rejected", label: "Rejected", count: grouped.rejected.length },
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
        <div className="space-y-4"><SkeletonCard /><SkeletonCard /></div>
      ) : visibleList.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={`No ${tab} applications`}
          text={tab === "drafts" ? "Incomplete applications autosave here." : "Browse available homes and apply in minutes."}
          action={<Button onClick={() => navigate("/dashboard/tenant/search")}>Search Homes</Button>}
        />
      ) : tab === "drafts" ? (
        <Table
          keyField="id"
          data={visibleList}
          columns={[
            {
              key: "property",
              label: "Property",
              render: (d) => {
                const prop = properties.find((p) => String(p.id) === String(d.propertyId));
                return <span className="font-semibold text-[var(--lodale-ink)]">{prop?.title || "Draft Application"}</span>;
              },
            },
            {
              key: "updated",
              label: "Last Saved",
              render: (d) => <span className="text-xs text-[var(--lodale-ink-muted)]">{formatDate(d.updatedAt)}</span>,
            },
            {
              key: "actions",
              label: "Actions",
              align: "right",
              render: (d) => (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setForm(d);
                      setStep(0);
                      setApplyOpen(true);
                    }}
                  >
                    Continue draft
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Delete draft"
                    onClick={async () => {
                      await apiClient(`/applications/drafts/${d.propertyId || d.id}`, { method: "DELETE" }).catch(() => { });
                      setDrafts(await fetchDrafts());
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--lodale-danger)]" />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ) : (
        <Table
          keyField="id"
          data={visibleList}
          columns={[
            {
              key: "property",
              label: "Property",
              render: (app) => (
                <div className="flex items-center gap-3">
                  <div className="h-10 w-12 rounded-[8px] bg-[var(--lodale-surface-muted)] flex items-center justify-center overflow-hidden shrink-0">
                    {app.property_image ? (
                      <img src={app.property_image} alt={app.property_title || "Property"} className="h-full w-full object-cover" />
                    ) : (
                      <Home className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--lodale-ink)]">{app.property_title || "Property Application"}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">{app.property_address || "Nigeria"}</p>
                  </div>
                </div>
              ),
            },
            {
              key: "rent",
              label: "Rent",
              render: (app) => (
                <span className="font-semibold text-[var(--lodale-primary)] tabular-nums">
                  {app.rent_amount ? `${formatNaira(app.rent_amount)}/yr` : "Per lease"}
                </span>
              ),
            },
            {
              key: "applied",
              label: "Applied",
              render: (app) => <span className="text-xs text-[var(--lodale-ink-muted)]">{app.created_at ? formatDate(app.created_at) : "—"}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (app) => {
                const chip = appChip(app.status);
                const bucket = appBucket(app.status);
                return (
                  <div className="space-y-1">
                    <StatusChip status={chip.status} label={chip.label} />
                    {bucket === "approved" && (
                      <div>
                        <Badge variant="warning">
                          <Clock className="h-3 w-3" /> {getOfferCountdownLabel(app)}
                        </Badge>
                      </div>
                    )}
                    {bucket === "rejected" && app.rejection_reason && (
                      <p className="text-xs text-[var(--lodale-danger)] max-w-xs truncate">{app.rejection_reason}</p>
                    )}
                  </div>
                );
              },
            },
            {
              key: "actions",
              label: "Actions",
              align: "right",
              render: (app) => {
                const bucket = appBucket(app.status);
                return (
                  <div className="flex flex-wrap justify-end items-center gap-2">
                    {bucket === "approved" && (
                      <>
                        {["approved", "offer_sent"].includes(normalizeAppStatus(app.status)) ? (
                          <Button size="sm" onClick={() => navigate(`/dashboard/tenant/applications/${app.id}`)}>
                            <FileSignature className="h-3.5 w-3.5" /> Review Offer
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => setLeaseSignApp(app)}>
                            <FileSignature className="h-3.5 w-3.5" /> Sign Lease
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/receipts")}>
                          <CreditCard className="h-3.5 w-3.5" /> Pay
                        </Button>
                      </>
                    )}
                    {normalizeAppStatus(app.status) === "info_requested" && (
                      <Button size="sm" onClick={() => setInfoRespondApp(app)}>
                        Respond
                      </Button>
                    )}
                    {app.guarantor_token && app.guarantor_status !== "verified" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const url = `${window.location.origin}/guarantor/${app.guarantor_token}`;
                          navigator.clipboard?.writeText(url).catch(() => { });
                          triggerToast("Guarantor link copied.", "success");
                        }}
                      >
                        Guarantor Link
                      </Button>
                    )}
                    {bucket === "submitted" && (
                      <Button size="sm" variant="outline" onClick={() => setViewingApp(app)}>
                        Propose Viewing
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                      <MessageSquare className="h-3.5 w-3.5" /> Chat
                    </Button>
                    {bucket === "submitted" && (
                      <Button size="sm" variant="ghost" onClick={() => setWithdrawTarget(app)}>
                        Withdraw
                      </Button>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
      )}

      {/* 5-step Application Stepper Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Rental Application"
        description="Your progress autosaves as a draft."
        size="lg"
        footer={
          <div className="flex justify-between w-full">
            <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
            {step < 4 ? (
              <Button onClick={() => setStep((s) => s + 1)}>Continue</Button>
            ) : (
              <Button loading={submitting} onClick={handleSubmitApplication}>Submit Application</Button>
            )}
          </div>
        }
      >
        <div className="space-y-6">
          <Stepper steps={["Personal", "Employment", "Guarantor", "Documents", "Move-in"]} current={step} />

          {step === 0 && (
            <div className="space-y-4">
              <Select
                id="app-prop"
                label="Property"
                value={form.propertyId}
                onChange={(e) => setForm((f) => ({ ...f, propertyId: e.target.value, unitName: "" }))}
                options={[
                  { value: "", label: "Choose a property..." },
                  ...properties.map((p) => ({ value: String(p.id), label: p.title || "Property" })),
                ]}
              />
              {selectedApplyProperty && Array.isArray(selectedApplyProperty.units) && selectedApplyProperty.units.length > 1 && (
                <Select
                  id="app-unit"
                  label="Unit"
                  value={form.unitName}
                  onChange={(e) => setForm((f) => ({ ...f, unitName: e.target.value }))}
                  options={[
                    { value: "", label: "Choose a vacant unit..." },
                    ...selectedApplyProperty.units
                      .filter((u) => String(u.status || u.occupancy || "vacant").toLowerCase() === "vacant")
                      .map((u) => ({
                        value: u.unit_name,
                        label: `${u.unit_name} (${u.bedrooms || 1} Bed, ${u.bathrooms || 1} Bath · ${formatNaira(u.rent_amount || selectedApplyProperty.rent_amount || 0)}/yr)`,
                      })),
                  ]}
                />
              )}
              {selectedApplyProperty && (
                <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-xs space-y-1">
                  <p className="font-semibold text-[var(--lodale-ink)]">
                    {selectedApplyProperty.title} · {formatNaira(selectedApplyProperty.rent_amount || 0)}/yr
                  </p>
                  <p className="text-[var(--lodale-ink-muted)]">
                    {[selectedApplyProperty.address_line1, selectedApplyProperty.city, selectedApplyProperty.state].filter(Boolean).join(", ")}
                  </p>
                </div>
              )}
              <Input id="app-name" label="Full Name" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input id="app-email" label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                <Input id="app-phone" label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Input id="app-occ" label="Occupation" value={form.occupation} onChange={(e) => setForm((f) => ({ ...f, occupation: e.target.value }))} />
              <Input id="app-emp" label="Employer" value={form.employer} onChange={(e) => setForm((f) => ({ ...f, employer: e.target.value }))} />
              <Input id="app-inc" label="Monthly Income (NGN)" type="number" value={form.monthlyIncome} onChange={(e) => setForm((f) => ({ ...f, monthlyIncome: e.target.value }))} />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Input id="app-gname" label="Guarantor Name" value={form.guarantorName} onChange={(e) => setForm((f) => ({ ...f, guarantorName: e.target.value }))} />
              <Input id="app-gphone" label="Guarantor Phone" value={form.guarantorPhone} onChange={(e) => setForm((f) => ({ ...f, guarantorPhone: e.target.value }))} />
              <Input id="app-gemail" label="Guarantor Email" type="email" value={form.guarantorEmail} onChange={(e) => setForm((f) => ({ ...f, guarantorEmail: e.target.value }))} />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <Input
                  id="app-iddoc"
                  label="Government ID (PDF / Image)"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleApplicationFile(e.target.files?.[0], "idDocName", "idDocUrl")}
                />
                {form.idDocName && (
                  <p className="mt-1 text-xs text-[var(--lodale-success)]">Attached: {form.idDocName}</p>
                )}
              </div>
              <div>
                <Input
                  id="app-incdoc"
                  label="Proof of Employment / Bank Statement"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleApplicationFile(e.target.files?.[0], "incomeDocName", "incomeDocUrl")}
                />
                {form.incomeDocName && (
                  <p className="mt-1 text-xs text-[var(--lodale-success)]">Attached: {form.incomeDocName}</p>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <Input id="app-movein" label="Preferred Move-in Date" type="date" value={form.moveInDate} onChange={(e) => setForm((f) => ({ ...f, moveInDate: e.target.value }))} />
              <Input id="app-msg" label="Message to Landlord" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="Introduce yourself and confirm your household size..." />
            </div>
          )}
        </div>
      </Modal>

      {/* Accept & Sign Lease Modal */}
      <Modal
        isOpen={Boolean(leaseSignApp)}
        onClose={() => setLeaseSignApp(null)}
        title="Accept & Sign Lease"
        description={`Property: ${leaseSignApp?.property_title || ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaseSignApp(null)}>Cancel</Button>
            <Button loading={signingLease} onClick={handleSignLease}>Sign Lease & Continue</Button>
          </>
        }
      >
        <p className="text-sm text-[var(--lodale-ink)] leading-relaxed">
          By signing, you agree to the lease terms for <strong>{leaseSignApp?.property_title}</strong> and can proceed to pay your security deposit and first rent invoice.
        </p>
      </Modal>

      <Modal
        isOpen={Boolean(infoRespondApp)}
        onClose={() => setInfoRespondApp(null)}
        title="Respond to Information Request"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInfoRespondApp(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!infoRespondApp) return;
                await applicationService.respondToInfo(infoRespondApp.id, { note: infoResponseNote });
                triggerToast("Information submitted. Application is back under review.", "success");
                setInfoRespondApp(null);
                setInfoResponseNote("");
                loadData();
              }}
            >
              Submit Response
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {infoRespondApp?.info_request?.note && (
            <p className="text-xs text-[var(--lodale-ink-muted)]">{infoRespondApp.info_request.note}</p>
          )}
          <Input
            label="Your response / clarification"
            multiline
            rows={3}
            value={infoResponseNote}
            onChange={(e) => setInfoResponseNote(e.target.value)}
            placeholder="Confirm uploaded details or provide clarification..."
          />
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(viewingApp)}
        onClose={() => setViewingApp(null)}
        title="Propose Viewing Slots"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setViewingApp(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!viewingApp) return;
                const slots = [viewingSlot1, viewingSlot2].filter(Boolean);
                if (slots.length === 0) {
                  triggerToast("Please pick at least one slot.", "warning");
                  return;
                }
                await applicationService.requestViewing({
                  applicationId: viewingApp.id,
                  propertyId: viewingApp.property_id,
                  unitName: viewingApp.unit_name,
                  slots,
                });
                triggerToast("Viewing request sent to landlord.", "success");
                setViewingApp(null);
                setViewingSlot1("");
                setViewingSlot2("");
              }}
            >
              Send Viewing Request
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <Input
            label="Preferred Slot 1"
            type="datetime-local"
            value={viewingSlot1}
            onChange={(e) => setViewingSlot1(e.target.value)}
          />
          <Input
            label="Alternative Slot 2 (Optional)"
            type="datetime-local"
            value={viewingSlot2}
            onChange={(e) => setViewingSlot2(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(withdrawTarget)}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={handleWithdraw}
        title="Withdraw Application"
        message={`Withdraw your application for ${withdrawTarget?.property_title}?`}
        confirmLabel="Withdraw"
      />
    </div>
  );
}
