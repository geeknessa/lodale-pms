import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateFee,
  calculateRefundFeeReversalKobo,
  estimatePaystackProcessingFeeKobo,
  roundLineFeeKobo,
} from "../src/utils/fees.js";

test("Fee Engine: 1 kobo and odd kobo amounts with half-up rounding", () => {
  // 1 kobo at 300 bps: (1 * 300 + 5000) / 10000 = 0 kobo
  const oneKobo = calculateFee({ lines: [{ lineType: "rent", amountKobo: 1 }], bps: 300 });
  assert.equal(oneKobo.basisKobo, 1);
  assert.equal(oneKobo.feeKobo, 0);
  assert.equal(oneKobo.netKobo, 1);

  // Exact .5 kobo boundary: 50 kobo at 100 bps (1%) = 0.5 kobo -> rounds half-up to 1 kobo
  const halfKobo = calculateFee({ lines: [{ lineType: "rent", amountKobo: 50 }], bps: 100 });
  assert.equal(halfKobo.feeKobo, 1);
  assert.equal(halfKobo.netKobo, 49);

  // Just below .5 kobo: 49 kobo at 100 bps (1%) = 0.49 kobo -> rounds to 0 kobo
  const belowHalf = calculateFee({ lines: [{ lineType: "rent", amountKobo: 49 }], bps: 100 });
  assert.equal(belowHalf.feeKobo, 0);
  assert.equal(belowHalf.netKobo, 49);

  // Odd kobo amount: 33333 kobo (₦333.33) at 300 bps = 999.99 kobo -> 1000 kobo
  const oddKobo = calculateFee({ lines: [{ lineType: "rent", amountKobo: 33333 }], bps: 300 });
  assert.equal(oddKobo.feeKobo, 1000);
  assert.equal(oddKobo.netKobo, 32333);
});

test("Fee Engine: 350,000 naira quarterly (fee 10,500) and 1,000,000 naira (fee 30,000)", () => {
  // ₦350,000 = 35,000,000 kobo -> 3% fee = ₦10,500 (1,050,000 kobo), net = ₦339,500 (33,950,000 kobo)
  const quarterly = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 35_000_000 }],
    bps: 300,
    lineTypes: ["rent"],
  });
  assert.equal(quarterly.totalKobo, 35_000_000);
  assert.equal(quarterly.basisKobo, 35_000_000);
  assert.equal(quarterly.feeKobo, 1_050_000);
  assert.equal(quarterly.netKobo, 33_950_000);

  // ₦1,000,000 = 100,000,000 kobo -> 3% fee = ₦30,000 (3,000,000 kobo), net = ₦970,000 (97,000,000 kobo)
  const oneMillion = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 100_000_000 }],
    bps: 300,
    lineTypes: ["rent"],
  });
  assert.equal(oneMillion.totalKobo, 100_000_000);
  assert.equal(oneMillion.basisKobo, 100_000_000);
  assert.equal(oneMillion.feeKobo, 3_000_000);
  assert.equal(oneMillion.netKobo, 97_000_000);
});

test("Fee Engine: multi-line invoices where only the rent line carries the fee", () => {
  const res = calculateFee({
    lines: [
      { lineType: "rent", amountKobo: 100_000_000 }, // ₦1,000,000 -> fee ₦30,000 (3,000,000 kobo)
      { lineType: "service_charge", amountKobo: 15_000_000 }, // ₦150,000 -> fee 0
      { lineType: "deposit", amountKobo: 20_000_000 }, // ₦200,000 -> fee 0
      { lineType: "late_fee", amountKobo: 5_000_000 }, // ₦50,000 -> fee 0
      { lineType: "other", amountKobo: 1_000_000 }, // ₦10,000 -> fee 0
    ],
    bps: 300,
    lineTypes: ["rent"],
  });

  assert.equal(res.totalKobo, 141_000_000);
  assert.equal(res.basisKobo, 100_000_000);
  assert.equal(res.feeKobo, 3_000_000);
  assert.equal(res.netKobo, 138_000_000);
});

test("Fee Engine: zero fee types, changed bps, many invoices in one payment, per-line rounding sum, and maximum amounts", () => {
  // Zero fee types -> 0 fee
  const zeroTypes = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 50_000_000 }],
    bps: 300,
    lineTypes: [],
  });
  assert.equal(zeroTypes.basisKobo, 0);
  assert.equal(zeroTypes.feeKobo, 0);
  assert.equal(zeroTypes.netKobo, 50_000_000);

  // Changed bps (450 bps = 4.5% on ₦1,000,000 -> ₦45,000 = 4,500,000 kobo)
  const changedBps = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 100_000_000 }],
    bps: 450,
    lineTypes: ["rent", "service_charge"],
  });
  assert.equal(changedBps.feeKobo, 4_500_000);
  assert.equal(changedBps.netKobo, 95_500_000);

  // Many invoices in one payment: per-line rounding summed vs aggregate rounding
  // Two lines of 50 kobo at 100 bps (1%): each line is 0.5 kobo -> 1 kobo each -> sum = 2 kobo
  const multiPerLine = calculateFee({
    lines: [
      { lineType: "rent", amountKobo: 50 },
      { lineType: "rent", amountKobo: 50 },
    ],
    bps: 100,
    lineTypes: ["rent"],
  });
  assert.equal(multiPerLine.feeKobo, 2);
  assert.equal(multiPerLine.netKobo, 98);

  // Maximum large amount: ₦500,000,000 (50,000,000,000 kobo) at 300 bps -> 1,500,000,000 kobo
  const maxRes = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 50_000_000_000 }],
    bps: 300,
    lineTypes: ["rent"],
  });
  assert.equal(maxRes.feeKobo, 1_500_000_000);
  assert.equal(maxRes.netKobo, 48_500_000_000);
  assert.equal(Number(roundLineFeeKobo(50_000_000_000, 300)), 1_500_000_000);
});

test("Fee Engine: Paystack processing fee estimate and proportional refund reversal", () => {
  // Under ₦2,500 (e.g. ₦1,000 = 100,000 kobo): 1.5% only = 1,500 kobo (₦15)
  assert.equal(estimatePaystackProcessingFeeKobo(100_000), 1500);
  // Over ₦2,500 (e.g. ₦10,000 = 1,000,000 kobo): 1.5% (15,000) + ₦100 (10,000) = 25,000 kobo (₦250)
  assert.equal(estimatePaystackProcessingFeeKobo(1_000_000), 25_000);
  // Capped at ₦2,000 (200,000 kobo) on ₦350,000 (35,000,000 kobo)
  assert.equal(estimatePaystackProcessingFeeKobo(35_000_000), 200_000);

  // Full refund reverses 100% of fee
  assert.equal(
    calculateRefundFeeReversalKobo({
      refundAmountKobo: 35_000_000,
      paymentAmountKobo: 35_000_000,
      originalFeeKobo: 1_050_000,
    }),
    1_050_000
  );
  // 50% refund reverses 50% of fee
  assert.equal(
    calculateRefundFeeReversalKobo({
      refundAmountKobo: 17_500_000,
      paymentAmountKobo: 35_000_000,
      originalFeeKobo: 1_050_000,
    }),
    525_000
  );
});
