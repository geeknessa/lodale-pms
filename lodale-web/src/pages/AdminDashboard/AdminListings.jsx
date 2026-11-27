import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, FileText, Home, PauseCircle, ShieldCheck, Star } from "lucide-react";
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
  formatPropertyType,
  Input,
  MediaPreviewModal,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import AdminRequests from "./AdminRequests";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

function listingChip(status = "") {
  const s = String(status).toLowerCase();
  if (s === "approved" || s === "active" || s === "live") return { status: "verified", label: "Live" };
  if (s === "paused" || s === "suspended") return { status: "pending", label: "Paused" };
  if (s === "rejected") return { status: "overdue", label: "Rejected" };
  if (s === "rented" || s === "occupied") return { status: "info", label: "Rented" };
  return { status: "pending", label: "Pending" };
}

function detectFraudSignals(prop, allProps) {
  const signals = [];
  if (prop.landlord_verified === false || prop.landlord_id_status === "pending") {
    signals.push("Unverified landlord");
  }
  const sameAddress = allProps.filter(
    (other) => other.id !== prop.id && other.address_line1 && other.address_line1 === prop.address_line1
  );
  if (sameAddress.length > 0) signals.push("Address already listed");

  const cityPeers = allProps.filter((o) => o.city && o.city === prop.city && Number(o.rent_amount) > 0);
  if (cityPeers.length >= 2 && Number(prop.rent_amount) > 0) {
    const avg = cityPeers.reduce((s, o) => s + Number(o.rent_amount), 0) / cityPeers.length;
    if (Number(prop.rent_amount) < avg * 0.45) signals.push("Rent far below area average");
  }
  if (prop.reused_photos_flag) signals.push("Reused photos");
  return signals;
}

