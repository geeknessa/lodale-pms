import express from "express";
import { pool, withTransaction } from "../db/db.js";
import { verifyWebhookSignature } from "../services/paystackClient.js";
import { applyPaymentSettlement } from "../services/paymentSettlementService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

router.post(
  "/paystack",
  express.raw({ type: "application/json" }),
  asyncHandler(async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const sig = req.headers["x-paystack-signature"];

    if (!verifyWebhookSignature(rawBody, sig)) {
      return res.sendStatus(401);
    }

    const payload = JSON.parse(rawBody.toString("utf8"));
    const eventType = String(payload.event || "");
    const data = payload.data || {};
    const eventId = `${data.id || data.reference || "evt"}:${eventType}`;
    const reference = data.reference || null;

    await withTransaction(async (tx) => {
      const { rowCount } = await tx.query(
        `INSERT INTO webhook_events (provider, event_id, event_type, reference, payload)
         VALUES ('paystack', $1, $2, $3, $4)
         ON CONFLICT (event_id) DO NOTHING`,
        [eventId, eventType, reference, JSON.stringify(payload)]
      );

      if (rowCount === 0) {
        return; // Duplicate event -> idempotent 200 OK
      }

      if (eventType === "charge.success" && reference) {
        await applyPaymentSettlement(tx, {
          reference,
          amountKobo: Number(data.amount || 0),
          currency: data.currency || "NGN",
          channel: data.channel || "paystack",
          providerRef: String(data.id || reference),
        });
      } else if (eventType === "refund.processed" && reference) {
        await tx.query(
          `UPDATE payment_transactions SET status = 'refunded', refund_status = 'processed', updated_at = NOW() WHERE reference = $1`,
          [reference]
        );
      } else if (eventType === "charge.dispute.create" && reference) {
        await tx.query(
          `UPDATE payment_transactions SET disputed = TRUE, updated_at = NOW() WHERE reference = $1`,
          [reference]
        );
      }
    });

    res.sendStatus(200);
  })
);

export default router;

