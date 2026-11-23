import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, Download, FileSignature, FileText, Lock, Upload } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  MediaPreviewModal,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  StatusChip,
  Switch,
  Tabs,
} from "../../components/ui";
import { leaseService } from "../../services/leaseService";
import { inspectionService } from "../../services/inspectionService";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

function normalizeTenantDoc(d) {
  return {
    ...d,
    docType: d.category || d.docType || "Document",
    uploadedAt: d.created_at || d.uploadedAt || new Date().toISOString(),
    reuseInApplications: Boolean(d.reuse_in_applications ?? d.reuseInApplications),
    url: d.signedUrl || d.url || "",
  };
}

function leaseChip(lease) {
  const s = String(lease.status || "").toLowerCase();
  if (s === "active" || s === "ready_for_move_in") {
    return { status: "verified", label: s === "active" ? "Active" : "Ready for move-in", signed: true };
  }
  if (s === "executed" || s === "fully_signed" || s === "signed" || (lease.tenant_signed && lease.landlord_signed)) {
    return { status: "verified", label: "Executed", signed: true };
  }
  if (lease.tenant_signed) {
    return { status: "paid", label: "Awaiting Landlord", signed: true };
  }
  if (s === "changes_requested") {
    return { status: "warning", label: "Changes Requested", signed: false };
  }
  return { status: "pending", label: "Pending Signature", signed: false };
}

