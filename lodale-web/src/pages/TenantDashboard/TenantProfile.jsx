import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Camera,
  Eye,
  Flag,
  Home,
  MessageSquareReply,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  SkeletonCard,
  StatusChip,
  Switch,
} from "../../components/ui";
import { profileService } from "../../services/profileService";
import { leaseService } from "../../services/leaseService";
import { ratingService } from "../../services/ratingService";
import { apiClient } from "../../lib/apiClient";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";
import WriteReviewDrawer from "../../components/WriteReviewDrawer";

export default function TenantProfile() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tenantId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [profile, setProfile] = useState({});
  const [leases, setLeases] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [eligibleReviews, setEligibleReviews] = useState([]);
  const [reviewDrawerTarget, setReviewDrawerTarget] = useState(null);
  const [avgScore, setAvgScore] = useState(0);
  const [landlordPreview, setLandlordPreview] = useState(false);

  const [extras, setExtras] = useState({
    employer: "",
    occupation: "",
    monthlyIncome: "",
    guarantorName: "",
    guarantorPhone: "",
    guarantorEmail: "",
  });

  const [replies, setReplies] = useState({});
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [flagTarget, setFlagTarget] = useState(null);
  const [flagReason, setFlagReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [prof, leasesRes, ratRes, eligibleRes, settingsRes] = await Promise.all([
        profileService.getMyProfile().catch(() => ({})),
        leaseService.getMyLeases().catch(() => []),
        tenantId ? ratingService.getCanonicalReviews(tenantId).catch(() => []) : [],
        ratingService.getEligibleReviews().catch(() => []),
        apiClient("/profile/settings").catch(() => ({ settings: {} })),
      ]);
      setProfile(prof || {});
      setLeases(Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []);
      setEligibleReviews(Array.isArray(eligibleRes) ? eligibleRes : []);

      const savedPassport = settingsRes?.settings?.passport_extras || {};
      setExtras((prev) => ({
        ...prev,
        occupation: savedPassport.occupation ?? prof?.occupation ?? "",
        employer: savedPassport.employer ?? prof?.employer_name ?? "",
        monthlyIncome: savedPassport.monthlyIncome ?? prof?.monthly_income ?? "",
        guarantorName: savedPassport.guarantorName ?? "",
        guarantorPhone: savedPassport.guarantorPhone ?? "",
        guarantorEmail: savedPassport.guarantorEmail ?? "",
      }));

      const revList = Array.isArray(ratRes) ? ratRes : Array.isArray(ratRes?.reviews) ? ratRes.reviews : [];
      setReviews(
        [...revList].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      );
      const numericAvg = revList.length
        ? revList.reduce((s, r) => s + Number(r.rating || 0), 0) / revList.length
        : 0;
      setAvgScore(Number.isFinite(numericAvg) ? numericAvg : 0);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load rental passport."));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const reviewTenancyId = searchParams.get("review");
    if (!reviewTenancyId || eligibleReviews.length === 0) return;
    const match = eligibleReviews.find(
      (item) => String(item.tenancy_id) === String(reviewTenancyId) || String(item.lease_id) === String(reviewTenancyId)
    );
    if (match) {
      setReviewDrawerTarget(match);
      const next = new URLSearchParams(searchParams);
      next.delete("review");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, eligibleReviews]);

  const displayName =
    [profile?.first_name || profile?.firstName, profile?.last_name || profile?.lastName].filter(Boolean).join(" ").trim() ||
    profile?.display_name ||
    "Lodale Tenant";

  const completedLeases = useMemo(
    () => leases.filter((l) => ["ended", "completed", "expired"].includes(String(l.status || "").toLowerCase())),
    [leases]
  );
  const hasHistory = reviews.length > 0 || completedLeases.length > 0;

  const bars = useMemo(() => {
    const pct = Math.round((Math.min(5, avgScore > 0 ? avgScore : 4.6) / 5) * 100);
    return [
      { label: "On-time payments", value: pct },
      { label: "Property condition", value: pct },
      { label: "Past-landlord reviews", value: pct },
      { label: "Would-rent-again", value: pct },
    ];
  }, [avgScore]);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const avatarUrl = await profileService.uploadAvatar(String(reader.result || ""));
        setProfile((p) => ({ ...p, avatar_url: avatarUrl || String(reader.result || "") }));
        triggerToast("Photo updated.", "success");
      } catch (errUp) {
        triggerToast(errorMessage(errUp, "Failed to upload photo."), "error");
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rental Passport"
        description="Your verified tenant identity, reliability score, rental history, and reusable details."
        actions={
          <div className="flex items-center gap-2 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-3 py-1.5">
            <Eye className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
            <Switch checked={landlordPreview} onChange={setLandlordPreview} label="Preview as a landlord sees it" />
          </div>
        }
      />

      {landlordPreview && (
        <Card className="border-[var(--lodale-info)]/40 bg-[var(--lodale-surface-muted)]" padding="p-3.5">
          <p className="text-xs text-[var(--lodale-ink)]">
            A landlord sees your score only after you apply to them.
          </p>
        </Card>
      )}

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
      ) : (
        <>
          <Card>
            <CardContent className="flex items-center gap-4">
              <div className="relative h-16 w-16 rounded-full bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] flex items-center justify-center font-sans text-xl font-bold overflow-hidden shrink-0">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  displayName.slice(0, 2).toUpperCase()
                )}
                {!landlordPreview && (
                  <label className="absolute inset-0 bg-black/40 text-white opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                    <Camera className="h-4 w-4" />
                    <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                  </label>
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-sans text-xl font-bold text-[var(--lodale-ink)]">{displayName}</h2>
                  <Badge variant="verified"><ShieldCheck className="h-3.5 w-3.5" /> Verified</Badge>
                </div>
                <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">
                  Member since {profile?.created_at ? formatDate(profile.created_at) : "2026"}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tenant Reliability Score</CardTitle>
              {!hasHistory && <Badge variant="verified">New · ID Verified</Badge>}
            </CardHeader>
            <CardContent className="space-y-4">
              {!hasHistory ? (
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  Your score appears after your first completed tenancy.
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-[var(--lodale-warning)]">
                      <Star className="h-5 w-5 fill-current" />
                      <span className="font-sans text-2xl font-bold text-[var(--lodale-ink)] tabular-nums">
                        {avgScore.toFixed(1)}
                      </span>
                    </div>
                    <span className="text-sm text-[var(--lodale-ink-muted)]">
                      Based on {reviews.length} landlord {reviews.length === 1 ? "review" : "reviews"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {bars.map((b) => (
                      <ProgressBar key={b.label} label={b.label} value={b.value} showLabel />
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rental History</CardTitle>
            </CardHeader>
            <CardContent>
              {leases.length === 0 ? (
                <EmptyState icon={Home} title="No rental history yet" text="Completed and active Lodale tenancies appear here." />
              ) : (
                <div className="divide-y divide-[var(--lodale-border)]">
                  {leases.map((l) => (
                    <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--lodale-ink)]">{l.property_title || "Tenancy"}</p>
                        <p className="text-xs text-[var(--lodale-ink-muted)]">
                          {l.start_date ? formatDate(l.start_date) : "—"} to {l.end_date ? formatDate(l.end_date) : "—"}
                        </p>
                      </div>
                      <StatusChip
                        status={["active", "signed", "fully_signed"].includes(String(l.status).toLowerCase()) ? "verified" : "neutral"}
                        label={l.status || "Past"}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {!landlordPreview && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle>Reviews to write</CardTitle>
                  {eligibleReviews.filter((r) => r.needs_review).length > 0 && (
                    <Badge variant="warning">
                      {eligibleReviews.filter((r) => r.needs_review).length} pending
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {eligibleReviews.length === 0 ? (
                  <p className="text-sm text-[var(--lodale-ink-muted)]">
                    No ended tenancies to review yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--lodale-border)]">
                    {eligibleReviews.map((item) => (
                      <div key={item.tenancy_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--lodale-ink)]">
                            {item.property_title || "Property"} {item.unit_name ? `· ${item.unit_name}` : ""}
                          </p>
                          <p className="text-xs text-[var(--lodale-ink-muted)]">
                            Landlord: {item.counterpart_name || "Landlord"}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={item.needs_review ? "primary" : "secondary"}
                          onClick={() => setReviewDrawerTarget(item)}
                        >
                          {item.needs_review ? "Write review" : item.my_review?.status === "published" ? "View review" : "Waiting for other review"}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Reviews Received</CardTitle>
            </CardHeader>
            <CardContent>
              {reviews.length === 0 ? (
                <EmptyState icon={Star} title="No reviews received" text="Reviews from past landlords appear here." />
              ) : (
                <div className="divide-y divide-[var(--lodale-border)]">
                  {reviews.map((rev, idx) => {
                    const id = rev.id || idx;
                    const publicReply = rev.reply_text || rev.reply || replies[id];
                    return (
                      <div key={id} className="py-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold flex items-center gap-1">
                            <Star className="h-4 w-4 text-[var(--lodale-warning)] fill-current" />
                            {Number(rev.rating || 5).toFixed(1)}
                          </span>
                          <span className="text-xs text-[var(--lodale-ink-muted)]">
                            {rev.created_at ? formatDate(rev.created_at) : "—"}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--lodale-ink)]">{rev.comment || "No comment."}</p>
                        {publicReply && (
                          <div className="rounded-[12px] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs">
                            <p className="font-semibold">Your reply</p>
                            <p className="text-[var(--lodale-ink-muted)]">{publicReply}</p>
                          </div>
                        )}
                        {!landlordPreview && (
                          <div className="flex gap-2">
                            {!publicReply && (
                              <Button size="sm" variant="ghost" onClick={() => { setReplyTarget({ id }); setReplyText(""); }}>
                                <MessageSquareReply className="h-3.5 w-3.5" /> Reply
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => setFlagTarget({ id })}>
                              <Flag className="h-3.5 w-3.5 text-[var(--lodale-danger)]" /> Flag to admin
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {!landlordPreview && (
            <Card>
              <CardHeader>
                <CardTitle>Saved Employment & Guarantor Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input id="tp-occ" label="Occupation" value={extras.occupation} onChange={(e) => setExtras((x) => ({ ...x, occupation: e.target.value }))} />
                  <Input id="tp-emp" label="Employer" value={extras.employer} onChange={(e) => setExtras((x) => ({ ...x, employer: e.target.value }))} />
                  <Input id="tp-inc" label="Monthly Income (NGN)" type="number" value={extras.monthlyIncome} onChange={(e) => setExtras((x) => ({ ...x, monthlyIncome: e.target.value }))} />
                  <Input id="tp-gn" label="Guarantor Name" value={extras.guarantorName} onChange={(e) => setExtras((x) => ({ ...x, guarantorName: e.target.value }))} />
                  <Input id="tp-gp" label="Guarantor Phone" value={extras.guarantorPhone} onChange={(e) => setExtras((x) => ({ ...x, guarantorPhone: e.target.value }))} />
                  <Input id="tp-ge" label="Guarantor Email" type="email" value={extras.guarantorEmail} onChange={(e) => setExtras((x) => ({ ...x, guarantorEmail: e.target.value }))} />
                </div>
                <div className="flex justify-end">
                  <Button
                    onClick={async () => {
                      try {
                        await apiClient("/profile/settings", {
                          method: "PUT",
                          body: { section: "passport_extras", data: extras },
                        });
                        triggerToast("Saved for reuse in applications.", "success");
                      } catch (errSave) {
                        triggerToast(errorMessage(errSave, "Failed to save passport details."), "error");
                      }
                    }}
                  >
                    Save Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      <Modal
        isOpen={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title="Reply to Review"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReplyTarget(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!replyTarget || !replyText.trim()) return;
                try {
                  await apiClient(`/ratings/${replyTarget.id}/reply`, {
                    method: "POST",
                    body: { replyText: replyText.trim() },
                  });
                  setReplies((p) => ({ ...p, [replyTarget.id]: replyText.trim() }));
                  setReplyTarget(null);
                  triggerToast("Reply posted.", "success");
                } catch (errReply) {
                  triggerToast(errorMessage(errReply, "Failed to post reply."), "error");
                }
              }}
            >
              Post Reply
            </Button>
          </>
        }
      >
        <Input id="trev-reply" label="Public Reply" value={replyText} onChange={(e) => setReplyText(e.target.value)} />
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(flagTarget)}
        onClose={() => setFlagTarget(null)}
        onConfirm={async () => {
          if (!flagTarget) return;
          try {
            await apiClient(`/ratings/${flagTarget.id}/flag`, {
              method: "POST",
              body: { reason: (flagReason || "Flagged by tenant").trim() },
            });
            setFlagTarget(null);
            setFlagReason("");
            triggerToast("Review flagged to admin.", "info");
          } catch (errFlag) {
            triggerToast(errorMessage(errFlag, "Failed to flag review."), "error");
          }
        }}
        title="Flag Review to Admin"
        message="Report this review for admin moderation?"
        confirmLabel="Flag Review"
      >
        <div className="mt-3">
          <Input id="tflag-reason" label="Reason" value={flagReason} onChange={(e) => setFlagReason(e.target.value)} />
        </div>
      </ConfirmDialog>

      <WriteReviewDrawer
        isOpen={Boolean(reviewDrawerTarget)}
        onClose={() => setReviewDrawerTarget(null)}
        role="tenant"
        tenancyId={reviewDrawerTarget?.tenancy_id}
        leaseId={reviewDrawerTarget?.lease_id}
        counterpartName={reviewDrawerTarget?.counterpart_name}
        propertyTitle={reviewDrawerTarget?.property_title}
        existingReview={reviewDrawerTarget?.my_review}
        counterpartSubmitted={Boolean(reviewDrawerTarget?.counterpart_submitted)}
        onSubmitted={() => loadData()}
      />
    </div>
  );
}