export default function AdminListings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "flagged" ? "flagged" : "all";
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [listings, setListings] = useState([]);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [featuredIds, setFeaturedIds] = useState({});
  const [autoPaused, setAutoPaused] = useState(false);

  const [statusFilter, setStatusFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [landlordFilter, setLandlordFilter] = useState("");
  const [reportedOnly, setReportedOnly] = useState(false);

  const [pauseTarget, setPauseTarget] = useState(null);
  const [pauseReason, setPauseReason] = useState("");
  const [selectedListing, setSelectedListing] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [previewMedia, setPreviewMedia] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [pubRes, pendRes, reqRes, settingsRes] = await Promise.all([
        adminService.getAllProperties().catch(() => []),
        adminService.getPendingProperties().catch(() => []),
        adminService.getPendingRequests().catch(() => []),
        apiClient("/admin/settings").catch(() => []),
      ]);
      const listingRules = (Array.isArray(settingsRes) ? settingsRes : []).find((s) => s.section === "listing_rules");
      setAutoPaused(Boolean(listingRules?.current_value?.autoApprovalPaused));
      const pub = Array.isArray(pubRes) ? pubRes : pubRes?.properties || [];
      const pend = Array.isArray(pendRes) ? pendRes : pendRes?.properties || [];
      const reqs = Array.isArray(reqRes) ? reqRes : [];
      const mergedMap = new Map();
      for (const p of [...pub, ...pend]) mergedMap.set(String(p.id), p);
      setListings([...mergedMap.values()]);
      setFlaggedCount(pend.length + reqs.length);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load listings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cities = useMemo(() => {
    const set = [...new Set(listings.map((l) => l.city).filter(Boolean))];
    return [{ value: "all", label: "All Cities" }, ...set.map((c) => ({ value: c, label: c }))];
  }, [listings]);

  const enriched = useMemo(
    () =>
      listings.map((l) => {
        let parsedImages = [];
        if (Array.isArray(l.images)) {
          parsedImages = l.images;
        } else if (typeof l.images === "string" && l.images.trim()) {
          try {
            const p = JSON.parse(l.images);
            parsedImages = Array.isArray(p) ? p : [];
          } catch {
            parsedImages = [];
          }
        }
        const galleryList =
          Array.isArray(l.gallery_images) && l.gallery_images.length > 0
            ? l.gallery_images
            : parsedImages;
        const coverImg = l.cover_image || l.coverImage || galleryList[0] || "";
        const docUrl = l.ownership_doc_url || l.ownershipDocUrl || l.ownership_proof_url || "";
        const docLabel =
          (l.ownership_doc_type || l.ownershipDocType || "").trim() ||
          (l.ownership_doc || l.ownershipDoc || "").replace(/^\s*\((.+)\)\s*$/, "$1").trim() ||
          "Ownership Proof / Deed";
        const landlordName = l.landlord_name || l.landlord?.name || "";
        const landlordEmail = l.landlord_email || l.landlord?.email || "";
        return {
          ...l,
          images: galleryList,
          cover_image: coverImg,
          landlord_name: landlordName,
          landlord_email: landlordEmail,
          ownership_doc_url: docUrl,
          ownership_doc_label: docLabel,
          created_at: l.created_at || l.submittedAt,
          chip: listingChip(l.rawStatus || l.status),
          signals: detectFraudSignals(l, listings),
          reportsCount: Number(l.reports_count || 0),
        };
      }),
    [listings]
  );

  const filtered = useMemo(() => {
    const llq = landlordFilter.trim().toLowerCase();
    return enriched.filter((l) => {
      if (statusFilter !== "all" && l.chip.label.toLowerCase() !== statusFilter) return false;
      if (cityFilter !== "all" && l.city !== cityFilter) return false;
      if (llq && !`${l.title || ""} ${l.city || ""} ${l.landlord_name || ""} ${l.landlord_email || ""}`.toLowerCase().includes(llq)) return false;
      if (reportedOnly && l.reportsCount === 0 && l.signals.length === 0) return false;
      return true;
    });
  }, [enriched, statusFilter, cityFilter, landlordFilter, reportedOnly]);

  const handlePause = async () => {
    if (!pauseTarget || !pauseReason.trim()) {
      triggerToast("Enter a reason shown to the landlord.", "error");
      return;
    }
    try {
      await apiClient(`/admin/properties/${pauseTarget.id}/status`, {
        method: "PATCH",
        body: { status: "suspended", reason: pauseReason.trim() },
      });
      triggerToast(`Listing "${pauseTarget.title}" paused and landlord notified.`, "info");
      setPauseTarget(null);
      setPauseReason("");
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to update listing."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Listings" description="Monitor live listings, flagged submissions, and property requests." />

      <Tabs
        activeId={activeTab}
        onChange={(next) => setSearchParams(next === "flagged" ? { tab: "flagged" } : {})}
        tabs={[
          { id: "all", label: "All listings", count: listings.length },
          { id: "flagged", label: "Flagged for review", count: flaggedCount },
        ]}
      />

      {activeTab === "flagged" ? (
        <AdminRequests embedded />
      ) : (
        <>
          <FilterBar
            search={landlordFilter}
            onSearchChange={setLandlordFilter}
            searchPlaceholder="Search title, city, or landlord..."
            activeCount={(statusFilter !== "all" ? 1 : 0) + (cityFilter !== "all" ? 1 : 0) + (reportedOnly ? 1 : 0) + (landlordFilter ? 1 : 0)}
            onClear={() => {
              setStatusFilter("all");
              setCityFilter("all");
              setLandlordFilter("");
              setReportedOnly(false);
            }}
            moreContent={
              <Checkbox
                checked={reportedOnly}
                onChange={() => setReportedOnly((r) => !r)}
                label="Reported / Flagged only"
              />
            }
          >
            <div className="w-full md:w-36">
              <Select
                id="lst-status"
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "pending", label: "Pending" },
                  { value: "live", label: "Live" },
                  { value: "paused", label: "Paused" },
                  { value: "rejected", label: "Rejected" },
                  { value: "rented", label: "Rented" },
                ]}
              />
            </div>
            <div className="w-full md:w-36">
              <Select id="lst-city" label="City" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} options={cities} />
            </div>
          </FilterBar>

          {err && (
            <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
                <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
              </div>
            </Card>
          )}

          {loading ? (
            <SkeletonTable rows={6} />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Building2} title="No listings match" text="Adjust your filters to view other properties." />
          ) : (
            <Table
              data={filtered}
              onRowClick={(l) => {
                setSelectedListing(l);
                setRejectNote("");
              }}
              columns={[
                {
                  key: "title",
                  label: "Property",
                  sortable: true,
                  render: (l) => (
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-12 rounded-[8px] bg-[var(--lodale-surface-muted)] overflow-hidden flex items-center justify-center shrink-0">
                        {l.cover_image ? (
                          <img src={l.cover_image} alt={l.title} className="h-full w-full object-cover" />
                        ) : (
                          <Home className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{l.title}</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)] truncate">
                          {[
                            formatPropertyType(l.property_type || l.type, ""),
                            Number(l.units_count) > 1 ? `${l.units_count} units` : `${l.bedrooms || 1}B/${l.bathrooms || 1}B`,
                            l.landlord_name || "Landlord",
                            l.city || "Nigeria",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                  ),
                },
                { key: "rent_amount", label: "Rent", numeric: true, sortable: true, render: (l) => formatNaira(l.rent_amount || 0) },
                { key: "status", label: "Status", render: (l) => <StatusChip status={l.chip.status} label={l.chip.label} /> },
                {
                  key: "approval_mode",
                  label: "Auto / Manual",
                  render: (l) => {
                    const isPendingOrRejected = l.chip.label === "Pending" || l.chip.label === "Rejected";
                    const isManualApproved = l.chip.label === "Live" && l.approval_type === "manual";
                    return (
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={isPendingOrRejected ? "warning" : isManualApproved ? "info" : "verified"}>
                          {isPendingOrRejected
                            ? "Manual review"
                            : isManualApproved
                              ? "Manually approved"
                              : "Auto-approved"}
                        </Badge>
                        {l.reportsCount > 0 && <Badge variant="danger">{l.reportsCount} reports</Badge>}
                      </div>
                    );
                  },
                },
                { key: "created_at", label: "Listed", render: (l) => (l.created_at ? formatDate(l.created_at) : "—") },
              ]}
              rowActions={(l) => (
                <div className="inline-flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const next = !featuredIds[l.id];
                      setFeaturedIds((f) => ({ ...f, [l.id]: next }));
                      triggerToast(next ? "Listing featured." : "Removed from featured.", "info");
                    }}
                    aria-label="Feature listing"
                  >
                    <Star className={`h-3.5 w-3.5 ${featuredIds[l.id] ? "fill-[var(--lodale-warning)] text-[var(--lodale-warning)]" : ""}`} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPauseTarget(l)} aria-label="Pause or take down">
                    <PauseCircle className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                  </Button>
                </div>
              )}
            />
          )}

          <Modal
            isOpen={Boolean(pauseTarget)}
            onClose={() => setPauseTarget(null)}
            title={`Pause / Take Down: ${pauseTarget?.title || ""}`}
            footer={
              <>
                <Button variant="secondary" onClick={() => setPauseTarget(null)}>Cancel</Button>
                <Button variant="danger" onClick={handlePause}>Pause Listing</Button>
              </>
            }
          >
            <Input id="lst-pause-reason" label="Reason (shown to landlord)" value={pauseReason} onChange={(e) => setPauseReason(e.target.value)} placeholder="Duplicate listing, misleading photos, or unverified ownership" />
          </Modal>

          <Drawer
            isOpen={Boolean(selectedListing)}
            onClose={() => setSelectedListing(null)}
            title={selectedListing?.title || "Listing Details"}
            description={`${selectedListing?.city || ""} · ${selectedListing?.landlord_name || "Landlord"}`}
            footer={
              selectedListing && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const next = !featuredIds[selectedListing.id];
                      setFeaturedIds((f) => ({ ...f, [selectedListing.id]: next }));
                      triggerToast(next ? "Listing featured." : "Removed from featured.", "info");
                    }}
                  >
                    <Star className="h-3.5 w-3.5" />
                    {featuredIds[selectedListing.id] ? "Unfeature" : "Feature"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPauseTarget(selectedListing);
                      setSelectedListing(null);
                    }}
                  >
                    Pause
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      if (!rejectNote.trim()) {
                        triggerToast("Enter a rejection reason.", "error");
                        return;
                      }
                      await apiClient(`/admin/properties/${selectedListing.id}/status`, {
                        method: "PATCH",
                        body: { status: "rejected", reason: rejectNote.trim() },
                      });
                      triggerToast("Listing rejected.", "info");
                      setSelectedListing(null);
                      loadData();
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      await apiClient(`/admin/properties/${selectedListing.id}/status`, {
                        method: "PATCH",
                        body: { status: "approved", reason: rejectNote.trim() || "Verified" },
                      });
                      triggerToast("Listing approved and live.", "success");
                      setSelectedListing(null);
                      loadData();
                    }}
                  >
                    Approve
                  </Button>
                </div>
              )
            }
          >
            {selectedListing && (
              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  {(Array.isArray(selectedListing.images) && selectedListing.images.length > 0
                    ? selectedListing.images
                    : selectedListing.cover_image
                      ? [selectedListing.cover_image]
                      : []
                  )
                    .slice(0, 4)
                    .map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setPreviewMedia({
                            title: `${selectedListing.title} · Photo ${idx + 1}`,
                            subtitle: selectedListing.city || "Property Photo",
                            url: src,
                            kind: "image",
                          })
                        }
                        className="group relative overflow-hidden rounded-[12px] border border-[var(--lodale-border)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
                      >
                        <img
                          src={src}
                          alt={`${selectedListing.title} photo ${idx + 1}`}
                          className="h-28 w-full object-cover transition-transform group-hover:scale-105"
                        />
                      </button>
                    ))}
                </div>

                <div className="rounded-[14px] border border-[var(--lodale-border)] p-3.5 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">Landlord</p>
                  <p className="font-semibold text-[var(--lodale-ink)]">{selectedListing.landlord_name || "—"}</p>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    {[selectedListing.landlord_email, selectedListing.address_line1, selectedListing.city, selectedListing.state].filter(Boolean).join(" · ")}
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--lodale-border)] p-3.5 space-y-2 text-xs">
                  <p className="font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">Property Specifications</p>
                  <div className="flex justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Type</span>
                    <span className="font-medium text-[var(--lodale-ink)]">{formatPropertyType(selectedListing.property_type || selectedListing.type, "Residential")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Units & Layout</span>
                    <span className="font-medium text-[var(--lodale-ink)]">
                      {Number(selectedListing.units_count) > 1
                        ? `${selectedListing.units_count} units (${selectedListing.vacant_units_count ?? selectedListing.units_count} vacant) · `
                        : ""}
                      {selectedListing.bedrooms || 1} Beds · {selectedListing.bathrooms || 1} Baths
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Rent</span>
                    <span className="font-bold text-[var(--lodale-primary)] tabular-nums">
                      {formatNaira(selectedListing.rent_amount || 0)}/yr{Number(selectedListing.units_count) > 1 ? " per unit" : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Minimum income</span>
                    <span className="font-medium text-[var(--lodale-ink)]">{selectedListing.minimum_income_required || "No Minimum Income"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Guarantor / Employment</span>
                    <span className="font-medium text-[var(--lodale-ink)]">
                      {selectedListing.requires_guarantor ? "Guarantor required" : "No guarantor"} · {selectedListing.employment_requirement || "Any Employment"}
                    </span>
                  </div>
                  {selectedListing.description && (
                    <p className="pt-2 border-t border-[var(--lodale-border)] text-[var(--lodale-ink)] leading-relaxed">
                      {selectedListing.description}
                    </p>
                  )}
                </div>

                <div className="rounded-[14px] border border-[var(--lodale-border)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" /> Auto-Approval Status
                    </p>
                    <Badge variant={autoPaused ? "warning" : "verified"}>
                      Engine: {autoPaused ? "Paused" : "Active"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--lodale-ink-muted)]">Approval Path</span>
                    <Badge
                      variant={
                        selectedListing.chip?.label === "Pending" || selectedListing.chip?.label === "Rejected"
                          ? "warning"
                          : selectedListing.approval_type === "manual"
                            ? "info"
                            : "verified"
                      }
                    >
                      {selectedListing.chip?.label === "Pending" || selectedListing.chip?.label === "Rejected"
                        ? "Manual Review Required"
                        : selectedListing.approval_type === "manual"
                          ? "Manually Approved"
                          : "Auto-approved"}
                    </Badge>
                  </div>
                </div>

                <div className="rounded-[14px] border border-[var(--lodale-border)] p-3.5 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" /> Uploaded Documents
                  </p>
                  {selectedListing.ownership_doc_url || (Array.isArray(selectedListing.documents) && selectedListing.documents.length > 0) ? (
                    <div className="space-y-2">
                      {(Array.isArray(selectedListing.documents) && selectedListing.documents.length > 0
                        ? selectedListing.documents
                        : [
                          {
                            name: selectedListing.ownership_doc_label || selectedListing.ownership_doc_type || "Ownership Proof / Deed",
                            url: selectedListing.ownership_doc_url,
                          },
                        ]
                      ).map((doc, idx) => {
                        const isImageDoc =
                          typeof doc.url === "string" &&
                          (doc.url.toLowerCase().startsWith("data:image/") || /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(doc.url));
                        return (
                          <div key={idx} className="space-y-2">
                            {isImageDoc && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewMedia({
                                    title: doc.name || `Document ${idx + 1}`,
                                    subtitle: `Property: ${selectedListing.title} · Uploaded by ${selectedListing.landlord_name || "Landlord"}`,
                                    url: doc.url,
                                    kind: "image",
                                    meta: [
                                      { label: "Property", value: selectedListing.title },
                                      { label: "Landlord", value: selectedListing.landlord_name || "—" },
                                      { label: "File", value: doc.name || "Ownership Document" },
                                    ],
                                  })
                                }
                                className="block w-full overflow-hidden rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] cursor-pointer hover:opacity-95 transition-opacity"
                              >
                                <img
                                  src={doc.url}
                                  alt={doc.name || "Uploaded ownership document"}
                                  className="max-h-48 w-full object-contain bg-white"
                                />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewMedia({
                                  title: doc.name || `Document ${idx + 1}`,
                                  subtitle: `Property: ${selectedListing.title} · Uploaded by ${selectedListing.landlord_name || "Landlord"}`,
                                  url: doc.url,
                                  kind: isImageDoc ? "image" : undefined,
                                  meta: [
                                    { label: "Property", value: selectedListing.title },
                                    { label: "Landlord", value: selectedListing.landlord_name || "—" },
                                    { label: "File", value: doc.name || "Ownership Document" },
                                  ],
                                })
                              }
                              className="flex w-full items-center justify-between rounded-[10px] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs text-left hover:bg-[var(--lodale-border)]/40 transition-colors cursor-pointer"
                            >
                              <span className="font-medium text-[var(--lodale-ink)] truncate">{doc.name || `Document ${idx + 1}`}</span>
                              <span className="font-semibold text-[var(--lodale-primary)] shrink-0">View full document</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewMedia({
                          title: "Title / Ownership Verification",
                          subtitle: `Property: ${selectedListing.title}`,
                          meta: [
                            { label: "Landlord", value: selectedListing.landlord_name || "—" },
                            { label: "ID Status", value: selectedListing.landlord_verified === false ? "Pending" : "ID Verified" },
                            { label: "Document Status", value: selectedListing.landlord_verified === false ? "Pending upload" : "On file" },
                          ],
                        })
                      }
                      className="flex w-full items-center justify-between rounded-[10px] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs text-left hover:bg-[var(--lodale-border)]/40 transition-colors cursor-pointer"
                    >
                      <span className="text-[var(--lodale-ink)]">Title / Ownership Verification</span>
                      <Badge variant={selectedListing.landlord_verified === false ? "warning" : "verified"}>
                        {selectedListing.landlord_verified === false ? "Pending upload" : "View on file"}
                      </Badge>
                    </button>
                  )}
                </div>

                {selectedListing.signals?.length > 0 && (
                  <div className="rounded-[14px] border border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)] p-3.5 space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--lodale-ink)]">Fraud & review signals</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedListing.signals.map((sig) => (
                        <Badge key={sig} variant="warning">{sig}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] mb-2">
                    Units & Annual Rent
                  </p>
                  <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-3.5">
                    {Array.isArray(selectedListing.units) && selectedListing.units.length > 0 ? (
                      selectedListing.units.map((u, idx) => (
                        <div key={u.id || idx} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                          <div>
                            <span className="font-medium text-[var(--lodale-ink)]">{u.unit_name || u.name || `Unit ${idx + 1}`}</span>
                            <span className="ml-2 text-[11px] text-[var(--lodale-ink-muted)]">
                              ({u.bedrooms || 1}B / {u.bathrooms || 1}B · {u.status || u.occupancy || "vacant"})
                            </span>
                          </div>
                          <span className="tabular-nums font-semibold">{formatNaira(u.annual_rent || u.rent_amount || selectedListing.rent_amount || 0)}</span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-center justify-between py-2.5 text-xs">
                        <span className="font-medium text-[var(--lodale-ink)]">Base Rent</span>
                        <span className="tabular-nums font-semibold">{formatNaira(selectedListing.rent_amount || 0)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {Array.isArray(selectedListing.house_rules) && selectedListing.house_rules.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] mb-2">House Rules</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedListing.house_rules.map((r) => (
                        <Badge key={r} variant="neutral">{r}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {Array.isArray(selectedListing.amenities) && selectedListing.amenities.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] mb-2">Amenities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedListing.amenities.map((a) => (
                        <Badge key={a} variant="info">{a}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                <Input
                  id="lst-review-note"
                  label="Moderation note / rejection reason"
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Required if rejecting..."
                />
              </div>
            )}
          </Drawer>

          <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
        </>
      )}
    </div>
  );
}

