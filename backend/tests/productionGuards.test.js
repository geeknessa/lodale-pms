import test from "node:test";
import assert from "node:assert/strict";
import { lookupNin } from "../src/services/identityProvider.js";
import { initializeTransaction, verifyTransaction } from "../src/services/paystackClient.js";

test("Production guard: lookupNin rejects mock identity provider when NODE_ENV=production", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevProv = process.env.IDENTITY_PROVIDER;
  try {
    process.env.NODE_ENV = "production";
    process.env.IDENTITY_PROVIDER = "mock";
    await assert.rejects(
      () => lookupNin("12345678901"),
      (err) => err.statusCode === 503 && /disabled in production/i.test(err.message)
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevProv === undefined) delete process.env.IDENTITY_PROVIDER;
    else process.env.IDENTITY_PROVIDER = prevProv;
  }
});

test("Production guard: lookupNin rejects real provider without credentials when NODE_ENV=production", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevProv = process.env.IDENTITY_PROVIDER;
  const prevUrl = process.env.IDENTITY_API_URL;
  const prevKey = process.env.IDENTITY_API_KEY;
  try {
    process.env.NODE_ENV = "production";
    process.env.IDENTITY_PROVIDER = "real";
    delete process.env.IDENTITY_API_URL;
    delete process.env.IDENTITY_API_KEY;
    await assert.rejects(
      () => lookupNin("12345678901"),
      (err) => err.statusCode === 503 && /credentials are not configured/i.test(err.message)
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevProv === undefined) delete process.env.IDENTITY_PROVIDER;
    else process.env.IDENTITY_PROVIDER = prevProv;
    if (prevUrl !== undefined) process.env.IDENTITY_API_URL = prevUrl;
    if (prevKey !== undefined) process.env.IDENTITY_API_KEY = prevKey;
  }
});

test("Production guard: Paystack client rejects fake payments provider in production", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevProv = process.env.PAYMENTS_PROVIDER;
  const prevKey = process.env.PAYSTACK_SECRET_KEY;
  try {
    process.env.NODE_ENV = "production";
    process.env.PAYMENTS_PROVIDER = "fake";
    delete process.env.PAYSTACK_SECRET_KEY;
    await assert.rejects(
      () =>
        initializeTransaction({
          email: "tenant@example.com",
          amountKobo: 35000000,
          reference: "LDL-TEST-PROD-GUARD",
          callbackUrl: "https://app.lodale.ng/payments/callback",
        }),
      (err) => err.statusCode === 503 && /disabled in production/i.test(err.message)
    );
    await assert.rejects(
      () => verifyTransaction("LDL-TEST-PROD-GUARD"),
      (err) => err.statusCode === 503
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevProv === undefined) delete process.env.PAYMENTS_PROVIDER;
    else process.env.PAYMENTS_PROVIDER = prevProv;
    if (prevKey !== undefined) process.env.PAYSTACK_SECRET_KEY = prevKey;
  }
});
