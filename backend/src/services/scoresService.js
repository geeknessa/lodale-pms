import { pool } from "../db/db.js";

/**
 * §7.8 Weighted Score Computation Engine
 *
 * Tenant reliability weights (default):
 *   on-time payment rate 40%, condition at move-out 30%, reviews from past landlords 20%, would-rent-again 10%
 * Landlord score weights (default):
 *   maintenance responsiveness 35%, deposit fairness 30%, listing accuracy 20%, overall reviews 15%
 *
 * Before first completed tenancy & published review: display is "New · ID Verified", stars = null (NEVER zero).
 */

export async function canViewUserScoreAndReviews(db, viewer, targetUserId) {
  const { rows: uRows } = await db.query(
    `SELECT id, primary_role FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [targetUserId]
  );
  if (uRows.length === 0) return { allowed: false, status: 404, targetRole: null };
  const targetRole = String(uRows[0].primary_role || "tenant").toLowerCase();

  // Landlord score and reviews are public to authenticated users (especially tenants)
  if (targetRole === "landlord") return { allowed: true, targetRole };

  if (!viewer) return { allowed: false, status: 401, targetRole };
  if (viewer.role === "admin" || String(viewer.id) === String(targetUserId)) {
    return { allowed: true, targetRole };
  }

  // Tenant score/reviews visible to a landlord/manager ONLY after that tenant applied to or leased from that landlord
  const landlordId = viewer.effectiveLandlordId || viewer.id;
  const { rows: rel } = await db.query(
    `SELECT 1 FROM property_applications pa
     JOIN properties p ON p.id = pa.property_id
     WHERE pa.tenant_id = $1 AND p.landlord_id = $2
     UNION
     SELECT 1 FROM leases l WHERE l.tenant_id = $1 AND l.landlord_id = $2
     UNION
     SELECT 1 FROM tenancies t WHERE t.tenant_id = $1 AND t.landlord_id = $2
     LIMIT 1`,
    [targetUserId, landlordId]
  );
  if (rel.length === 0) return { allowed: false, status: 403, targetRole };
  return { allowed: true, targetRole };
}

export async function recomputeUserScore(db = pool, userId, role) {
  const cleanRole = role === "landlord" ? "landlord" : "tenant";

  const { rows: revs } = await db.query(
    `SELECT r.*,
            EXISTS (
              SELECT 1 FROM ratings r2
              WHERE r2.lease_id = r.lease_id AND r2.rater_id <> r.rater_id
            ) AS counterpart_submitted
     FROM ratings r
     WHERE r.ratee_id = $1 AND r.is_hidden = FALSE`,
    [userId]
  );

  const fourteenDaysAgo = Date.now() - 14 * 86400000;
  const published = revs.filter(
    (r) =>
      r.status === "published" ||
      r.counterpart_submitted ||
      new Date(r.created_at).getTime() <= fourteenDaysAgo
  );

  const { rows: endedCountRows } = await db.query(
    `SELECT (
       (SELECT COUNT(*)::int FROM tenancies WHERE ${cleanRole === "tenant" ? "tenant_id" : "landlord_id"} = $1 AND LOWER(status) = 'ended')
       + (SELECT COUNT(*)::int FROM leases WHERE ${cleanRole === "tenant" ? "tenant_id" : "landlord_id"} = $1 AND LOWER(status) IN ('ended', 'terminated', 'expired'))
     ) AS ended_cnt`,
    [userId]
  );
  const completedCount = Number(endedCountRows[0]?.ended_cnt || 0);

  if (published.length === 0 && completedCount === 0) {
    const row = {
      user_id: userId,
      role: cleanRole,
      stars: null,
      display_label: "New · ID Verified",
      summary: "New · ID Verified — no completed tenancies yet.",
      components: {},
      review_count: 0,
    };
    await db.query(
      `INSERT INTO scores (user_id, role, stars, display_label, summary, components, review_count, updated_at)
       VALUES ($1, $2, NULL, $3, $4, '{}'::jsonb, 0, NOW())
       ON CONFLICT (user_id, role) DO UPDATE SET
         stars = NULL, display_label = EXCLUDED.display_label, summary = EXCLUDED.summary,
         components = EXCLUDED.components, review_count = 0, updated_at = NOW()`,
      [userId, cleanRole, row.display_label, row.summary]
    );
    return row;
  }

  const avgOf = (arr, fallback = 4.0) =>
    arr.length ? arr.reduce((s, n) => s + Number(n), 0) / arr.length : fallback;

  let stars;
  let components;
  let summary;

  if (cleanRole === "tenant") {
    // 1. On-time payment rate (40%)
    const { rows: invStats } = await db.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE LOWER(status) = 'paid' AND (paid_at IS NULL OR due_date IS NULL OR paid_at::date <= due_date))::int AS on_time
       FROM rent_invoices
       WHERE tenant_id = $1 AND LOWER(COALESCE(status,'')) <> 'void'`,
      [userId]
    );
    const totalInv = Number(invStats[0]?.total || 0);
    const onTimeRate = totalInv > 0 ? Number(invStats[0].on_time) / totalInv : 1.0;
    const onTimeStars = 1 + 4 * onTimeRate; // 1.0 to 5.0

    // 2. Condition at move-out (30%)
    const condVals = published
      .map((r) => Number(r.ratings_breakdown?.condition || r.rating))
      .filter((n) => Number.isFinite(n) && n > 0);
    const condStars = avgOf(condVals, 4.5);

    // 3. Reviews from past landlords (20%)
    const revStars = avgOf(published.map((r) => Number(r.rating)), 4.5);

    // 4. Would-rent-again (10%)
    const wraRows = published.filter((r) => r.would_rent_again !== null && r.would_rent_again !== undefined);
    const wraRate = wraRows.length ? wraRows.filter((r) => r.would_rent_again).length / wraRows.length : 1.0;
    const wraStars = 1 + 4 * wraRate;

    stars = Number((onTimeStars * 0.4 + condStars * 0.3 + revStars * 0.2 + wraStars * 0.1).toFixed(1));
    stars = Math.max(1.0, Math.min(5.0, stars));
    components = {
      onTimePayment: { weight: 0.4, score: Number(onTimeStars.toFixed(1)), onTimeRate: Math.round(onTimeRate * 100) },
      moveOutCondition: { weight: 0.3, score: Number(condStars.toFixed(1)) },
      landlordReviews: { weight: 0.2, score: Number(revStars.toFixed(1)) },
      wouldRentAgain: { weight: 0.1, score: Number(wraStars.toFixed(1)) },
    };
    summary = `${stars.toFixed(1)}/5 Tenant Reliability across ${published.length} review(s) (${Math.round(onTimeRate * 100)}% on-time rent).`;
  } else {
    // Landlord score: 35% maintenance responsiveness, 30% deposit fairness, 20% listing accuracy, 15% overall reviews
    const { rows: mStats } = await db.query(
      `SELECT AVG(EXTRACT(EPOCH FROM (mr.acknowledged_at - mr.created_at)) / 3600.0) AS avg_resp_hrs
       FROM maintenance_requests mr
       JOIN properties p ON p.id = mr.property_id
       WHERE p.landlord_id = $1 AND mr.acknowledged_at IS NOT NULL`,
      [userId]
    );
    const avgHrs = mStats[0]?.avg_resp_hrs !== null && mStats[0]?.avg_resp_hrs !== undefined ? Number(mStats[0].avg_resp_hrs) : 12;
    const respStars = avgHrs <= 6 ? 5.0 : avgHrs <= 24 ? 4.5 : avgHrs <= 48 ? 4.0 : avgHrs <= 72 ? 3.2 : 2.5;

    const depVals = published
      .map((r) => Number(r.ratings_breakdown?.depositFairness || r.rating))
      .filter((n) => Number.isFinite(n) && n > 0);
    const depStars = avgOf(depVals, 4.5);

    const accVals = published
      .map((r) => Number(r.ratings_breakdown?.listingAccuracy || r.rating))
      .filter((n) => Number.isFinite(n) && n > 0);
    const accStars = avgOf(accVals, 4.5);

    const revStars = avgOf(published.map((r) => Number(r.rating)), 4.5);

    stars = Number((respStars * 0.35 + depStars * 0.3 + accStars * 0.2 + revStars * 0.15).toFixed(1));
    stars = Math.max(1.0, Math.min(5.0, stars));
    components = {
      maintenanceResponsiveness: { weight: 0.35, score: Number(respStars.toFixed(1)), avgResponseHours: Number(avgHrs.toFixed(1)) },
      depositFairness: { weight: 0.3, score: Number(depStars.toFixed(1)) },
      listingAccuracy: { weight: 0.2, score: Number(accStars.toFixed(1)) },
      overallReviews: { weight: 0.15, score: Number(revStars.toFixed(1)) },
    };
    summary = `${stars.toFixed(1)}/5 Landlord Score across ${published.length} review(s).`;
  }

  const displayLabel = `${stars.toFixed(1)}/5 (${published.length} review${published.length === 1 ? "" : "s"})`;
  await db.query(
    `INSERT INTO scores (user_id, role, stars, display_label, summary, components, review_count, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, NOW())
     ON CONFLICT (user_id, role) DO UPDATE SET
       stars = EXCLUDED.stars, display_label = EXCLUDED.display_label, summary = EXCLUDED.summary,
       components = EXCLUDED.components, review_count = EXCLUDED.review_count, updated_at = NOW()`,
    [userId, cleanRole, stars, displayLabel, summary, JSON.stringify(components), published.length]
  );

  return {
    user_id: userId,
    role: cleanRole,
    stars,
    display_label: displayLabel,
    summary,
    components,
    review_count: published.length,
  };
}