export default function TenantDocuments() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("lease");
  const [leases, setLeases] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [signingId, setSigningId] = useState("");
  const [changeLease, setChangeLease] = useState(null);
  const [changeClauseTitle, setChangeClauseTitle] = useState("General Terms");
  const [changeComment, setChangeComment] = useState("");
  const [signLeaseTarget, setSignLeaseTarget] = useState(null);
  const [typedSignature, setTypedSignature] = useState("");
  const [signAgreed, setSignAgreed] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [docType, setDocType] = useState("Government ID");
  const [docFileName, setDocFileName] = useState("");
  const [docDataUrl, setDocDataUrl] = useState("");
  const [reuseFlag, setReuseFlag] = useState(true);
  const [previewMedia, setPreviewMedia] = useState(null);

  const fetchTenantDocs = useCallback(async () => {
    const res = await apiClient("/documents").catch(() => []);
    return (Array.isArray(res) ? res : []).map(normalizeTenantDoc);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, inspRes, upRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        inspectionService.getAllInspections().catch(() => []),
        fetchTenantDocs(),
      ]);
      setLeases(Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || []);
      setInspections(Array.isArray(inspRes) ? inspRes : []);
      setUploads(upRes);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load your documents."));
    } finally {
      setLoading(false);
    }
  }, [fetchTenantDocs]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openSignModal = (lease) => {
    setSignLeaseTarget(lease);
    setTypedSignature("");
    setSignAgreed(false);
  };

  const handleConfirmSign = async (e) => {
    e.preventDefault();
    if (!signLeaseTarget) return;
    if (typedSignature.trim().length < 2) {
      triggerToast("Please type your full legal name to sign the lease.", "error");
      return;
    }
    if (!signAgreed) {
      triggerToast("Please confirm you have read and agree to the lease terms.", "error");
      return;
    }
    setSigningId(String(signLeaseTarget.id));
    try {
      await leaseService.signLease(signLeaseTarget.id, { typedName: typedSignature.trim() });
      triggerToast("Lease signed with your digital signature.", "success");
      setSignLeaseTarget(null);
      setTypedSignature("");
      setSignAgreed(false);
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to sign lease."), "error");
    } finally {
      setSigningId("");
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!docFileName || !docDataUrl) {
      triggerToast("Choose a valid PDF or image file to upload.", "error");
      return;
    }
    try {
      await apiClient("/documents", {
        method: "POST",
        body: {
          name: docFileName,
          category: docType,
          fileBase64: docDataUrl,
          reuseInApplications: reuseFlag,
        },
      });
      setUploads(await fetchTenantDocs());
      setUploadOpen(false);
      setDocFileName("");
      setDocDataUrl("");
      triggerToast("Document uploaded.", "success");
    } catch (errUp) {
      triggerToast(errorMessage(errUp, "Failed to upload document."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="View and sign your tenancy lease, inspect move-in/out reports, and manage reusable documents."
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" /> Upload Document
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "lease", label: "Lease", count: leases.length },
          { id: "inspections", label: "Inspection Reports", count: inspections.length },
          { id: "uploads", label: "My Uploads", count: uploads.length },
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
      ) : tab === "lease" ? (
        leases.length === 0 ? (
          <EmptyState icon={FileText} title="No lease agreements yet" text="Your tenancy agreement will appear here once issued by your landlord." />
        ) : (
          <div className="space-y-4">
            {leases.map((l) => {
              const chip = leaseChip(l);
              return (
                <Card key={l.id}>
                  <CardContent className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-sans text-lg font-bold text-[var(--lodale-ink)]">
                            {l.property_title || "Residential Lease"}
                          </h3>
                          <StatusChip status={chip.status} label={chip.label} />
                          {chip.signed && (
                            <Badge variant="neutral"><Lock className="h-3 w-3" /> Locked</Badge>
                          )}
                        </div>
                        <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">
                          Term: {l.start_date ? formatDate(l.start_date) : "—"} to {l.end_date ? formatDate(l.end_date) : "—"} ·{" "}
                          Rent: {formatNaira(l.rent_amount || 0)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="neutral">v{l.version || 1}</Badge>
                        {!chip.signed && (
                          <>
                            <Button size="sm" loading={signingId === String(l.id)} onClick={() => openSignModal(l)}>
                              <FileSignature className="h-3.5 w-3.5" /> Sign Lease
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setChangeLease(l)}>
                              Request Changes
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => navigate(`/documents/lease/${l.id}/print`)}>
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </Button>
                      </div>
                    </div>
                    <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-xs leading-relaxed text-[var(--lodale-ink)] space-y-2">
                      {l.landlord_branding?.logoUrl && (
                        <div className="pb-2 border-b border-[var(--lodale-border)]">
                          <img src={l.landlord_branding.logoUrl} alt="Landlord logo" className="h-9 max-w-[140px] object-contain" />
                        </div>
                      )}
                      {Array.isArray(l.clauses) && l.clauses.length > 0 ? (
                        l.clauses.map((c, idx) => (
                          <div key={c.id || idx}>
                            <p className="font-semibold">{c.title}</p>
                            <p className="text-[var(--lodale-ink-muted)]">{c.text}</p>
                          </div>
                        ))
                      ) : (
                        <p>{l.custom_clauses || "Standard Nigerian residential tenancy terms apply. A signed lease cannot be edited or deleted."}</p>
                      )}
                      {(l.landlord_signed || l.landlord_signed_at || l.landlord_branding?.signatureName) && (
                        <div className="pt-3 border-t border-[var(--lodale-border)] flex items-end justify-between gap-4">
                          <span className="text-[11px] text-[var(--lodale-ink-muted)]">
                            {l.landlord_branding?.footerText || "Verified Lodale Residential Tenancy Agreement"}
                          </span>
                          <div className="text-right shrink-0">
                            <p className="font-serif italic text-base text-[var(--lodale-ink)] leading-none border-b border-[var(--lodale-ink-muted)]/40 pb-1 px-2">
                              {l.landlord_branding?.signatureName || l.landlord_name || "Landlord"}
                            </p>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--lodale-ink-muted)] mt-1">
                              Landlord Signature
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : tab === "inspections" ? (
        inspections.length === 0 ? (
          <EmptyState icon={Camera} title="No inspection reports" text="Move-in and move-out reports with photos will appear here." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {inspections.map((insp) => {
              const photos = Array.isArray(insp.photos) ? insp.photos : [];
              return (
                <Card key={insp.id}>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">
                        {insp.type === "move_out" ? "Move-out Report" : "Move-in Report"}
                      </h3>
                      <StatusChip
                        status={String(insp.status).toLowerCase() === "completed" ? "verified" : "pending"}
                        label={insp.status || "Pending"}
                      />
                    </div>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      {insp.location || "Property"} · {insp.date ? formatDate(insp.date) : "—"}
                    </p>
                    {insp.notes && <p className="text-xs text-[var(--lodale-ink)]">{insp.notes}</p>}
                    {photos.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto">
                        {photos.slice(0, 4).map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewMedia({ title: `Inspection Photo ${idx + 1}`, subtitle: insp.location || "Inspection", url, kind: "image" })}
                            className="shrink-0 rounded-[10px] overflow-hidden border border-[var(--lodale-border)] cursor-pointer"
                          >
                            <img src={url} alt={`Inspection ${idx + 1}`} className="h-16 w-20 object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--lodale-ink-muted)]">Toggle &quot;Reuse in applications&quot; to pre-attach verified documents when applying.</p>
          </div>
          {uploads.length === 0 ? (
            <EmptyState
              icon={Upload}
              title="No uploaded documents"
              text="Upload your ID, proof of employment, or guarantor form."
              action={<Button onClick={() => setUploadOpen(true)}>Upload Document</Button>}
            />
          ) : (
            <div className="space-y-3">
              {uploads.map((u) => (
                <Card
                  key={u.id}
                  className="cursor-pointer hover:border-[var(--lodale-primary)] transition-colors"
                  onClick={() =>
                    setPreviewMedia({
                      title: u.name,
                      subtitle: `${u.docType} · Uploaded ${formatDate(u.uploadedAt)}`,
                      url: u.url,
                      meta: [
                        { label: "Document Type", value: u.docType || "Document" },
                        { label: "Uploaded", value: formatDate(u.uploadedAt) },
                        { label: "Reusable", value: u.reuseInApplications ? "Yes" : "No" },
                      ],
                    })
                  }
                >
                  <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--lodale-ink)]">{u.name}</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">{u.docType} · Uploaded {formatDate(u.uploadedAt)} · Click to view</p>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Switch
                        checked={Boolean(u.reuseInApplications)}
                        onChange={async (val) => {
                          try {
                            await apiClient(`/documents/${u.id}`, {
                              method: "PATCH",
                              body: { reuseInApplications: val },
                            });
                            setUploads(await fetchTenantDocs());
                          } catch (errToggle) {
                            triggerToast(errorMessage(errToggle, "Failed to update document."), "error");
                          }
                        }}
                        label="Reuse in applications"
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Document"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button onClick={handleUploadSubmit}>Upload</Button>
          </>
        }
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <Select
            id="tdoc-type"
            label="Document Type"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            options={[
              { value: "Government ID", label: "Government ID" },
              { value: "Proof of Employment", label: "Proof of Employment" },
              { value: "Guarantor Form", label: "Guarantor Form" },
            ]}
          />
          <Input
            id="tdoc-file"
            label="File"
            type="file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              setDocFileName(file?.name || "");
              if (file) {
                const reader = new FileReader();
                reader.onload = () => setDocDataUrl(typeof reader.result === "string" ? reader.result : "");
                reader.readAsDataURL(file);
              } else {
                setDocDataUrl("");
              }
            }}
          />
          <Switch checked={reuseFlag} onChange={setReuseFlag} label="Reuse in applications" />
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(changeLease)}
        onClose={() => setChangeLease(null)}
        title="Request Lease Changes"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setChangeLease(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!changeLease || !changeComment.trim()) return;
                await leaseService.requestChanges(changeLease.id, {
                  clauseTitle: changeClauseTitle,
                  comment: changeComment.trim(),
                });
                triggerToast("Change request sent to landlord.", "success");
                setChangeLease(null);
                setChangeComment("");
                loadData();
              }}
            >
              Submit Request
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <Input
            label="Clause / Section"
            value={changeClauseTitle}
            onChange={(e) => setChangeClauseTitle(e.target.value)}
          />
          <Input
            label="Requested edit or comment"
            multiline
            rows={3}
            value={changeComment}
            onChange={(e) => setChangeComment(e.target.value)}
            placeholder="Describe the change you would like..."
          />
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(signLeaseTarget)}
        onClose={() => setSignLeaseTarget(null)}
        title="Sign Tenancy Agreement"
        description={signLeaseTarget?.property_title ? `Property: ${signLeaseTarget.property_title}` : "Digital Execution"}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSignLeaseTarget(null)}>Cancel</Button>
            <Button
              loading={Boolean(signingId)}
              disabled={typedSignature.trim().length < 2 || !signAgreed}
              onClick={handleConfirmSign}
            >
              Confirm &amp; Sign Lease
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmSign} className="space-y-4 text-sm">
          <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-xs space-y-1">
            <p><strong>Annual Rent:</strong> {formatNaira(signLeaseTarget?.rent_amount || 0)}</p>
            <p className="text-[var(--lodale-ink-muted)]">
              All rent, service charges, and deposits must be paid exclusively through Lodale.
            </p>
          </div>
          <div>
            <Input
              id="tenant-sign-name"
              label="Type Your Full Name to Sign *"
              placeholder="e.g. Funke Okafor"
              value={typedSignature}
              onChange={(e) => setTypedSignature(e.target.value)}
            />
            {typedSignature.trim() && (
              <div className="mt-2 rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3 py-2 text-center">
                <p className="font-serif italic text-xl text-[var(--lodale-ink)]">{typedSignature.trim()}</p>
              </div>
            )}
          </div>
          <label className="flex items-start gap-2 text-xs text-[var(--lodale-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={signAgreed}
              onChange={(e) => setSignAgreed(e.target.checked)}
              className="mt-0.5"
            />
            <span>I have read and agree to the terms of this Residential Tenancy Agreement.</span>
          </label>
        </form>
      </Modal>

      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
}

