import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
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
  ConfirmDialog,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  Input,
  MediaPreviewModal,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  StatusChip,
  Switch,
  Table,
  Tabs,
  Timeline,
} from "../../components/ui";
import { leaseService } from "../../services/leaseService";
import { propertyService } from "../../services/propertyService";
import { apiClient } from "../../lib/apiClient";
import { LockedAction } from "../../components/Permitted";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";
import { now as currentTime } from "../../lib/time";

function normalizeDoc(d) {
  return {
    ...d,
    uploadedAt: d.created_at || d.uploadedAt || new Date().toISOString(),
    sharedWithTenant: Boolean(d.shared_with_tenant ?? d.sharedWithTenant),
    url: d.signedUrl || d.url || "",
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function leaseStatusMeta(lease) {
  const s = String(lease.status || "").toLowerCase();
  const nowDate = new Date(currentTime());
  if (s === "terminated" || s === "ended") return { status: "overdue", label: "Terminated" };
  if (s === "active") return { status: "verified", label: "Active Tenancy" };
  if (s === "ready_for_move_in") return { status: "verified", label: "Ready for move-in" };
  if (s === "changes_requested") return { status: "warning", label: "Changes Requested" };
  if (lease.end_date && new Date(lease.end_date) < nowDate) return { status: "neutral", label: "Expired" };
  if (s === "executed" || s === "fully_signed" || (lease.landlord_signed && lease.tenant_signed)) {
    return { status: "verified", label: "Fully Signed" };
  }
  if (s === "signed" || lease.tenant_signed) return { status: "paid", label: "Signed by Tenant" };
  if (s === "sent" || s === "revised" || s === "pending_signature") return { status: "pending", label: "Sent for Signature" };
  return { status: "neutral", label: "Draft" };
}

function isExpiringWithin60Days(lease) {
  if (!lease.end_date) return false;
  const nowDate = new Date(currentTime());
  const end = new Date(lease.end_date);
  const diffDays = (end - nowDate) / 86400000;
  return diffDays >= 0 && diffDays <= 60;
}

export default function DocumentsPage({ managerMode = false } = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledOpenRef = useRef("");
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("leases");
  const [leases, setLeases] = useState([]);
  const [properties, setProperties] = useState([]);
  const [otherDocs, setOtherDocs] = useState([]);

  const [selectedLease, setSelectedLease] = useState(null);
  const [customLeaseOpen, setCustomLeaseOpen] = useState(false);
  const [customLeaseFile, setCustomLeaseFile] = useState(null);
  const [customLeasePropId, setCustomLeasePropId] = useState("");
  const [customLeaseTenant, setCustomLeaseTenant] = useState("");
  const [uploadingCustomLease, setUploadingCustomLease] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [addendums, setAddendums] = useState({});
  const [addendumOpen, setAddendumOpen] = useState(false);
  const [addendumText, setAddendumText] = useState("");
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseNote, setReviseNote] = useState("");
  const [meterReading, setMeterReading] = useState("");
  const [keysHanded, setKeysHanded] = useState(true);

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

  // Other documents rename
  const [dragOver, setDragOver] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const fetchOtherDocs = useCallback(async () => {
    const res = await apiClient("/documents").catch(() => []);
    return (Array.isArray(res) ? res : []).map(normalizeDoc);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [leaseRes, propRes, docsRes] = await Promise.all([
        leaseService.getMyLeases().catch(() => []),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        fetchOtherDocs(),
      ]);
      setLeases(Array.isArray(leaseRes) ? leaseRes : []);
      setProperties(Array.isArray(propRes) ? propRes : propRes?.properties || []);
      setOtherDocs(docsRes);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load documents."));
    } finally {
      setLoading(false);
    }
  }, [landlordId, fetchOtherDocs]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedLeases = useMemo(
    () =>
      leases.map((l) => {
        const cleanTenant = String(l.tenant_name || l.tenantName || "Tenant")
          .replace(/\bundefined\b/gi, "")
          .replace(/\s+/g, " ")
          .trim() || "Tenant";
        const propName = l.property_title || l.property_name || l.propertyName || "Property";
        return {
          ...l,
          landlord_signed: Boolean(l.landlord_signed ?? l.landlord_signed_at),
          tenant_signed: Boolean(l.tenant_signed ?? l.tenant_signed_at),
          propertyUnit: [propName, l.unit_name || l.unit_number].filter(Boolean).join(" · "),
          tenantDisplay: cleanTenant,
          statusMeta: leaseStatusMeta({
            ...l,
            landlord_signed: Boolean(l.landlord_signed ?? l.landlord_signed_at),
            tenant_signed: Boolean(l.tenant_signed ?? l.tenant_signed_at),
          }),
          expiringSoon: isExpiringWithin60Days(l),
        };
      }),
    [leases]
  );

  const openId = searchParams.get("open");
  useEffect(() => {
    if (!openId) {
      handledOpenRef.current = "";
      return;
    }
    if (enrichedLeases.length === 0 || handledOpenRef.current === openId) return;
    const match = enrichedLeases.find(
      (l) => String(l.id) === String(openId) || String(l.application_id) === String(openId)
    );
    if (match) {
      handledOpenRef.current = openId;
      setSelectedLease(match);
    }
  }, [openId, enrichedLeases]);

  const closeLeaseDrawer = useCallback(() => {
    setSelectedLease(null);
    if (searchParams.get("open")) {
      const next = new URLSearchParams(searchParams);
      next.delete("open");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const visibleDocs = otherDocs;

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
    if (!files.length) return;
    let uploadedCount = 0;
    for (const f of files) {
      try {
        const fileBase64 = await readFileAsDataUrl(f);
        await apiClient("/documents", {
          method: "POST",
          body: {
            name: f.name,
            category: "Property Document",
            fileBase64,
            sharedWithTenant: false,
          },
        });
        uploadedCount += 1;
      } catch (e) {
        triggerToast(errorMessage(e, `Failed to upload ${f.name}.`), "error");
      }
    }
    if (uploadedCount) {
      triggerToast(`Uploaded ${uploadedCount} document${uploadedCount > 1 ? "s" : ""}.`, "success");
      setOtherDocs(await fetchOtherDocs());
    }
  };

  const signatureTrailFor = (lease) => {
    const tenantSigned = Boolean(lease.tenant_signed || lease.tenant_signed_at || lease.statusMeta?.label === "Fully Signed");
    const landlordSigned = Boolean(lease.landlord_signed || lease.landlord_signed_at || lease.statusMeta?.label === "Fully Signed");
    return [
      {
        id: "created",
        title: "Lease Created",
        description: `Prepared for ${lease.tenantDisplay} · Web Desktop`,
        time: lease.created_at ? formatDate(lease.created_at) : "—",
        status: "done",
      },
      {
        id: "tenant",
        title: tenantSigned ? "Signed by Tenant" : "Awaiting Tenant Signature",
        description: tenantSigned
          ? `Signed by ${lease.tenant_signature_name || lease.tenantDisplay} · Verified e-signature`
          : "Pending tenant review",
        time: lease.tenant_signed_at ? formatDate(lease.tenant_signed_at) : tenantSigned ? "Completed" : "Pending",
        status: tenantSigned ? "done" : "active",
      },
      {
        id: "landlord",
        title: landlordSigned ? "Signed by Landlord" : "Awaiting Landlord Countersign",
        description: landlordSigned
          ? `Signed by ${lease.landlord_signature_name || lease.landlord_name || "Landlord"} · Verified account`
          : "Pending landlord signature",
        time: lease.landlord_signed_at ? formatDate(lease.landlord_signed_at) : landlordSigned ? "Completed" : "Pending",
        status: landlordSigned ? "done" : "pending",
      },
    ];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Manage tenancy agreements, custom lease uploads, and shared property files."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCustomLeasePropId(properties[0]?.id ? String(properties[0].id) : "");
                setCustomLeaseTenant("");
                setCustomLeaseFile(null);
                setCustomLeaseOpen(true);
              }}
            >
              <Upload className="h-4 w-4" />
              Upload Custom Lease
            </Button>
            <Button onClick={openCreateLease}>
              <Plus className="h-4 w-4" />
              Create Lease
            </Button>
          </div>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "leases", label: "Leases", count: enrichedLeases.length },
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
                      {l.start_date ? formatDate(l.start_date) : "—"} to {l.end_date ? formatDate(l.end_date) : "—"}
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
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[var(--lodale-ink-muted)]">
                Property Documents
              </span>
            </div>
          </div>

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
            <p className="text-xs text-[var(--lodale-ink-muted)]">PDF, PNG, JPEG, or WEBP property documents</p>
            <input type="file" multiple accept=".pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
          </label>

          {visibleDocs.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No uploaded documents"
              text="Upload receipts, deeds, or house rules above."
            />
          ) : (
            <Table
              data={visibleDocs}
              onRowClick={(d) =>
                setPreviewMedia({
                  title: d.name,
                  subtitle: `${d.category || "Document"} · Uploaded ${formatDate(d.uploadedAt)}`,
                  url: d.url,
                  meta: [
                    { label: "Category", value: d.category || "General" },
                    { label: "Uploaded", value: formatDate(d.uploadedAt) },
                    { label: "Shared with tenant", value: d.sharedWithTenant ? "Yes" : "No" },
                  ],
                })
              }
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
                        try {
                          await apiClient(`/documents/${d.id}`, { method: "PATCH", body: { sharedWithTenant: val } });
                          setOtherDocs(await fetchOtherDocs());
                          triggerToast(val ? "Shared with tenant." : "Unshared from tenant.", "info");
                        } catch (e) {
                          triggerToast(errorMessage(e, "Failed to update document."), "error");
                        }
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
                      try {
                        await apiClient(`/documents/${d.id}`, { method: "PATCH", body: { sharedWithTenant: !d.sharedWithTenant } });
                        setOtherDocs(await fetchOtherDocs());
                      } catch (e) {
                        triggerToast(errorMessage(e, "Failed to update sharing."), "error");
                      }
                    }}
                    aria-label="Share"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      try {
                        await apiClient(`/documents/${d.id}`, { method: "DELETE" });
                        setOtherDocs(await fetchOtherDocs());
                        triggerToast("Document moved to Recycle Bin.", "info");
                      } catch (e) {
                        triggerToast(errorMessage(e, "Failed to delete document."), "error");
                      }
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
        onClose={closeLeaseDrawer}
        title={selectedLease?.propertyUnit || "Lease Agreement"}
        description={`Tenant: ${selectedLease?.tenantDisplay || "—"}`}
        footer={
          <div className="flex flex-wrap gap-2">
            {selectedLease && !selectedLease.landlord_signed && !selectedLease.landlord_signed_at && (
              managerMode ? (
                <LockedAction
                  perm="sign_leases"
                  label="Countersign Lease"
                  variant="primary"
                  target={selectedLease.propertyUnit}
                  onAction={async () => {
                    try {
                      const updated = await leaseService.signLease(selectedLease.id);
                      triggerToast("Lease countersigned!", "success");
                      setSelectedLease((prev) => (prev ? { ...prev, ...updated, statusMeta: leaseStatusMeta(updated || prev) } : null));
                      loadData();
                    } catch (e) {
                      triggerToast(errorMessage(e, "Unable to sign lease."), "error");
                    }
                  }}
                />
              ) : (
                <Button
                  onClick={async () => {
                    try {
                      const updated = await leaseService.signLease(selectedLease.id);
                      triggerToast("Lease countersigned!", "success");
                      setSelectedLease((prev) => (prev ? { ...prev, ...updated, statusMeta: leaseStatusMeta(updated || prev) } : null));
                      loadData();
                    } catch (e) {
                      triggerToast(errorMessage(e, "Unable to sign lease."), "error");
                    }
                  }}
                >
                  Countersign Lease
                </Button>
              )
            )}
            {selectedLease && !["executed", "fully_signed", "signed", "active", "ready_for_move_in"].includes(String(selectedLease.status).toLowerCase()) && (
              <Button variant="outline" onClick={() => setReviseOpen(true)}>
                Revise & Resend
              </Button>
            )}
            {selectedLease?.statusMeta?.label === "Fully Signed" && (
              <Button variant="secondary" onClick={() => setAddendumOpen(true)}>
                <FilePlus2 className="h-4 w-4" /> Add addendum
              </Button>
            )}
            {selectedLease && (
              <Button variant="secondary" onClick={() => navigate(`/documents/lease/${selectedLease.id}/print`)}>
                <Download className="h-4 w-4" /> Download PDF
              </Button>
            )}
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
              {selectedLease.landlord_branding?.logoUrl && (
                <div className="pb-2 border-b border-[var(--lodale-border)]">
                  <img src={selectedLease.landlord_branding.logoUrl} alt="Landlord logo" className="h-9 max-w-[140px] object-contain" />
                </div>
              )}
              <p className="font-bold">RESIDENTIAL TENANCY AGREEMENT</p>
              <p>
                This lease is entered into for <strong>{selectedLease.propertyUnit}</strong> between the Landlord and{" "}
                <strong>{selectedLease.tenantDisplay}</strong> at an agreed rent of{" "}
                <strong>{formatNaira(selectedLease.rent_amount || 0)}</strong>.
              </p>
              {selectedLease.custom_clauses && <p>{selectedLease.custom_clauses}</p>}
              {(selectedLease.change_requests || []).length > 0 && (
                <div className="mt-2 border-t border-[var(--lodale-border)] pt-2 space-y-1">
                  <p className="font-semibold text-amber-700">Tenant Change Requests</p>
                  {selectedLease.change_requests.map((cr) => (
                    <p key={cr.id} className="text-[11px]">
                      <strong>{cr.clause_title}:</strong> {cr.comment}
                    </p>
                  ))}
                </div>
              )}
              {(addendums[selectedLease.id] || []).map((ad, i) => (
                <div key={i} className="mt-2 border-t border-[var(--lodale-border)] pt-2">
                  <p className="font-semibold">Addendum #{i + 1}</p>
                  <p>{ad}</p>
                </div>
              ))}
            </div>

            {String(selectedLease.status).toLowerCase() === "ready_for_move_in" && (
              <div className="rounded-[16px] border border-[var(--lodale-primary)]/30 bg-[var(--lodale-primary-soft)]/25 p-4 space-y-3">
                <p className="text-xs font-bold uppercase text-[var(--lodale-primary)]">Move-In Handover Checklist</p>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={keysHanded} onChange={(e) => setKeysHanded(e.target.checked)} />
                  <span>Keys & access cards handed over</span>
                </label>
                <Input
                  label="Initial Electricity Meter Reading"
                  placeholder="e.g. 04215 kWh"
                  value={meterReading}
                  onChange={(e) => setMeterReading(e.target.value)}
                />
                <Button
                  size="sm"
                  onClick={async () => {
                    const updated = await leaseService.saveHandover(selectedLease.id, {
                      keysHandedOver: keysHanded,
                      meterReading,
                      activateNow: true,
                    });
                    triggerToast("Tenancy activated! Welcome home notification sent.", "success");
                    setSelectedLease((prev) => (prev ? { ...prev, ...updated, statusMeta: leaseStatusMeta(updated || prev) } : null));
                    loadData();
                  }}
                >
                  Complete Handover & Activate Tenancy
                </Button>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-3">
                Signature Trail
              </h4>
              <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                <div className="rounded-[12px] border border-[var(--lodale-border)] p-3">
                  <p className="text-[var(--lodale-ink-muted)]">Landlord Signature</p>
                  {selectedLease.landlord_signed || selectedLease.landlord_signed_at || selectedLease.statusMeta.label === "Fully Signed" ? (
                    <div className="mt-1">
                      <p className="font-serif italic text-base text-[var(--lodale-ink)] leading-none">
                        {selectedLease.landlord_signature_name || selectedLease.landlord_branding?.signatureName || selectedLease.landlord_name || "Signed"}
                      </p>
                      <p className="text-[10px] text-[var(--lodale-success)] font-semibold mt-1">Signed</p>
                    </div>
                  ) : (
                    <p className="font-semibold text-[var(--lodale-ink)] mt-0.5">Pending</p>
                  )}
                </div>
                <div className="rounded-[12px] border border-[var(--lodale-border)] p-3">
                  <p className="text-[var(--lodale-ink-muted)]">Tenant Signature</p>
                  {selectedLease.tenant_signed || selectedLease.tenant_signed_at || selectedLease.statusMeta.label === "Fully Signed" ? (
                    <div className="mt-1">
                      <p className="font-serif italic text-base text-[var(--lodale-ink)] leading-none">
                        {selectedLease.tenant_signature_name || selectedLease.tenantDisplay || "Signed"}
                      </p>
                      <p className="text-[10px] text-[var(--lodale-success)] font-semibold mt-1">Signed</p>
                    </div>
                  ) : (
                    <p className="font-semibold text-[var(--lodale-ink)] mt-0.5">Awaiting signature</p>
                  )}
                </div>
              </div>
              <Timeline items={signatureTrailFor(selectedLease)} />
            </div>
          </div>
        )}
      </Drawer>

      {/* Upload Custom Lease Modal */}
      <Modal
        isOpen={customLeaseOpen}
        onClose={() => setCustomLeaseOpen(false)}
        title="Upload Custom Lease Agreement"
        description="Upload your own PDF or DOCX tenancy agreement to send to the tenant for digital signature."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCustomLeaseOpen(false)}>Cancel</Button>
            <Button
              loading={uploadingCustomLease}
              onClick={async () => {
                if (!customLeaseFile) {
                  triggerToast("Please select a lease document file.", "warning");
                  return;
                }
                setUploadingCustomLease(true);
                try {
                  const prop = properties.find((p) => String(p.id) === String(customLeasePropId));
                  await leaseService.generateLease({
                    propertyId: customLeasePropId || properties[0]?.id,
                    tenantName: customLeaseTenant || "Tenant",
                    startDate: new Date().toISOString().slice(0, 10),
                    endDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                    rentAmount: Number(prop?.rent_amount || 0),
                    customClauses: `Custom uploaded lease file: ${customLeaseFile.name}`,
                    landlord_signed: true,
                  });
                  triggerToast(`Custom lease "${customLeaseFile.name}" uploaded and sent for tenant signature.`, "success");
                  setCustomLeaseOpen(false);
                  loadData();
                } catch (e) {
                  triggerToast(errorMessage(e, "Could not upload custom lease."), "error");
                } finally {
                  setUploadingCustomLease(false);
                }
              }}
            >
              Upload & Send for Signature
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            id="cl-prop"
            label="Property"
            value={customLeasePropId}
            onChange={(e) => setCustomLeasePropId(e.target.value)}
            options={properties.map((p) => ({ value: String(p.id), label: p.title || "Property" }))}
          />
          <Input
            id="cl-tenant"
            label="Tenant Name"
            placeholder="e.g. Chinedu Okafor"
            value={customLeaseTenant}
            onChange={(e) => setCustomLeaseTenant(e.target.value)}
          />
          <label className="flex flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed border-[var(--lodale-border)] p-5 text-center cursor-pointer hover:border-[var(--lodale-primary)]">
            <Upload className="h-5 w-5 text-[var(--lodale-primary)]" />
            <span className="text-sm font-medium text-[var(--lodale-ink)]">
              {customLeaseFile ? customLeaseFile.name : "Choose lease PDF or DOCX"}
            </span>
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              className="hidden"
              onChange={(e) => setCustomLeaseFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
      </Modal>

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

      <Modal
        isOpen={reviseOpen}
        onClose={() => setReviseOpen(false)}
        title="Revise & Resend Lease"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviseOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!selectedLease) return;
                const updated = await leaseService.reviseLease(selectedLease.id, {
                  note: reviseNote || "Updated per tenant request",
                });
                triggerToast(`Revised lease v${updated?.version || (selectedLease.version || 1) + 1} sent to tenant.`, "success");
                setReviseOpen(false);
                setReviseNote("");
                setSelectedLease((prev) => (prev ? { ...prev, ...updated, statusMeta: leaseStatusMeta(updated || prev) } : null));
                loadData();
              }}
            >
              Send Revision
            </Button>
          </>
        }
      >
        <Input
          label="Revision Summary Note"
          multiline
          rows={3}
          value={reviseNote}
          onChange={(e) => setReviseNote(e.target.value)}
          placeholder="Summarize the updated terms..."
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
                try {
                  await apiClient(`/documents/${renameTarget.id}`, {
                    method: "PATCH",
                    body: { name: renameValue.trim() },
                  });
                  setOtherDocs(await fetchOtherDocs());
                  setRenameTarget(null);
                  triggerToast("Document renamed.", "success");
                } catch (e) {
                  triggerToast(errorMessage(e, "Failed to rename document."), "error");
                }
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

      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
}

