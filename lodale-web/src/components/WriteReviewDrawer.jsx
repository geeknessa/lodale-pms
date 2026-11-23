import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Star } from "lucide-react";
import { Button, Drawer, StatusChip } from "./ui";
import { ratingService } from "../services/ratingService";
import { triggerToast } from "../context/ToastContext";

const TENANT_CATEGORIES = [
  { key: "maintenance_responsiveness", label: "Maintenance responsiveness" },
  { key: "deposit_fairness", label: "Deposit fairness" },
  { key: "listing_accuracy", label: "Listing accuracy" },
  { key: "overall", label: "Overall" },
];

const LANDLORD_CATEGORIES = [
  { key: "payment_reliability", label: "Payment reliability" },
  { key: "property_condition", label: "Property condition at move-out" },
  { key: "communication", label: "Communication" },
  { key: "overall", label: "Overall" },
];

function StarPicker({ label, value, onChange, disabled = false }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-xs font-medium text-[var(--lodale-ink)]">{label}</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= Number(value || 0);
          return (
            <button
              key={n}
              type="button"
              disabled={disabled}
              aria-label={`${label}: ${n} star${n > 1 ? "s" : ""}`}
              onClick={() => !disabled && onChange(n)}
              className={`p-1 rounded transition-colors ${disabled ? "cursor-default" : "cursor-pointer hover:scale-105"}`}
            >
              <Star
                className={`h-5 w-5 ${active ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600"
                  }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Shared Write Review Drawer for both Tenant reviewing Landlord and Landlord reviewing Tenant.
 */
export default function WriteReviewDrawer({
  isOpen,
  onClose,
  role = "tenant",
  tenancyId = null,
  leaseId = null,
  counterpartName = "",
  propertyTitle = "",
  existingReview = null,
  counterpartSubmitted = false,
  onSubmitted,
}) {
  const isTenant = String(role).toLowerCase() === "tenant";
  const categories = isTenant ? TENANT_CATEGORIES : LANDLORD_CATEGORIES;
  const wouldRentQuestion = isTenant
    ? "Would you rent from this landlord again?"
    : "Would you rent to this tenant again?";

  const [ratings, setRatings] = useState({});
  const [text, setText] = useState("");
  const [wouldRentAgain, setWouldRentAgain] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedState, setSubmittedState] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    if (existingReview) {
      setSubmittedState({
        review: existingReview,
        revealed: existingReview.status === "published" || counterpartSubmitted,
      });
      setRatings(existingReview.ratings_breakdown || {});
      setText(existingReview.comment || "");
      setWouldRentAgain(existingReview.would_rent_again ?? true);
    } else {
      const cats = isTenant ? TENANT_CATEGORIES : LANDLORD_CATEGORIES;
      const defaults = {};
      for (const c of cats) defaults[c.key] = 5;
      setRatings(defaults);
      setText("");
      setWouldRentAgain(true);
      setSubmittedState(null);
    }
  }, [isOpen, existingReview, counterpartSubmitted, isTenant]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || submittedState) return;
    setError("");

    const trimmed = text.trim();
    if (trimmed.length > 500) {
      setError("Review text must be 500 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await ratingService.submitCanonicalReview({
        tenancyId: tenancyId || undefined,
        leaseId: leaseId || undefined,
        ratings,
        rating: Number(ratings.overall || 5),
        text: trimmed || undefined,
        wouldRentAgain: Boolean(wouldRentAgain),
      });
      setSubmittedState({
        review: res.review,
        revealed: Boolean(res.revealed || res.review?.status === "published"),
      });
      triggerToast(
        res.revealed
          ? "Review submitted and published! Both scores have been updated."
          : "Review submitted! Waiting for the other review.",
        "success"
      );
      if (typeof onSubmitted === "function") {
        onSubmitted(res);
      }
    } catch (err) {
      setError(err?.message || "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeReview = submittedState?.review;
  const isRevealed = Boolean(submittedState?.revealed || activeReview?.status === "published");

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isTenant ? "Rate your landlord" : "Review tenant"}
      description={[counterpartName, propertyTitle].filter(Boolean).join(" · ") || "Ended tenancy review"}
    >
      <div className="space-y-4">
        <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-xs text-[var(--lodale-ink-muted)]">
          Both reviews stay hidden until you have both submitted, or 14 days have passed.
        </div>

        {activeReview ? (
          <div className="space-y-4">
            <div className="rounded-[14px] border border-[var(--lodale-border)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--lodale-ink)]">
                  {isRevealed ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--lodale-success)]" />
                  ) : (
                    <Clock className="h-4 w-4 text-[var(--lodale-warning)]" />
                  )}
                  <span>{isRevealed ? "Published" : "Waiting for the other review"}</span>
                </div>
                <StatusChip
                  status={isRevealed ? "verified" : "pending"}
                  label={isRevealed ? "Published" : "Waiting for other review"}
                />
              </div>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                {isRevealed
                  ? "Both reviews are now visible and scores have been updated."
                  : "Your review is saved and cannot be edited. It will be published as soon as the other party submits theirs (or after 14 days)."}
              </p>
            </div>

            <div className="rounded-[14px] border border-[var(--lodale-border)] p-4 space-y-2">
              {categories.map((c) => (
                <StarPicker
                  key={c.key}
                  label={c.label}
                  value={activeReview.ratings_breakdown?.[c.key] ?? activeReview.rating ?? 5}
                  disabled
                  onChange={() => { }}
                />
              ))}
              <div className="pt-2 border-t border-[var(--lodale-border)] text-xs space-y-1">
                <p>
                  <span className="text-[var(--lodale-ink-muted)]">{wouldRentQuestion}</span>{" "}
                  <strong>{(activeReview.would_rent_again ?? wouldRentAgain) ? "Yes" : "No"}</strong>
                </p>
                {activeReview.comment && (
                  <p className="text-[var(--lodale-ink)] pt-1">{activeReview.comment}</p>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-[14px] border border-[var(--lodale-border)] p-4 divide-y divide-[var(--lodale-border)]">
              {categories.map((c) => (
                <StarPicker
                  key={c.key}
                  label={c.label}
                  value={ratings[c.key] ?? 5}
                  onChange={(val) => setRatings((prev) => ({ ...prev, [c.key]: val }))}
                />
              ))}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--lodale-ink)]">
                {wouldRentQuestion}
              </label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={wouldRentAgain === true ? "primary" : "secondary"}
                  onClick={() => setWouldRentAgain(true)}
                >
                  Yes
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={wouldRentAgain === false ? "primary" : "secondary"}
                  onClick={() => setWouldRentAgain(false)}
                >
                  No
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="write-review-text" className="font-semibold text-[var(--lodale-ink)]">
                  Written review (optional)
                </label>
                <span className="text-[var(--lodale-ink-muted)] tabular-nums">{text.length}/500</span>
              </div>
              <textarea
                id="write-review-text"
                rows={4}
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 500))}
                placeholder="Share a factual summary of your tenancy experience..."
                className="w-full rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-3 text-sm text-[var(--lodale-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--lodale-primary)]"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-[var(--lodale-danger)]">{error}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Submit review
              </Button>
            </div>
          </form>
        )}
      </div>
    </Drawer>
  );
}
