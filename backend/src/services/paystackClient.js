import crypto from "node:crypto";
import { logWarn } from "../utils/logger.js";

const PAYSTACK_BASE = "https://api.paystack.co";
let cachedBanks = { data: null, expiresAt: 0 };

function getSecretKey() {
  return process.env.PAYSTACK_SECRET_KEY || "";
}

async function paystackFetch(path, options = {}, retries = 0) {
  const secret = getSecretKey();
  if (!secret) {
    const err = new Error("PAYSTACK_SECRET_KEY is not configured");
    err.statusCode = 503;
    throw err;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${PAYSTACK_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.status === false) {
      const err = new Error(json.message || `Paystack error (${res.status})`);
      err.statusCode = res.status >= 500 ? 502 : res.status || 400;
      throw err;
    }
    return json.data;
  } catch (err) {
    if (retries > 0 && (err.name === "AbortError" || err.statusCode >= 500)) {
      return paystackFetch(path, options, retries - 1);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  const configuredSecret = getSecretKey();
  if (process.env.NODE_ENV === "production" && !configuredSecret) {
    return false;
  }
  const secret = configuredSecret || "dev-paystack-secret";
  if (!signatureHeader || !rawBody) return false;
  const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(String(signatureHeader));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function initializeTransaction({
  email,
  amountKobo,
  reference,
  callbackUrl,
  metadata,
  channels,
  subaccount,
  transactionCharge,
  bearer = "account",
}) {
  const isProd = process.env.NODE_ENV === "production";
  const provider = (process.env.PAYMENTS_PROVIDER || (getSecretKey() ? "paystack" : isProd ? "paystack" : "fake")).toLowerCase();
  if (isProd && (provider === "fake" || provider === "mock" || !getSecretKey())) {
    const err = new Error("Fake payment provider is disabled in production. Configure PAYSTACK_SECRET_KEY.");
    err.statusCode = 503;
    throw err;
  }
  if ((provider === "fake" || !getSecretKey()) && process.env.NODE_ENV === "test") {
    return {
      authorization_url: `/payments/callback?reference=${encodeURIComponent(reference)}`,
      access_code: `test_ac_${reference.slice(-8)}`,
      reference,
      requestPayload: {
        email,
        amount: Number(amountKobo),
        subaccount: subaccount || undefined,
        transaction_charge: subaccount ? Number(transactionCharge || 0) : undefined,
        bearer: subaccount ? bearer : undefined,
      },
    };
  }
  if (!getSecretKey()) {
    const err = new Error("Paystack secret key is not configured.");
    err.statusCode = 503;
    throw err;
  }

  const body = {
    email,
    amount: Number(amountKobo),
    currency: "NGN",
    reference,
    callback_url: callbackUrl,
    metadata,
    channels: channels || ["card", "bank_transfer", "ussd"],
  };
  if (subaccount) {
    body.subaccount = subaccount;
    body.transaction_charge = Number(transactionCharge || 0);
    body.bearer = bearer === "subaccount" ? "subaccount" : "account";
  }

  return paystackFetch("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function verifyTransaction(reference) {
  const isProd = process.env.NODE_ENV === "production";
  const provider = (process.env.PAYMENTS_PROVIDER || "paystack").toLowerCase();
  if (isProd && (provider === "fake" || provider === "mock" || !getSecretKey())) {
    const err = new Error("Paystack verification unavailable in production without PAYSTACK_SECRET_KEY.");
    err.statusCode = 503;
    throw err;
  }
  if (!getSecretKey() && process.env.NODE_ENV === "test") {
    return null;
  }
  return paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" }, 1);
}

export async function listBanks() {
  if (cachedBanks.data && cachedBanks.expiresAt > Date.now()) {
    return cachedBanks.data;
  }
  const banks = await paystackFetch("/bank?country=nigeria", { method: "GET" }, 1);
  cachedBanks = { data: banks, expiresAt: Date.now() + 24 * 3600 * 1000 };
  return banks;
}

export async function resolveAccountNumber(accountNumber, bankCode) {
  return paystackFetch(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    { method: "GET" },
    1
  );
}

export async function createSubaccount({ businessName, settlementBank, accountNumber, percentageCharge }) {
  if (!getSecretKey() && process.env.NODE_ENV === "test") {
    return { subaccount_code: `ACCT_test_${crypto.randomBytes(4).toString("hex")}` };
  }
  return paystackFetch("/subaccount", {
    method: "POST",
    body: JSON.stringify({
      business_name: businessName,
      settlement_bank: settlementBank,
      account_number: accountNumber,
      percentage_charge: Number(percentageCharge ?? 3.0),
    }),
  });
}

export async function createRefund({ transactionReference, amountKobo }) {
  if (!getSecretKey() && process.env.NODE_ENV === "test") {
    logWarn("paystack.refund.test", { transactionReference, amountKobo });
    return { id: `rf_test_${Date.now()}`, status: "processed" };
  }
  return paystackFetch("/refund", {
    method: "POST",
    body: JSON.stringify({ transaction: transactionReference, amount: Number(amountKobo) }),
  });
}

