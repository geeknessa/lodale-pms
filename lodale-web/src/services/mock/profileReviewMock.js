export async function replyToReview({ reviewId, replyText }) {
  return {
    ok: true,
    reviewId,
    replyText,
    repliedAt: new Date().toISOString(),
  };
}

export async function flagReviewToAdmin({ reviewId, reason }) {
  return {
    ok: true,
    reviewId,
    reason,
    flaggedAt: new Date().toISOString(),
  };
}
