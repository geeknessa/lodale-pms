import crypto from "node:crypto";
import express from "express";
import { pool } from "../db/db.js";
import { requireAuth } from "../middlewares/authMiddleware.js";
import { getActiveFeeSettings } from "../services/paymentSettlementService.js";
import { audit } from "../utils/audit.js";

const router = express.Router();

function sha256(val) {
  return crypto.createHash("sha256").update(String(val)).digest("hex");
}

export function renderFeeDisclosure(feeSettings = {}) {
  const version = Number(feeSettings.version || 1);
  const feeBps = Number(feeSettings.platform_fee_bps ?? 300);
  const feePercent = Number((feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2));
  const feePercentLabel = `${feePercent}%`;
  const exampleRentNaira = 1000000;
  const exampleFeeNaira = Math.round((exampleRentNaira * feeBps) / 10000);
  const exampleNetNaira = exampleRentNaira - exampleFeeNaira;

  const statement1 = `Lodale deducts a ${feePercentLabel} platform fee from every rent payment collected through Lodale before payout to your bank account.`;
  const exampleText = `Example: on a rent payment of ₦${exampleRentNaira.toLocaleString("en-NG")}, the Lodale fee is ₦${exampleFeeNaira.toLocaleString("en-NG")} and you receive ₦${exampleNetNaira.toLocaleString("en-NG")}.`;
  const statement2 = `All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.`;
  const text = `${statement1} ${exampleText} ${statement2}`;
  const textHash = sha256(text);

  return {
    version,
    feeBps,
    feePercent,
    feePercentLabel,
    lineTypes: Array.isArray(feeSettings.fee_line_types) ? feeSettings.fee_line_types : ["rent"],
    paystackFeeBearer: feeSettings.paystack_fee_bearer || "account",
    exampleRentNaira,
    exampleFeeNaira,
    exampleNetNaira,
    statement1,
    exampleText,
    statement2,
    text,
    textHash,
  };
}

router.get("/disclosure", requireAuth, async (req, res, next) => {
  try {
    const feeSettings = await getActiveFeeSettings(pool);
    const rendered = renderFeeDisclosure(feeSettings);
    const sessionId = String(req.user.sid || "default");

    const { rows } = await pool.query(
      `SELECT id, accepted_at
       FROM landlord_fee_acknowledgements
       WHERE user_id = $1 AND session_id = $2 AND fee_version = $3
       ORDER BY accepted_at DESC
       LIMIT 1`,
      [req.user.id, sessionId, rendered.version]
    );

    res.json({
      ...rendered,
      sessionId,
      acceptedForSession: rows.length > 0,
      acceptedAt: rows[0]?.accepted_at || null,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/disclosure/accept", requireAuth, async (req, res, next) => {
  try {
    const { version, accepted } = req.body || {};
    if (accepted !== true) {
      return res.status(400).json({
        error: "You must tick the confirmation checkbox to accept the fee disclosure.",
        code: "ACCEPTANCE_REQUIRED",
      });
    }

    const feeSettings = await getActiveFeeSettings(pool);
    const rendered = renderFeeDisclosure(feeSettings);

    if (version !== undefined && Number(version) !== rendered.version) {
      return res.status(409).json({
        error: "The platform fee settings have been updated. Please review and accept the latest disclosure.",
        code: "FEE_VERSION_MISMATCH",
        currentVersion: rendered.version,
      });
    }

    const sessionId = String(req.user.sid || "default");
    const uaHash = sha256(req.headers["user-agent"] || "");

    const { rows } = await pool.query(
      `INSERT INTO landlord_fee_acknowledgements (
         id, user_id, session_id, fee_version, fee_bps, accepted_at, ip, user_agent_hash, disclosure_text_hash
       )
       VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), $5, $6, $7)
       RETURNING id, accepted_at, fee_version, fee_bps, session_id`,
      [
        req.user.id,
        sessionId,
        rendered.version,
        rendered.feeBps,
        req.ip || null,
        uaHash,
        rendered.textHash,
      ]
    );

    await audit.record(pool, {
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      action: "LANDLORD_FEE_DISCLOSURE_ACCEPTED",
      entity: "landlord_fee_acknowledgement",
      entityId: rows[0].id,
      afterState: {
        feeVersion: rendered.version,
        feeBps: rendered.feeBps,
        sessionId,
        textHash: rendered.textHash,
      },
      ip: req.ip || null,
      userAgent: req.headers["user-agent"] || null,
    });

    res.json({
      ok: true,
      feeAckRequired: false,
      acknowledgementId: rows[0].id,
      version: rendered.version,
      feeBps: rendered.feeBps,
      acceptedAt: rows[0].accepted_at,
      sessionId,
    });
  } catch (err) {
    next(err);
  }
});

const listAcceptancesHandler = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, session_id AS "sessionId", fee_version AS "feeVersion", fee_bps AS "feeBps",
              accepted_at AS "acceptedAt", ip, disclosure_text_hash AS "disclosureTextHash",
              session_id, fee_version, fee_bps, accepted_at, disclosure_text_hash
       FROM landlord_fee_acknowledgements
       WHERE user_id = $1
       ORDER BY accepted_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ items: rows, nextCursor: null, total: rows.length, acceptances: rows, acknowledgements: rows });
  } catch (err) {
    next(err);
  }
};

router.get("/acceptances", requireAuth, listAcceptancesHandler);
router.get("/acknowledgements", requireAuth, listAcceptancesHandler);

export default router;
