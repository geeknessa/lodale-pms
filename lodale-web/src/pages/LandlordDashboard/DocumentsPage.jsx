import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Download,
  Edit,
  FilePlus2,
  FileText,
  FolderOpen,
  Lock,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonTable,
  StatusChip,
  Switch,
  Table,
  Tabs,
  Timeline,
} from "../../components/ui";
import { leaseService } from "../../services/leaseService";
import { inspectionService } from "../../services/inspectionService";
import { propertyService } from "../../services/propertyService";
import { listOtherDocuments, updateOtherDocument, uploadOtherDocument } from "../../services/mock/documentsMock";
import { LockedAction } from "../../components/Permitted";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function leaseStatusMeta(lease) {
  const s = String(lease.status || "").toLowerCase();
  const now = new Date();
  if (s === "terminated" || s === "ended") return { status: "overdue", label: "Terminated" };
  if (lease.end_date && new Date(lease.end_date) < now) return { status: "neutral", label: "Expired" };
  if (s === "active" || s === "fully_signed" || (lease.landlord_signed && lease.tenant_signed)) {
    return { status: "verified", label: "Fully Signed" };
  }
  if (s === "signed" || lease.tenant_signed) return { status: "paid", label: "Signed by Tenant" };
  if (s === "sent" || s === "pending_signature") return { status: "pending", label: "Sent for Signature" };
  return { status: "neutral", label: "Draft" };
}

function isExpiringWithin60Days(lease) {
  if (!lease.end_date) return false;
  const now = new Date();
  const end = new Date(lease.end_date);
  const diffDays = (end - now) / 86400000;
  return diffDays >= 0 && diffDays <= 60;
}

