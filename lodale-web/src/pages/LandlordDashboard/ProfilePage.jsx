import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Building2,
  Camera,
  Edit,
  Eye,
  Flag,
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
  Switch,
} from "../../components/ui";
import { profileService } from "../../services/profileService";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import { leaseService } from "../../services/leaseService";
import { apiClient } from "../../lib/apiClient";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";
import WriteReviewDrawer from "../../components/WriteReviewDrawer";

export default function ProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [profile, setProfile] = useState({});
  const [propertiesCount, setPropertiesCount] = useState(0);
  const [completedLeasesCount, setCompletedLeasesCount] = useState(0);
  const [reviews, setReviews] = useState([]);
  const [eligibleReviews, setEligibleReviews] = useState([]);
  const [reviewDrawerTarget, setReviewDrawerTarget] = useState(null);
  const [avgScore, setAvgScore] = useState(0);

  const [tenantPreview, setTenantPreview] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [replies, setReplies] = useState({});
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState("");

  const [flagTarget, setFlagTarget] = useState(null);
  const [flagReason, setFlagReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [prof, propsRes, ratRes, eligibleRes, leasesRes] = await Promise.all([
        profileService.getMyProfile().catch(() => ({})),
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        landlordId ? ratingService.getCanonicalReviews(landlordId).catch(() => []) : [],
        ratingService.getEligibleReviews().catch(() => []),
        leaseService.getMyLeases().catch(() => []),
      ]);
      setProfile(prof || {});
      const propList = Array.isArray(propsRes) ? propsRes : propsRes?.properties || [];
      setPropertiesCount(propList.length);
      setEligibleReviews(Array.isArray(eligibleRes) ? eligibleRes : []);

      const leaseList = Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || [];
      setCompletedLeasesCount(
        leaseList.filter((l) => ["ended", "completed", "expired"].includes(String(l.status || "").toLowerCase())).length
      );

      const revList = Array.isArray(ratRes) ? ratRes : Array.isArray(ratRes?.reviews) ? ratRes.reviews : [];
      const sorted = [...revList].sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
      setReviews(sorted);
      const numericAvg = sorted.length
        ? sorted.reduce((s, r) => s + Number(r.rating || 0), 0) / sorted.length
        : 0;
      setAvgScore(Number.isFinite(numericAvg) ? numericAvg : 0);

      const name = [prof?.first_name || prof?.firstName, prof?.last_name || prof?.lastName].filter(Boolean).join(" ").trim() || prof?.display_name || "Landlord";
      setEditName(prof?.display_name || name);
      setEditBio(prof?.bio || "");
    } catch (e) {
      setErr(errorMessage(e, "Unable to load profile."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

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
    profile?.display_name ||
    [profile?.first_name || profile?.firstName, profile?.last_name || profile?.lastName].filter(Boolean).join(" ").trim() ||
    "Lodale Landlord";

  const hasScore = reviews.length > 0 || completedLeasesCount > 0;

  const categories = useMemo(() => {
    const base = avgScore > 0 ? avgScore : 4.5;
    return [
      { label: "Maintenance responsiveness", value: Math.round((Math.min(5, base) / 5) * 100) },
      { label: "Deposit fairness", value: Math.round((Math.min(5, base) / 5) * 100) },
      { label: "Listing accuracy", value: Math.round((Math.min(5, base) / 5) * 100) },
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
        triggerToast("Profile photo updated.", "success");
      } catch (errUpload) {
        triggerToast(errorMessage(errUpload, "Failed to update photo."), "error");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await profileService.updateMyProfile({
        display_name: editName.trim(),
        bio: editBio.trim(),
      });
      setProfile((p) => ({ ...p, display_name: editName.trim(), bio: editBio.trim() }));
      setEditOpen(false);
      triggerToast("Profile updated.", "success");
    } catch (errSave) {
      triggerToast(errorMessage(errSave, "Unable to save profile."), "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyTarget || !replyText.trim()) return;
    try {
      await apiClient(`/ratings/${replyTarget.id}/reply`, {
        method: "POST",
        body: { replyText: replyText.trim() },
      });
      setReplies((prev) => ({ ...prev, [replyTarget.id]: replyText.trim() }));
      setReplyTarget(null);
      setReplyText("");
      triggerToast("Public reply posted.", "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to post reply."), "error");
    }
  };

  const handleFlag = async () => {
    if (!flagTarget) return;
    try {
      await apiClient(`/ratings/${flagTarget.id}/flag`, {
        method: "POST",
        body: { reason: (flagReason || "Flagged by landlord").trim() },
      });
      setFlagTarget(null);
      setFlagReason("");
      triggerToast("Review flagged to Lodale admin.", "info");
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to flag review."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Your public landlord Rental Record, trust score, and tenant reviews."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-3 py-1.5">
              <Eye className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
              <Switch
                checked={tenantPreview}
                onChange={setTenantPreview}
                label="Preview as tenant sees it"
              />
            </div>
            {!tenantPreview && (
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Edit className="h-4 w-4" /> Edit Profile
              </Button>
            )}
          </div>
        }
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
        <div className="space-y-4">
          <SkeletonCard /><SkeletonCard />
        </div>
      ) : (
        <>
          {/* Header Card */}
          <Card>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 rounded-full bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] flex items-center justify-center font-sans text-xl font-bold overflow-hidden shrink-0">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt={displayName} className="h-full w-full object-cover" />
                  ) : (
                    displayName.slice(0, 2).toUpperCase()
                  )}
                  {!tenantPreview && (
                    <label
                      className="absolute inset-0 bg-black/40 text-white opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity"
                      title="Change photo"
                    >
                      <Camera className="h-4 w-4" />
                      <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                    </label>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-sans text-xl font-bold text-[var(--lodale-ink)]">{displayName}</h2>
                    <Badge variant="verified">
                      <ShieldCheck className="h-3.5 w-3.5" /> Verified
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">
                    Member since {profile?.created_at ? formatDate(profile.created_at) : "2026"} ·{" "}
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3 w-3" /> {propertiesCount} {propertiesCount === 1 ? "property" : "properties"}
                    </span>
                  </p>
                  {profile?.bio && <p className="text-sm text-[var(--lodale-ink)] mt-2">{profile.bio}</p>}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Landlord & Property Score */}
          <Card>
            <CardHeader>
              <CardTitle>Landlord & Property Score</CardTitle>
              {!hasScore && <Badge variant="verified">New · ID Verified</Badge>}
            </CardHeader>
            <CardContent className="space-y-4">
              {!hasScore ? (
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
                      Based on {reviews.length} verified tenant {reviews.length === 1 ? "review" : "reviews"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    {categories.map((c) => (
                      <ProgressBar key={c.label} label={c.label} value={c.value} showLabel />
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {!tenantPreview && (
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
                            Tenant: {item.counterpart_name || "Tenant"}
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

          {/* Reviews List */}
          <Card>
            <CardHeader>
              <CardTitle>Tenant Reviews</CardTitle>
            </CardHeader>
            <CardContent>
              {reviews.length === 0 ? (
                <EmptyState
                  icon={Star}
                  title="No reviews yet"
                  text="Verified tenant reviews appear here once a tenancy completes."
                />
              ) : (
                <div className="divide-y divide-[var(--lodale-border)]">
                  {reviews.map((rev, idx) => {
                    const id = rev.id || idx;
                    const publicReply = rev.reply_text || rev.reply || replies[id];
                    return (
                      <div key={id} className="py-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-[var(--lodale-warning)]">
                            <Star className="h-4 w-4 fill-current" />
                            <span className="text-sm font-bold text-[var(--lodale-ink)] tabular-nums">
                              {Number(rev.rating || 5).toFixed(1)}
                            </span>
                          </div>
                          <span className="text-xs text-[var(--lodale-ink-muted)]">
                            {rev.created_at ? formatDate(rev.created_at) : "—"}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--lodale-ink)]">{rev.comment || "No written comment."}</p>

                        {publicReply && (
                          <div className="rounded-[12px] bg-[var(--lodale-surface-muted)] px-3.5 py-2.5 text-xs">
                            <p className="font-semibold text-[var(--lodale-ink)]">Landlord reply</p>
                            <p className="text-[var(--lodale-ink-muted)] mt-0.5">{publicReply}</p>
                          </div>
                        )}

                        {!tenantPreview && (
                          <div className="flex items-center gap-2 pt-1">
                            {!publicReply && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setReplyTarget({ id });
                                  setReplyText("");
                                }}
                              >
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
        </>
      )}

      {/* Edit Profile Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button loading={savingProfile} onClick={handleSaveProfile}>Save</Button>
          </>
        }
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <Input id="prof-name" label="Display Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <Input id="prof-bio" label="Bio" value={editBio} onChange={(e) => setEditBio(e.target.value)} placeholder="Tell prospective tenants about your properties and management style" />
        </form>
      </Modal>

      {/* Public Reply Modal */}
      <Modal
        isOpen={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title="Reply to Review"
        description="You can post one public reply per review."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReplyTarget(null)}>Cancel</Button>
            <Button onClick={handleSendReply}>Post Reply</Button>
          </>
        }
      >
        <Input id="rev-reply" label="Public Reply" value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Thank you for your feedback..." />
      </Modal>

      {/* Flag ConfirmDialog */}
      <ConfirmDialog
        isOpen={Boolean(flagTarget)}
        onClose={() => setFlagTarget(null)}
        onConfirm={handleFlag}
        title="Flag Review to Admin"
        message="Report this review for moderation by Lodale Admin?"
        confirmLabel="Flag Review"
      >
        <div className="mt-3">
          <Input id="flag-reason" label="Reason" value={flagReason} onChange={(e) => setFlagReason(e.target.value)} placeholder="Why should admin review this?" />
        </div>
      </ConfirmDialog>

      <WriteReviewDrawer
        isOpen={Boolean(reviewDrawerTarget)}
        onClose={() => setReviewDrawerTarget(null)}
        role="landlord"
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

