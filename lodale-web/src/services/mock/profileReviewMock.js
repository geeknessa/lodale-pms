import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function replyToReview(reviewId, replyText) {
  const store = getDemoStore();
  const r = (store.ratings || []).find((item) => item.id === reviewId);
  if (r) {
    r.replyText = replyText;
    r.repliedAt = new Date().toISOString();
    saveDemoStore(store);
  }
  return { ok: true, reviewId, replyText, repliedAt: new Date().toISOString() };
}

export async function flagReviewToAdmin(reviewId, reason) {
  const store = getDemoStore();
  const r = (store.ratings || []).find((item) => item.id === reviewId);
  store.flaggedReviews = [
    {
      id: `frev-${Date.now()}`,
      reporter: "User",
      author: r?.rater_name || "Tenant",
      targetName: r?.property_name || "Property Review",
      rating: r?.rating || 3,
      text: r?.comment || "",
      reason: reason || "Flagged for admin review",
      severity: "medium",
      status: "pending",
      date: new Date().toISOString(),
    },
    ...(store.flaggedReviews || []),
  ];
  saveDemoStore(store);
  return { ok: true, reviewId, reason, flaggedAt: new Date().toISOString() };
}