export default function DocumentsPage({ managerMode = false } = {}) {
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("leases");
  const [leases, setLeases] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [properties, setProperties] = useState([]);
  const [otherDocs, setOtherDocs] = useState([]);

  const [selectedLease, setSelectedLease] = useState(null);
  const [addendums, setAddendums] = useState({});
  const [addendumOpen, setAddendumOpen] = useState(false);
  const [addendumText, setAddendumText] = useState("");

  // Create / Renew Lease Modal
  const [leaseModalOpen, setLeaseModalOpen] = useState(false);
  const [leaseMode, setLeaseMode] = useState("create"); // "create" | "renew"
  const [leaseForm, setLeaseForm] = useState({
    propertyId: "",
    tenantName: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    rentAmount: "",
    customClauses: "",
  });
  const [savingLease, setSavingLease] = useState(false);

  // Terminate ConfirmDialog
  const [terminateTarget, setTerminateTarget] = useState(null);
  const [terminateReason, setTerminateReason] = useState("");

  // Other documents rename / recycle bin
  const [dragOver, setDragOver] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [showRecycle, setShowRecycle] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, inspRes, propRes, docsRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        inspectionService.getAllInspections().catch(() => []),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        listOtherDocuments().catch(() => []),
      ]);
      setLeases(Array.isArray(leaseRes) ? leaseRes : []);
      setInspections(Array.isArray(inspRes) ? inspRes : []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
      setOtherDocs(Array.isArray(docsRes) ? docsRes : []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load documents."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedLeases = useMemo(
    () =>
      leases.map((l) => ({
        ...l,
        propertyUnit: [l.property_title || "Property", l.unit_name || l.unit_number].filter(Boolean).join(" · "),
        tenantDisplay: l.tenant_name || "Tenant",
        statusMeta: leaseStatusMeta(l),
        expiringSoon: isExpiringWithin60Days(l),
      })),
    [leases]
  );

  const visibleDocs = useMemo(
    () => otherDocs.filter((d) => (showRecycle ? d.deleted : !d.deleted)),
    [otherDocs, showRecycle]
  );

  const openCreateLease = () => {
    setLeaseMode("create");
    setLeaseForm({
      propertyId: properties[0]?.id ? String(properties[0].id) : "",
      tenantName: "",
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      rentAmount: properties[0]?.rent_amount ? String(properties[0].rent_amount) : "",
      customClauses: "",
    });
    setLeaseModalOpen(true);
  };

  const openRenewLease = (lease) => {
    setLeaseMode("renew");
    setLeaseForm({
      propertyId: String(lease.property_id || ""),
      tenantName: lease.tenantDisplay,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      rentAmount: String(lease.rent_amount || ""),
      customClauses: lease.custom_clauses || "",
    });
    setLeaseModalOpen(true);
  };

  const handleSaveLease = async (e) => {
    e.preventDefault();
    setSavingLease(true);
    try {
      await leaseService.generateLease({
        propertyId: leaseForm.propertyId,
        startDate: leaseForm.startDate,
        endDate: leaseForm.endDate,
        rentAmount: Number(leaseForm.rentAmount || 0),
        customClauses: leaseForm.customClauses,
      });
      triggerToast(leaseMode === "renew" ? "Renewal lease created." : "Lease draft created.", "success");
      setLeaseModalOpen(false);
      loadData();
    } catch (errSave) {
      triggerToast(errorMessage(errSave, "Unable to save lease."), "error");
    } finally {
      setSavingLease(false);
    }
  };

  const handleTerminateLease = async () => {
    if (!terminateTarget) return;
    try {
      await leaseService.endLease(terminateTarget.id);
      triggerToast(`Lease terminated${terminateReason ? `: ${terminateReason}` : "."}`, "info");
      setTerminateTarget(null);
      setTerminateReason("");
      loadData();
    } catch (errEnd) {
      triggerToast(errorMessage(errEnd, "Failed to terminate lease."), "error");
    }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    for (const f of files) {
      await uploadOtherDocument({ name: f.name, size: f.size, category: "Property Document" });
    }
    if (files.length) {
      triggerToast(`Uploaded ${files.length} document${files.length > 1 ? "s" : ""}.`, "success");
      setOtherDocs(await listOtherDocuments());
    }
  };

  const signatureTrailFor = (lease) => [
    {
      id: "created",
      title: "Lease Created",
      description: `Prepared for ${lease.tenantDisplay} · Web Desktop`,
      time: lease.created_at ? formatDate(lease.created_at) : "—",
      status: "done",
    },
    {
      id: "tenant",
      title: lease.tenant_signed ? "Signed by Tenant" : "Awaiting Tenant Signature",
      description: lease.tenant_signed ? "Verified e-signature · Mobile Web" : "Pending tenant review",
      time: lease.tenant_signed_at ? formatDate(lease.tenant_signed_at) : "Pending",
      status: lease.tenant_signed ? "done" : "active",
    },
    {
      id: "landlord",
      title: lease.landlord_signed || lease.statusMeta?.label === "Fully Signed" ? "Signed by Landlord" : "Awaiting Landlord Countersign",
      description: "Verified account · Desktop",
      time: lease.landlord_signed_at ? formatDate(lease.landlord_signed_at) : lease.statusMeta?.label === "Fully Signed" ? "Completed" : "Pending",
      status: lease.landlord_signed || lease.statusMeta?.label === "Fully Signed" ? "done" : "pending",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Manage tenancy leases, move-in/out inspection reports, and shared property files."
        actions={
          <Button onClick={openCreateLease}>
            <Plus className="h-4 w-4" />
            Create Lease
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "leases", label: "Leases", count: enrichedLeases.length },
          { id: "inspections", label: "Inspection Reports", count: inspections.length },
          { id: "other", label: "Other Documents", count: otherDocs.filter((d) => !d.deleted).length },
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
      ) : tab === "leases" ? (
        enrichedLeases.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No leases yet"
            text="Create a tenancy agreement to send for digital signature."
            action={<Button onClick={openCreateLease}>Create Lease</Button>}
          />
        ) : (
          <Table
            data={enrichedLeases}
            onRowClick={(l) => setSelectedLease(l)}
            columns={[
              { key: "propertyUnit", label: "Property & Unit", sortable: true },
              { key: "tenantDisplay", label: "Tenant", sortable: true },
              { key: "status", label: "Status", render: (l) => <StatusChip status={l.statusMeta.status} label={l.statusMeta.label} /> },
              {
                key: "dates",
                label: "Term",
                render: (l) => (
                  <div className="flex items-center gap-2">
                    <span className="text-xs tabular-nums">
                      {l.start_date ? formatDate(l.start_date) : "—"} → {l.end_date ? formatDate(l.end_date) : "—"}
                    </span>
                    {l.expiringSoon && (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" /> Expiring &lt;60d
                      </Badge>
                    )}
                  </div>
                ),
              },
            ]}
            rowActions={(l) => {
              const isLocked = l.statusMeta.label === "Fully Signed";
              return (
                <div className="inline-flex flex-wrap gap-1 justify-end">
                  {l.statusMeta.label === "Draft" && (
                    <Button size="sm" variant="secondary" onClick={() => triggerToast("Lease sent for signature.", "success")}>
                      <Send className="h-3.5 w-3.5" /> Send
                    </Button>
                  )}
                  {isLocked ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSelectedLease(l);
                        setAddendumOpen(true);
                      }}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" /> Add addendum
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => openRenewLease(l)} aria-label="Edit lease">
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => openRenewLease(l)} title="Renew">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  {l.statusMeta.label !== "Terminated" && (
                    managerMode ? (
                      <LockedAction perm="manage_tenancies" target={l.propertyUnit} label="Terminate" onAction={() => setTerminateTarget(l)} />
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setTerminateTarget(l)} title="Terminate">
                        <Trash2 className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                      </Button>
                    )
                  )}
                </div>
              );
            }}
          />
        )
      ) : tab === "inspections" ? (
        inspections.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="No inspection reports yet"
            text="Move-in and move-out inspection checklists with photos will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {inspections.map((insp) => {
              const photos = Array.isArray(insp.photos) ? insp.photos : [];
              return (
                <Card key={insp.id}>
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">
                          {insp.type === "move_out" ? "Move-out Inspection" : "Move-in Inspection"}
                        </h3>
                        <p className="text-xs text-[var(--lodale-ink-muted)]">
                          {insp.location || "Property"} · {insp.date ? formatDate(insp.date) : "Scheduled"}
                        </p>
                      </div>
                      <StatusChip
                        status={String(insp.status).toLowerCase() === "completed" ? "verified" : "pending"}
                        label={insp.status || "Pending"}
                      />
                    </div>
                    {insp.notes && <p className="text-xs text-[var(--lodale-ink)]">{insp.notes}</p>}
                    {photos.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto">
                        {photos.slice(0, 4).map((url, idx) => (
                          <img key={idx} src={url} alt={`Inspection ${idx + 1}`} className="h-16 w-20 rounded-[10px] object-cover border border-[var(--lodale-border)]" />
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
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[var(--lodale-ink-muted)]">
                {showRecycle ? "Recycle Bin" : "Property Documents"}
              </span>
              <PreviewTag />
            </div>
            <Button size="sm" variant="ghost" onClick={() => setShowRecycle((s) => !s)}>
              {showRecycle ? "Back to active files" : "Recycle Bin"}
            </Button>
          </div>

          {!showRecycle && (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${dragOver
                  ? "border-[var(--lodale-primary)] bg-[var(--lodale-surface-muted)]"
                  : "border-[var(--lodale-border)] hover:border-[var(--lodale-primary)]"
                }`}
            >
              <Upload className="h-6 w-6 text-[var(--lodale-primary)]" />
              <p className="text-sm font-semibold text-[var(--lodale-ink)]">Drag and drop files here, or click to browse</p>
              <p className="text-xs text-[var(--lodale-ink-muted)]">PDF, images, or property deeds</p>
              <input type="file" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
            </label>
          )}

          {visibleDocs.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={showRecycle ? "Recycle Bin is empty" : "No uploaded documents"}
              text={showRecycle ? "Deleted documents appear here." : "Upload receipts, deeds, or house rules above."}
            />
          ) : (
            <Table
              data={visibleDocs}
              columns={[
                { key: "name", label: "Document", sortable: true },
                { key: "category", label: "Category" },
                { key: "uploadedAt", label: "Uploaded", render: (d) => formatDate(d.uploadedAt) },
                {
                  key: "sharedWithTenant",
                  label: "Shared",
                  render: (d) => (
                    <Switch
                      checked={Boolean(d.sharedWithTenant)}
                      onChange={async (val) => {
                        await updateOtherDocument(d.id, { sharedWithTenant: val });
                        setOtherDocs(await listOtherDocuments());
                        triggerToast(val ? "Shared with tenant." : "Unshared from tenant.", "info");
                      }}
                    />
                  ),
                },
              ]}
              rowActions={(d) => (
                <div className="inline-flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRenameTarget(d);
                      setRenameValue(d.name);
                    }}
                    aria-label="Rename"
                  >
                    <Edit className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await updateOtherDocument(d.id, { sharedWithTenant: !d.sharedWithTenant });
                      setOtherDocs(await listOtherDocuments());
                    }}
                    aria-label="Share"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await updateOtherDocument(d.id, { deleted: !d.deleted });
                      setOtherDocs(await listOtherDocuments());
                      triggerToast(d.deleted ? "Document restored." : "Moved to Recycle Bin.", "info");
                    }}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                  </Button>
                </div>
              )}
            />
          )}
        </div>
      )}

      {/* Lease Detail Drawer */}
      <Drawer
        isOpen={Boolean(selectedLease)}
        onClose={() => setSelectedLease(null)}
        title={selectedLease?.propertyUnit || "Lease Agreement"}
        description={`Tenant: ${selectedLease?.tenantDisplay || "—"}`}
        footer={
          <div className="flex gap-2">
            {selectedLease?.statusMeta?.label === "Fully Signed" && (
              <Button variant="secondary" onClick={() => setAddendumOpen(true)}>
                <FilePlus2 className="h-4 w-4" /> Add addendum
              </Button>
            )}
            <Button onClick={() => window.print()}>
              <Download className="h-4 w-4" /> Download
            </Button>
          </div>
        }
      >
        {selectedLease && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <StatusChip status={selectedLease.statusMeta.status} label={selectedLease.statusMeta.label} />
              {selectedLease.statusMeta.label === "Fully Signed" && (
                <Badge variant="neutral">
                  <Lock className="h-3 w-3" /> Locked
                </Badge>
              )}
            </div>

            <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-xs leading-relaxed text-[var(--lodale-ink)] space-y-2">
              <p className="font-bold">RESIDENTIAL TENANCY AGREEMENT</p>
              <p>
                This lease is entered into for <strong>{selectedLease.propertyUnit}</strong> between the Landlord and{" "}
                <strong>{selectedLease.tenantDisplay}</strong> at an agreed rent of{" "}
                <strong>{formatNaira(selectedLease.rent_amount || 0)}</strong>.
              </p>
              {selectedLease.custom_clauses && <p>{selectedLease.custom_clauses}</p>}
              {(addendums[selectedLease.id] || []).map((ad, i) => (
                <div key={i} className="mt-2 border-t border-[var(--lodale-border)] pt-2">
                  <p className="font-semibold">Addendum #{i + 1}</p>
                  <p>{ad}</p>
                </div>
              ))}
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-3">
                Signature Trail
              </h4>
              <Timeline items={signatureTrailFor(selectedLease)} />
            </div>
          </div>
        )}
      </Drawer>

      {/* Create / Renew Lease Modal */}
      <Modal
        isOpen={leaseModalOpen}
        onClose={() => setLeaseModalOpen(false)}
        title={leaseMode === "renew" ? "Renew Lease" : "Create Lease"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaseModalOpen(false)}>Cancel</Button>
            <Button loading={savingLease} onClick={handleSaveLease}>Save Lease</Button>
          </>
        }
      >
        <form onSubmit={handleSaveLease} className="space-y-4">
          <Select
            id="lease-prop"
            label="Property"
            value={leaseForm.propertyId}
            onChange={(e) => setLeaseForm((f) => ({ ...f, propertyId: e.target.value }))}
            options={[
              { value: "", label: "Select property..." },
              ...properties.map((p) => ({ value: String(p.id), label: p.title || "Property" })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input id="lease-start" label="Start Date" type="date" value={leaseForm.startDate} onChange={(e) => setLeaseForm((f) => ({ ...f, startDate: e.target.value }))} />
            <Input id="lease-end" label="End Date" type="date" value={leaseForm.endDate} onChange={(e) => setLeaseForm((f) => ({ ...f, endDate: e.target.value }))} />
          </div>
          <Input id="lease-rent" label="Rent Amount (NGN)" type="number" value={leaseForm.rentAmount} onChange={(e) => setLeaseForm((f) => ({ ...f, rentAmount: e.target.value }))} />
          <Input id="lease-clauses" label="Custom Clauses" value={leaseForm.customClauses} onChange={(e) => setLeaseForm((f) => ({ ...f, customClauses: e.target.value }))} placeholder="Optional terms or renewal notes" />
        </form>
      </Modal>

      {/* Add Addendum Modal */}
      <Modal
        isOpen={addendumOpen}
        onClose={() => setAddendumOpen(false)}
        title="Add Lease Addendum"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddendumOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!addendumText.trim() || !selectedLease) return;
                setAddendums((prev) => ({
                  ...prev,
                  [selectedLease.id]: [...(prev[selectedLease.id] || []), addendumText.trim()],
                }));
                setAddendumText("");
                setAddendumOpen(false);
                triggerToast("Addendum attached to lease.", "success");
              }}
            >
              Attach Addendum
            </Button>
          </>
        }
      >
        <Input
          id="addendum-text"
          label="Addendum Clause"
          value={addendumText}
          onChange={(e) => setAddendumText(e.target.value)}
          placeholder="Specify amended rent, parking, or utility terms..."
        />
      </Modal>

      {/* Rename Document Modal */}
      <Modal
        isOpen={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Document"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!renameTarget || !renameValue.trim()) return;
                await updateOtherDocument(renameTarget.id, { name: renameValue.trim() });
                setOtherDocs(await listOtherDocuments());
                setRenameTarget(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input id="doc-rename" label="File Name" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
      </Modal>

      {/* Terminate ConfirmDialog */}
      <ConfirmDialog
        isOpen={Boolean(terminateTarget)}
        onClose={() => setTerminateTarget(null)}
        onConfirm={handleTerminateLease}
        title="Terminate Lease"
        message={`Terminate lease for ${terminateTarget?.tenantDisplay}?`}
        confirmLabel="Terminate"
      >
        <div className="mt-3">
          <Input id="term-reason" label="Reason" value={terminateReason} onChange={(e) => setTerminateReason(e.target.value)} placeholder="Mutual agreement or breach" />
        </div>
      </ConfirmDialog>
    </div>
  );
}

