/**
 * Lodale Platform Fee Engine (BigInt-safe integer kobo arithmetic).
 *
 * Business Rule & Rounding Specification:
 * - All money values are integer kobo (1 NGN = 100 kobo). Floating-point math is never used.
 * - Fee settings default to:
 *     platform_fee_bps = 300 (3.00%)
 *     fee_line_types = ["rent"]
 *     paystack_fee_bearer = "account"
 * - Per-line fee calculation with Half-Up rounding to the nearest kobo:
 *     lineFeeKobo = floor((lineAmountKobo * bps + 5000) / 10000)
 *   Only lines whose normalized lineType is included in `lineTypes` contribute to `basisKobo` and `feeKobo`.
 * - Total invoice/payment breakdown:
 *     totalAmountKobo = sum(all line amounts)
 *     basisKobo       = sum(fee-bearing line amounts)
 *     feeKobo         = sum(per-line rounded fee for each fee-bearing line)
 *     netKobo         = totalAmountKobo - feeKobo
 */

export const DEFAULT_FEE_SETTINGS = Object.freeze({
  version: 1,
  platform_fee_bps: 300,
  fee_line_types: ["rent"],
  paystack_fee_bearer: "account",
  disclosure_template:
    "Lodale charges a {fee}% service fee on every rent payment collected through Lodale. The fee is deducted automatically before your payout. Example: on rent of ₦1,000,000, the fee is {example_fee} and you receive {example_net}.\nAll rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.",
});

/**
 * Round half up to the nearest integer kobo: floor((amountKobo * bps + 5000) / 10000).
 */
export function roundLineFeeKobo(amountKobo, bps) {
  const amt = BigInt(Math.round(Number(amountKobo ?? 0)));
  const rate = BigInt(Math.round(Number(bps ?? 0)));
  if (amt < 0n) {
    throw new Error(`Invalid negative line amount in kobo: ${amountKobo}`);
  }
  if (rate < 0n || rate > 10000n) {
    throw new Error(`Invalid fee basis points (must be 0..10000): ${bps}`);
  }
  if (amt === 0n || rate === 0n) return 0n;
  return (amt * rate + 5000n) / 10000n;
}

/**
 * Computes { totalKobo, basisKobo, feeKobo, netKobo, lineBreakdowns } across one or more invoice lines.
 *
 * @param {Object} params
 * @param {Array<{amountKobo?: number|bigint, amount_kobo?: number|bigint, amount?: number, lineType?: string, line_type?: string, type?: string}>} params.lines
 * @param {number} [params.bps=300] - Fee in basis points (300 = 3.00%)
 * @param {string[]} [params.lineTypes=["rent"]] - Line types that carry the platform fee
 */
export function calculateFee({
  lines = [],
  bps = DEFAULT_FEE_SETTINGS.platform_fee_bps,
  lineTypes = DEFAULT_FEE_SETTINGS.fee_line_types,
} = {}) {
  if (!Array.isArray(lines)) {
    throw new Error("calculateFee requires a lines array");
  }
  const rate = BigInt(Math.round(Number(bps ?? 0)));
  if (rate < 0n || rate > 10000n) {
    throw new Error(`Invalid fee basis points: ${bps}`);
  }

  const eligibleSet = new Set(
    (Array.isArray(lineTypes) ? lineTypes : ["rent"]).map((t) => String(t || "").trim().toLowerCase())
  );

  let totalBig = 0n;
  let basisBig = 0n;
  let feeBig = 0n;
  const lineBreakdowns = [];

  for (const line of lines) {
    if (!line) continue;
    const rawKobo =
      line.amountKobo !== undefined
        ? line.amountKobo
        : line.amount_kobo !== undefined
          ? line.amount_kobo
          : line.amount !== undefined
            ? Math.round(Number(line.amount) * 100)
            : 0;
    const amt = BigInt(Math.round(Number(rawKobo)));
    if (amt < 0n) {
      throw new Error(`Negative line amount is not allowed: ${rawKobo}`);
    }

    const typeNorm = String(line.lineType || line.line_type || line.type || "rent")
      .trim()
      .toLowerCase();
    const isFeeBearing = eligibleSet.has(typeNorm);
    const lineFee = isFeeBearing ? roundLineFeeKobo(amt, rate) : 0n;

    totalBig += amt;
    if (isFeeBearing) {
      basisBig += amt;
      feeBig += lineFee;
    }

    lineBreakdowns.push({
      lineType: typeNorm,
      amountKobo: Number(amt),
      feeBearing: isFeeBearing,
      feeKobo: Number(lineFee),
      netKobo: Number(amt - lineFee),
    });
  }

  const netBig = totalBig - feeBig;

  return {
    totalKobo: Number(totalBig),
    basisKobo: Number(basisBig),
    feeKobo: Number(feeBig),
    netKobo: Number(netBig),
    bps: Number(rate),
    lineBreakdowns,
  };
}

/**
 * Estimates Paystack's standard Nigeria local transaction processing fee in kobo:
 * 1.5% + NGN 100 (10,000 kobo), waived for transactions under NGN 2,500 (250,000 kobo),
 * capped at NGN 2,000 (200,000 kobo).
 */
export function estimatePaystackProcessingFeeKobo(amountKobo) {
  const amt = BigInt(Math.round(Number(amountKobo ?? 0)));
  if (amt <= 0n) return 0;
  const pctFee = (amt * 150n + 5000n) / 10000n; // 1.5%
  const flatWaiverThreshold = 250000n; // ₦2,500 in kobo
  const flatFee = amt < flatWaiverThreshold ? 0n : 10000n; // ₦100 in kobo
  const cap = 200000n; // ₦2,000 in kobo
  const total = pctFee + flatFee;
  return Number(total > cap ? cap : total);
}

/**
 * Computes proportional fee reversal in kobo for a refund of `refundAmountKobo`
 * against an original payment of `paymentAmountKobo` with `originalFeeKobo` (half-up).
 */
export function calculateRefundFeeReversalKobo({
  refundAmountKobo,
  paymentAmountKobo,
  originalFeeKobo,
}) {
  const refund = BigInt(Math.round(Number(refundAmountKobo ?? 0)));
  const total = BigInt(Math.round(Number(paymentAmountKobo ?? 0)));
  const fee = BigInt(Math.round(Number(originalFeeKobo ?? 0)));
  if (refund <= 0n || total <= 0n || fee <= 0n) return 0;
  if (refund >= total) return Number(fee);
  return Number((fee * refund + total / 2n) / total);
}
