import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  ShieldCheck,
  Shuffle,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Drawer,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  formatPropertyType,
  Input,
  MediaPreviewModal,
  Modal,
  PageHeader,
  PreviewTag,
  SkeletonCard,
  StatCard,
  Switch,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import { propertyService } from "../../services/propertyService";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

function waitTimerLabel(iso) {
  if (!iso) return "Just now";
  const hrs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000));
  return hrs >= 24 ? `${Math.floor(hrs / 24)}d ${hrs % 24}h waiting` : `${hrs}h waiting`;
}

export default function AdminRequests({ embedded = false }) {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [queue, setQueue] = useState([]);
  const [allProperties, setAllProperties] = useState([]);
  const [autoPaused, setAutoPaused] = useState(false);

  const [selected, setSelected] = useState(null);
  const [actionNote, setActionNote] = useState("");
  const [noteModal, setNoteModal] = useState(null); // { item, mode: "changes" | "reject" }
  const [spotSample, setSpotSample] = useState([]);
  const [spotOpen, setSpotOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [pendProps, reqs, pubProps] = await Promise.all([
        adminService.getPendingProperties().catch(() => []),
        adminService.getPendingRequests().catch(() => []),
        propertyService.getProperties().catch(() => []),
      ]);
      const pList = Array.isArray(pendProps) ? pendProps : pendProps?.properties || [];
      const rList = Array.isArray(reqs) ? reqs : [];
      const merged = [
        ...pList.map((p) => {
          let parsedImages = [];
          if (Array.isArray(p.images)) {
            parsedImages = p.images;
          } else if (typeof p.images === "string" && p.images.trim()) {
            try {
              const arr = JSON.parse(p.images);
              parsedImages = Array.isArray(arr) ? arr : [];
            } catch {
              parsedImages = [];
            }
          }
          const docUrl = p.ownership_doc_url || p.ownershipDocUrl || p.ownership_proof_url || "";
          const docLabel =
            (p.ownership_doc_type || p.ownershipDocType || "").trim() ||
            (p.ownership_doc || p.ownershipDoc || "").replace(/^\s*\((.+)\)\s*$/, "$1").trim() ||
            "Ownership Proof / Title Deed";
          return {
            ...p,
            images: parsedImages,
            cover_image: p.cover_image || p.coverImage || parsedImages[0] || "",
            landlord_name: p.landlord_name || p.landlord?.name || "",
            landlord_email: p.landlord_email || p.landlord?.email || "",
            ownership_doc_url: docUrl,
            ownership_doc_label: docLabel,
            created_at: p.created_at || p.submittedAt,
            kind: "listing_review",
            whyFlagged: [
              ...(Array.isArray(p.screening_reasons) && p.screening_reasons.length > 0
                ? p.screening_reasons
                : [p.landlord_verified === false ? "Landlord not ID-verified" : "Flagged by rules"]),
              ...(Number(p.rent_amount) > 15000000 ? ["High rent threshold"] : []),
            ],
          };
        }),
        ...rList.map((r) => ({
          ...r,
          kind: r.request_type || "property_request",
          whyFlagged: [r.request_type === "deletion" ? "Deletion request" : "Suspension request"],
        })),
      ].sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());

      setQueue(merged);
      setAllProperties(Array.isArray(pubProps) ? pubProps : pubProps?.properties || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load flagged requests queue."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const autoApprovedToday = allProperties.filter(
      (p) => ["approved", "active", "live"].includes(String(p.status).toLowerCase())
    ).length;
    return {
      autoApprovedToday,
      flagged: queue.length,
      reviewedApproved: 0,
      rejected: 0,
    };
  }, [allProperties, queue]);

  const handleApprove = async (item, isFalseAlarm = false) => {
    if (item.landlord_verified === false) {
      triggerToast("A landlord who is not ID-verified cannot be approved.", "error");
      return;
    }
    try {
      if (item.kind === "deletion") await adminService.approveDeletion(item.property_id || item.id);
      else if (item.kind === "suspension") await adminService.approveSuspension(item.property_id || item.id);
      else await apiClient(`/admin/properties/${item.id}/status`, { method: "PATCH", body: { status: "approved", reason: isFalseAlarm ? "Marked false alarm" : "Verified" } });

      triggerToast(isFalseAlarm ? "Marked as false alarm and approved." : "Approved.", "success");
      setSelected(null);
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Action failed."), "error");
    }
  };

  const handleNoteSubmit = async () => {
    if (!noteModal || !actionNote.trim()) {
      triggerToast("Enter a reason or note for the landlord.", "error");
      return;
    }
    const { item, mode } = noteModal;
    try {
      await apiClient(`/admin/properties/${item.id}/status`, {
        method: "PATCH",
        body: { status: mode === "reject" ? "rejected" : "in_review", reason: actionNote.trim() },
      });
      triggerToast(mode === "reject" ? "Property rejected." : "Changes requested from landlord.", "info");
      setNoteModal(null);
      setActionNote("");
      setSelected(null);
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Action failed."), "error");
    }
  };

  const openSpotCheck = () => {
    const live = allProperties.filter((p) => ["approved", "active", "active_vacant", "live"].includes(String(p.status).toLowerCase()));
    const shuffled = [...live].sort(() => Math.random() - 0.5).slice(0, 3);
    setSpotSample(shuffled);
    setSpotOpen(true);
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          title="Property Requests"
          description="Flagged-only moderation queue (oldest first). Unverified landlords are never auto-approved."
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <PreviewTag />
              <Switch
                checked={autoPaused}
                onChange={async (val) => {
                  try {
                    await apiClient("/admin/settings/listing_rules", {
                      method: "PUT",
                      body: { value: { autoApprovalPaused: Boolean(val) } },
                    });
                    setAutoPaused(Boolean(val));
                    triggerToast(val ? "Auto-approval pause proposed (requires 2nd admin)." : "Auto-approval resume proposed.", "info");
                  } catch (e) {
                    triggerToast(errorMessage(e, "Unable to update listing rules."), "error");
                  }
                }}
                label="Pause auto-approval"
              />
              <Button variant="secondary" onClick={openSpotCheck}>
                <Shuffle className="h-4 w-4" /> Spot-check
              </Button>
            </div>
          }
        />
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={ShieldCheck} label="Auto-Approved Today" value={stats.autoApprovedToday} state="success" />
        <StatCard icon={AlertTriangle} label="Flagged Queue" value={stats.flagged} state={stats.flagged > 0 ? "warning" : "neutral"} />
        <StatCard icon={CheckCircle2} label="Approved After Review" value={stats.reviewedApproved} state="info" />
        <StatCard icon={XCircle} label="Rejected" value={stats.rejected} state="neutral" />
      </div>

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
      ) : queue.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Flagged queue is clear" text="All flagged properties and requests have been reviewed." />
      ) : (
        <div className="space-y-3">
          {queue.map((item) => (
            <Card key={`${item.kind}-${item.id}`} className="cursor-pointer hover:border-[var(--lodale-primary)] transition-colors">
              <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3" onClick={() => setSelected(item)}>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">{item.title || "Property Request"}</h3>
                    {(item.whyFlagged || []).map((w) => (
                      <Badge key={w} variant="warning">{w}</Badge>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    {item.landlord_name || "Landlord"} · {item.city || "Nigeria"} · {formatNaira(item.rent_amount || 0)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="neutral">
                    <Clock className="h-3 w-3" /> {waitTimerLabel(item.created_at)}
                  </Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(item);
                    }}
                  >
                    Review
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detail Drawer */}
      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || "Flagged Property"}
        description={`${selected?.city || "Nigeria"} · Submitted ${selected?.created_at ? formatDate(selected.created_at) : "—"}`}
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleApprove(selected, false)}>Approve</Button>
              <Button size="sm" variant="secondary" onClick={() => handleApprove(selected, true)}>Mark as false alarm</Button>
              <Button size="sm" variant="secondary" onClick={() => setNoteModal({ item: selected, mode: "changes" })}>
                <FileWarning className="h-3.5 w-3.5" /> Request Changes
              </Button>
              <Button size="sm" variant="danger" onClick={() => setNoteModal({ item: selected, mode: "reject" })}>Reject</Button>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            {(selected.images?.length > 0 || selected.cover_image) && (
              <div className="grid grid-cols-2 gap-2">
                {(Array.isArray(selected.images) && selected.images.length > 0
                  ? selected.images
                  : [selected.cover_image]
                )
                  .slice(0, 4)
                  .map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setPreviewMedia({
                          title: `${selected.title || "Property"} · Photo ${idx + 1}`,
                          subtitle: selected.city || "Property Photo",
                          url: src,
                          kind: "image",
                        })
                      }
                      className="overflow-hidden rounded-[10px] border border-[var(--lodale-border)] cursor-pointer"
                    >
                      <img
                        src={src}
                        alt={`${selected.title || "Property"} ${idx + 1}`}
                        className="h-24 w-full object-cover"
                      />
                    </button>
                  ))}
              </div>
            )}

            {selected.whyFlagged?.length > 0 && (
              <div className="rounded-[12px] border border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)] p-3 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--lodale-ink)]">Why this is flagged for review</p>
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  Listings with unverified landlords, duplicate addresses, or outlier pricing are held here for manual admin check before going live.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selected.whyFlagged.map((w) => (
                    <Badge key={w} variant="warning">{w}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-4">
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Landlord</span>
                <span>{selected.landlord_name || "—"}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">ID Verification</span>
                <Badge variant={selected.landlord_verified === false ? "warning" : "verified"}>
                  {selected.landlord_verified === false ? "Unverified" : "ID Verified"}
                </Badge>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPreviewMedia({
                    title: selected.ownership_doc_label || "Ownership Proof / Title Deed",
                    subtitle: `Property: ${selected.title || "—"}`,
                    url: selected.ownership_doc_url || selected.ownership_proof_url || selected.ownershipDocUrl,
                    meta: [
                      { label: "Landlord", value: selected.landlord_name || "—" },
                      { label: "ID Status", value: selected.landlord_verified === false ? "Unverified" : "ID Verified" },
                      { label: "File", value: selected.ownership_doc_label || "Ownership Proof" },
                    ],
                  })
                }
                className="flex w-full justify-between py-2.5 text-left hover:bg-[var(--lodale-surface-muted)]/60 cursor-pointer"
              >
                <span className="text-[var(--lodale-ink-muted)]">Ownership Proof</span>
                <span className="font-semibold text-[var(--lodale-primary)]">
                  {selected.ownership_doc_url || selected.ownership_proof_url || selected.ownershipDocUrl ? "View document" : "View on file"}
                </span>
              </button>
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Rent</span>
                <span className="font-bold tabular-nums">{formatNaira(selected.rent_amount || 0)}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-[var(--lodale-ink-muted)]">Type & Layout</span>
                <span>
                  {formatPropertyType(selected.property_type || selected.type, "Residential")} ·{" "}
                  {Number(selected.units_count) > 1 ? `${selected.units_count} units · ` : ""}
                  {selected.bedrooms || 1}B / {selected.bathrooms || 1}B
                </span>
              </div>
              {selected.location && (
                <div className="flex justify-between py-2.5 gap-3">
                  <span className="text-[var(--lodale-ink-muted)] shrink-0">Address</span>
                  <span className="text-right">{selected.location}</span>
                </div>
              )}
            </div>
            {selected.description && <p className="text-xs text-[var(--lodale-ink)]">{selected.description}</p>}
            {Array.isArray(selected.amenities) && selected.amenities.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selected.amenities.map((a) => (
                  <Badge key={a} variant="info">{a}</Badge>
                ))}
              </div>
            )}
            {Array.isArray(selected.house_rules) && selected.house_rules.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selected.house_rules.map((r) => (
                  <Badge key={r} variant="neutral">{r}</Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Request Changes / Reject Modal */}
      <Modal
        isOpen={Boolean(noteModal)}
        onClose={() => setNoteModal(null)}
        title={noteModal?.mode === "reject" ? "Reject Property" : "Request Changes"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNoteModal(null)}>Cancel</Button>
            <Button variant={noteModal?.mode === "reject" ? "danger" : "primary"} onClick={handleNoteSubmit}>
              Submit
            </Button>
          </>
        }
      >
        <Input
          id="req-note"
          label={noteModal?.mode === "reject" ? "Rejection Reason (shown to landlord)" : "Requested Changes (shown to landlord)"}
          value={actionNote}
          onChange={(e) => setActionNote(e.target.value)}
        />
      </Modal>

      {/* Spot Check Modal */}
      <Modal isOpen={spotOpen} onClose={() => setSpotOpen(false)} title="Random Auto-Approved Sample">
        {spotSample.length === 0 ? (
          <p className="text-sm text-[var(--lodale-ink-muted)]">No live listings available to spot-check.</p>
        ) : (
          <div className="space-y-3">
            {spotSample.map((p) => (
              <div key={p.id} className="rounded-[12px] border border-[var(--lodale-border)] p-3 text-sm">
                <p className="font-semibold">{p.title}</p>
                <p className="text-xs text-[var(--lodale-ink-muted)]">{p.city || "Nigeria"} · {formatNaira(p.rent_amount || 0)}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
}

