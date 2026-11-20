import { pool } from "../db/db.js";

export async function getUserTrustScore(userId, db = pool) {
  const { rows: revRows } = await db.query(
    `SELECT rating FROM ratings WHERE ratee_id = $1 AND is_hidden = FALSE`,
    [userId]
  );
  if (revRows.length === 0) {
    return { badge: "New · ID Verified", stars: null, reviewCount: 0, onTimeRate: null };
  }
  const avg = Number((revRows.reduce((s, r) => s + Number(r.rating || 0), 0) / revRows.length).toFixed(1));

  const { rows: invRows } = await db.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'paid' AND (paid_at IS NULL OR paid_at::date <= due_date))::int AS on_time
     FROM rent_invoices WHERE tenant_id = $1`,
    [userId]
  );
  const totalInv = invRows[0]?.total || 0;
  const onTimeRate = totalInv > 0 ? Math.round((invRows[0].on_time / totalInv) * 100) : 100;

  return {
    badge: `${avg}★ (${revRows.length} reviews)`,
    stars: avg,
    reviewCount: revRows.length,
    onTimeRate,
  };
}

