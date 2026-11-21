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
  const provider = (process.env.PAYMENTS_PROVIDER || (getSecretKey() ? "paystack" : "fake")).toLowerCase();
  if (provider === "fake" || !getSecretKey()) {
    return {
      authorization_url: `/dev/pay/${reference}`,
      access_code: `fake_ac_${reference.slice(-8)}`,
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
  const provider = (process.env.PAYMENTS_PROVIDER || (getSecretKey() ? "paystack" : "fake")).toLowerCase();
  if (provider === "fake" || !getSecretKey()) {
    return null;
  }
  return paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" }, 1);
}

export async function listBanks() {
  if (cachedBanks.data && cachedBanks.expiresAt > Date.now()) {
    return cachedBanks.data;
  }
  if (!getSecretKey()) {
    const fallback = [
      { name: "Access Bank", code: "044" },
      { name: "Guaranty Trust Bank", code: "058" },
      { name: "United Bank For Africa", code: "033" },
      { name: "Zenith Bank", code: "057" },
      { name: "Wema Bank", code: "035" },
    ];
    cachedBanks = { data: fallback, expiresAt: Date.now() + 3600 * 1000 };
    return fallback;
  }
  const banks = await paystackFetch("/bank?country=nigeria", { method: "GET" }, 1);
  cachedBanks = { data: banks, expiresAt: Date.now() + 24 * 3600 * 1000 };
  return banks;
}

export async function resolveAccountNumber(accountNumber, bankCode) {
  if (!getSecretKey()) {
    return { account_number: accountNumber, account_name: "VERIFIED DEMO ACCOUNT", bank_id: 1 };
  }
  return paystackFetch(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    { method: "GET" },
    1
  );
}

export async function createSubaccount({ businessName, settlementBank, accountNumber, percentageCharge }) {
  if (!getSecretKey()) {
    return { subaccount_code: `ACCT_fake_${crypto.randomBytes(4).toString("hex")}` };
  }
  return paystackFetch("/subaccount", {
    method: "POST",
    body: JSON.stringify({
      business_name: businessName,
      settlement_bank: settlementBank,
      account_number: accountNumber,
      percentage_charge: Number(percentageCharge ?? 1.5),
    }),
  });
}

export async function createRefund({ transactionReference, amountKobo }) {
  if (!getSecretKey()) {
    logWarn("paystack.refund.fake", { transactionReference, amountKobo });
    return { id: `rf_fake_${Date.now()}`, status: "processed" };
  }
  return paystackFetch("/refund", {
    method: "POST",
    body: JSON.stringify({ transaction: transactionReference, amount: Number(amountKobo) }),
  });
}

