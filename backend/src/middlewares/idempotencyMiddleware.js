import { pool } from "../db/db.js";

/**
 * Section 3.2 Idempotency-Key support:
 * Accepts `Idempotency-Key` header on POSTs creating money, messages, or documents.
 * Replays the first response for 24 hours for the same (key, user_id, route).
 */
export const idempotencyMiddleware = async (req, res, next) => {
  if (req.method !== "POST") return next();
  const rawKey = req.headers["idempotency-key"];
  if (!rawKey || typeof rawKey !== "string" || rawKey.trim().length === 0) {
    return next();
  }
  const key = rawKey.trim().slice(0, 128);
  const userId = req.user?.id;
  if (!userId) return next();

  const route = (req.originalUrl || req.url || "").split("?")[0];

  try {
    const { rows } = await pool.query(
      `SELECT response_status, response_body
       FROM idempotency_keys
       WHERE key = $1 AND user_id = $2 AND route = $3 AND expires_at > NOW()
       LIMIT 1`,
      [key, userId, route]
    );
    if (rows.length > 0) {
      res.setHeader("Idempotency-Replayed", "true");
      return res.status(rows[0].response_status).json(rows[0].response_body);
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
      const status = res.statusCode || 200;
      if (status >= 200 && status < 300) {
        pool
          .query(
            `INSERT INTO idempotency_keys (id, user_id, key, route, response_status, response_body, expires_at)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::jsonb, NOW() + INTERVAL '24 hours')
             ON CONFLICT (key, user_id, route) DO NOTHING`,
            [userId, key, route, status, JSON.stringify(body ?? {})]
          )
          .catch(() => {});
      }
      return origJson(body);
    };
    return next();
  } catch (err) {
    return next(err);
  }
};
