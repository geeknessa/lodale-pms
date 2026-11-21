/**
 * Integer-only kobo money utilities. Never use floating-point arithmetic for money.
 */

export function toKobo(naira) {
  const num = Number(naira || 0);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid naira amount: ${naira}`);
  }
  return Math.round(num * 100);
}

export function koboToNaira(kobo) {
  return Number(BigInt(Math.round(Number(kobo || 0)))) / 100;
}

/**
 * Computes ROUND(amountKobo * bps / 10000) using integer arithmetic (half-up).
 */
export function calcBpsKobo(amountKobo, bps) {
  const amt = BigInt(Math.round(Number(amountKobo || 0)));
  const rate = BigInt(Math.round(Number(bps || 0)));
  if (amt < 0n || rate < 0n) throw new Error("Negative values not allowed");
  return Number((amt * rate + 5000n) / 10000n);
}

export function calcPlatformFeeKobo(amountKobo, feeBps = Number(process.env.LODALE_PLATFORM_FEE_BPS || 300)) {
  return calcBpsKobo(amountKobo, feeBps);
}

export function planInstallmentCount(plan) {
  const p = String(plan || "").toLowerCase();
  if (p === "annual") return 1;
  if (p === "bi_annual" || p === "bi-annual" || p === "biannual") return 2;
  if (p === "quarterly") return 4;
  if (p === "monthly") return 12;
  throw new Error(`Unsupported payment plan: ${plan}`);
}

/**
 * Splits annualRentKobo across plan installments with exact integer sum.
 * Any remainder kobo is added to the final installment.
 */
export function splitRentByPlan(annualRentKobo, plan) {
  const total = BigInt(Math.round(Number(annualRentKobo || 0)));
  const count = BigInt(planInstallmentCount(plan));
  const base = total / count;
  const remainder = total % count;
  const installments = [];
  for (let i = 0n; i < count; i++) {
    installments.push(Number(i === count - 1n ? base + remainder : base));
  }
  return installments;
}

