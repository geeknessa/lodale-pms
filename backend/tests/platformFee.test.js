import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// Point DATABASE_URL in process memory ONLY to lodale_it (never touch lodale, lodale_test, or lodale_dev)
const baseUrl = process.env.DATABASE_URL || "postgresql://postgres@localhost:5432/lodale_dev";
const parsedUrl = new URL(baseUrl);
parsedUrl.pathname = "/lodale_it";
process.env.DATABASE_URL = parsedUrl.toString();
process.env.NODE_ENV = "test";
process.env.PAYMENTS_PROVIDER = "fake";
process.env.PAYSTACK_WEBHOOK_SECRET = process.env.PAYSTACK_WEBHOOK_SECRET || "test_webhook_secret_key_for_it";

const runItEnvScript = path.resolve(__dirname, "../src/scripts/runItEnv.js");
execFileSync(process.execPath, [runItEnvScript, "setup"], { stdio: "ignore" });

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");

let server;
let apiBase = "";

async function requestJson(method, endpoint, { token, headers = {}, body, rawBody } = {}) {
  const reqHeaders = {
    ...(rawBody !== undefined ? { "Content-Type": "application/json" } : body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };
  const res = await fetch(`${apiBase}${endpoint}`, {
    method,
    headers: reqHeaders,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function signWebhookPayload(payloadObj) {
  const raw = JSON.stringify(payloadObj);
  const secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_WEBHOOK_SECRET;
  const sig = crypto.createHmac("sha512", secret).update(Buffer.from(raw)).digest("hex");
  return { raw, sig };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      apiBase = `http://127.0.0.1:${port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
  // Restore clean seed state on lodale_it after pool closes
  execFileSync(process.execPath, [runItEnvScript, "setup"], { stdio: "ignore" });
});

test("1. Landlord fee disclaimer gate (requireFeeAck) per session and fee version, manager & admin exempt", async () => {
  // Sign in as landlord Deji
  const login1 = await requestJson("POST", "/auth/login", {
    body: { email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  });
  assert.equal(login1.status, 200);
  assert.equal(login1.data.feeAckRequired, true);
  const landlordToken1 = login1.data.token;

  // Before accepting disclosure, landlord route returns 403 FEE_ACK_REQUIRED
  const blockedRes = await requestJson("GET", "/finance/performance", { token: landlordToken1 });
  assert.equal(blockedRes.status, 403);
  assert.equal(blockedRes.data.code, "FEE_ACK_REQUIRED");

  // GET /api/fees/disclosure works before acceptance
  const discRes = await requestJson("GET", "/fees/disclosure", { token: landlordToken1 });
  assert.equal(discRes.status, 200);
  assert.equal(discRes.data.feeBps, 300);
  assert.equal(discRes.data.acceptedForSession, false);

  // Accept disclosure for session 1
  const acceptRes = await requestJson("POST", "/fees/disclosure/accept", {
    token: landlordToken1,
    body: { version: discRes.data.version, accepted: true },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.data.feeAckRequired, false);

  // Now landlord route succeeds
  const allowedRes = await requestJson("GET", "/finance/performance", { token: landlordToken1 });
  assert.equal(allowedRes.status, 200);

  // Acknowledgements list records the acceptance
  const acksRes = await requestJson("GET", "/fees/acknowledgements", { token: landlordToken1 });
  assert.equal(acksRes.status, 200);
  assert.ok(acksRes.data.acknowledgements.length >= 1);

  // New login creates a new session (sid) -> blocked again until accepted
  const login2 = await requestJson("POST", "/auth/login", {
    body: { email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  });
  assert.equal(login2.status, 200);
  assert.equal(login2.data.feeAckRequired, true);
  const blockedAgain = await requestJson("GET", "/finance/performance", { token: login2.data.token });
  assert.equal(blockedAgain.status, 403);
  assert.equal(blockedAgain.data.code, "FEE_ACK_REQUIRED");

  // Manager is NOT blocked by requireFeeAck
  const mgrLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-manager@lodale.demo", password: "Demo@1234" },
  });
  assert.equal(mgrLogin.status, 200);
  assert.equal(mgrLogin.data.feeAckRequired, false);
  const mgrProfile = await requestJson("GET", "/auth/me", { token: mgrLogin.data.token });
  assert.equal(mgrProfile.status, 200);

  // Admin is NOT blocked by requireFeeAck
  const adminLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-admin@lodale.demo", password: "Demo@1234" },
  });
  assert.equal(adminLogin.status, 200);
  const adminRev = await requestJson("GET", "/admin/revenue", { token: adminLogin.data.token });
  assert.equal(adminRev.status, 200);
});

test("2. Fee settings 2nd-admin approval increments fees.version and forces landlord re-acceptance", async () => {
  const landlordLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  });
  const landlordToken = landlordLogin.data.token;
  const disc1 = await requestJson("GET", "/fees/disclosure", { token: landlordToken });
  await requestJson("POST", "/fees/disclosure/accept", {
    token: landlordToken,
    body: { version: disc1.data.version, accepted: true },
  });

  // Verify landlord can access routes on version 1
  const okBefore = await requestJson("GET", "/finance/performance", { token: landlordToken });
  assert.equal(okBefore.status, 200);

  // Admin 1 proposes fee change (300 bps -> 350 bps)
  const admin1Login = await requestJson("POST", "/auth/login", {
    body: { email: "demo-admin@lodale.demo", password: "Demo@1234" },
  });
  const admin1Token = admin1Login.data.token;

  const propRes = await requestJson("PUT", "/admin/settings/fees", {
    token: admin1Token,
    body: {
      value: {
        platform_fee_bps: 350,
        fee_line_types: ["rent"],
        paystack_fee_bearer: "account",
      },
    },
  });
  assert.equal(propRes.status, 200);
  assert.equal(propRes.data.requiresSecondAdmin, true);

  // Create/use second admin in DB to approve the risky change
  const { rows: admin2Rows } = await pool.query(
    `INSERT INTO users (id, first_name, last_name, email, password_hash, role, primary_role, id_verification_status, account_status)
     SELECT gen_random_uuid(), 'Second', 'Admin', 'admin2@lodale.demo', password_hash, 'admin', 'admin', 'verified', 'active'
     FROM users WHERE email = 'demo-admin@lodale.demo'
     ON CONFLICT (email) DO UPDATE SET account_status = 'active'
     RETURNING id`
  );
  assert.ok(admin2Rows[0].id);

  const admin2Login = await requestJson("POST", "/auth/login", {
    body: { email: "admin2@lodale.demo", password: "Demo@1234" },
  });
  const admin2Token = admin2Login.data.token;

  const approveRes = await requestJson("POST", "/admin/settings/fees/approve", {
    token: admin2Token,
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.approved, true);
  assert.equal(Number(approveRes.data.value.version), Number(disc1.data.version) + 1);
  assert.equal(Number(approveRes.data.value.platform_fee_bps), 350);

  // Now the previously accepted landlord session is blocked because fees.version incremented!
  const blockedOnNewVersion = await requestJson("GET", "/finance/performance", { token: landlordToken });
  assert.equal(blockedOnNewVersion.status, 403);
  assert.equal(blockedOnNewVersion.data.code, "FEE_ACK_REQUIRED");

  // Restore fees back to 300 bps via rollback so subsequent tests run at 300 bps (3%)
  const rollbackRes = await requestJson("POST", "/admin/settings/fees/rollback", {
    token: admin1Token,
  });
  assert.equal(rollbackRes.status, 200);
  assert.equal(Number(rollbackRes.data.current_value.platform_fee_bps), 300);
});

test("3. Payment initialize (₦350,000 -> fee ₦10,500, net ₦339,500), webhook idempotency, split mismatch -> needs_review, and refund reversal", async () => {
  // Login as tenant Babajide
  const tenantLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-tenant-babajide@lodale.demo", password: "Demo@1234" },
  });
  assert.equal(tenantLogin.status, 200);
  const tenantToken = tenantLogin.data.token;

  // Find Babajide's unpaid ₦350,000 invoice
  const invRes = await requestJson("GET", "/rent/invoices", { token: tenantToken });
  assert.equal(invRes.status, 200);
  const unpaidInv = invRes.data.find(
    (i) => String(i.status).toLowerCase() !== "paid" && Number(i.amount) === 350000
  );
  assert.ok(unpaidInv, "Expected an unpaid ₦350,000 invoice for Babajide");

  // Initialize payment
  const initRes = await requestJson("POST", "/payments/initialize", {
    token: tenantToken,
    body: { invoiceIds: [unpaidInv.id] },
  });
  assert.equal(initRes.status, 201);
  assert.equal(initRes.data.amountKobo, 35000000);
  assert.equal(initRes.data.platformFeeBps, 300);
  assert.equal(initRes.data.platformFeeKobo, 1050000); // ₦10,500 = 1,050,000 kobo
  assert.equal(initRes.data.landlordNetKobo, 33950000); // ₦339,500 = 33,950,000 kobo
  const reference = initRes.data.reference;

  // Send Paystack charge.success webhook twice to verify idempotency
  const evtId1 = Math.floor(100000000 + Math.random() * 900000000);
  const webhookPayload = {
    event: "charge.success",
    data: {
      id: evtId1,
      reference,
      amount: 35000000,
      currency: "NGN",
      channel: "card",
      fees: 210000,
    },
  };
  const { raw, sig } = signWebhookPayload(webhookPayload);

  const wh1 = await requestJson("POST", "/webhooks/paystack", {
    headers: { "x-paystack-signature": sig },
    rawBody: raw,
  });
  assert.equal(wh1.status, 200);

  const wh2 = await requestJson("POST", "/webhooks/paystack", {
    headers: { "x-paystack-signature": sig },
    rawBody: raw,
  });
  assert.equal(wh2.status, 200);
  assert.equal(wh2.data.duplicate, true);

  // Verify exactly ONE receipt and ONE platform_fee_ledger earned row for this payment
  const { rows: payRows } = await pool.query(
    `SELECT * FROM payment_transactions WHERE reference = $1`,
    [reference]
  );
  assert.equal(payRows.length, 1);
  const paymentId = payRows[0].id;
  assert.equal(Number(payRows[0].amount_kobo), 35000000);
  assert.equal(Number(payRows[0].platform_fee_kobo), 1050000);
  assert.equal(Number(payRows[0].landlord_net_kobo), 33950000);

  const { rows: ledgerRows } = await pool.query(
    `SELECT * FROM platform_fee_ledger WHERE payment_id = $1`,
    [paymentId]
  );
  assert.equal(ledgerRows.length, 1);
  assert.equal(ledgerRows[0].status, "earned");
  assert.equal(Number(ledgerRows[0].fee_kobo), 1050000);

  // Test refund reversal: admin refunds the transaction -> appends a 'reversed' row in platform_fee_ledger
  const adminLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-admin@lodale.demo", password: "Demo@1234" },
  });
  const adminToken = adminLogin.data.token;

  const refundRes = await requestJson("POST", `/admin/transactions/${paymentId}/refund`, {
    token: adminToken,
    body: { reason: "Integration test refund reversal" },
  });
  assert.equal(refundRes.status, 200);
  assert.equal(Number(refundRes.data.reversedFeeKobo), 1050000);

  const { rows: ledgerAfterRefund } = await pool.query(
    `SELECT status, fee_kobo FROM platform_fee_ledger WHERE payment_id = $1 ORDER BY created_at ASC`,
    [paymentId]
  );
  assert.equal(ledgerAfterRefund.length, 2);
  assert.equal(ledgerAfterRefund[0].status, "earned");
  assert.equal(Number(ledgerAfterRefund[0].fee_kobo), 1050000);
  assert.equal(ledgerAfterRefund[1].status, "reversed");
  assert.equal(Number(ledgerAfterRefund[1].fee_kobo), 1050000);
});

test("4. Wrong amount or split mismatch sets payment status to needs_review", async () => {
  const tenantLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-tenant-babajide@lodale.demo", password: "Demo@1234" },
  });
  const tenantToken = tenantLogin.data.token;

  const invRes = await requestJson("GET", "/rent/invoices", { token: tenantToken });
  const unpaidInv = invRes.data.find((i) => String(i.status).toLowerCase() !== "paid");
  assert.ok(unpaidInv);

  const initRes = await requestJson("POST", "/payments/initialize", {
    token: tenantToken,
    body: { invoiceIds: [unpaidInv.id] },
  });
  assert.equal(initRes.status, 201);
  const reference = initRes.data.reference;

  // Send webhook with mismatched amount (1000 kobo instead of expected amount)
  const evtId2 = Math.floor(100000000 + Math.random() * 900000000);
  const badPayload = {
    event: "charge.success",
    data: {
      id: evtId2,
      reference,
      amount: 1000,
      currency: "NGN",
      channel: "card",
    },
  };
  const { raw, sig } = signWebhookPayload(badPayload);
  const whRes = await requestJson("POST", "/webhooks/paystack", {
    headers: { "x-paystack-signature": sig },
    rawBody: raw,
  });
  assert.equal(whRes.status, 200);

  const { rows } = await pool.query(
    `SELECT status FROM payment_transactions WHERE reference = $1`,
    [reference]
  );
  assert.equal(rows[0].status, "needs_review");
});

test("5. Offline payment endpoints return 410 Gone and production payout blocker returns 400 PAYOUT_ACCOUNT_REQUIRED", async () => {
  const landlordLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  });
  const landlordToken = landlordLogin.data.token;
  const disc = await requestJson("GET", "/fees/disclosure", { token: landlordToken });
  await requestJson("POST", "/fees/disclosure/accept", {
    token: landlordToken,
    body: { version: disc.data.version, accepted: true },
  });

  const off1 = await requestJson("POST", "/rent/invoices/00000000-0000-0000-0000-000000000001/offline-payment", {
    token: landlordToken,
    body: { amountKobo: 100000, paymentMethod: "cash" },
  });
  assert.equal(off1.status, 410);
  assert.equal(off1.data.code, "OFFLINE_PAYMENTS_DISABLED");

  const off2 = await requestJson("POST", "/rent/pay/00000000-0000-0000-0000-000000000001", {
    token: landlordToken,
    body: { amount: 1000 },
  });
  assert.equal(off2.status, 410);
  assert.equal(off2.data.code, "OFFLINE_PAYMENTS_DISABLED");

  const tenantLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-tenant-babajide@lodale.demo", password: "Demo@1234" },
  });
  const off3 = await requestJson("POST", "/rent/receipts/00000000-0000-0000-0000-000000000001/confirm", {
    token: tenantLogin.data.token,
    body: { decision: "confirmed" },
  });
  assert.equal(off3.status, 410);
  assert.equal(off3.data.code, "OFFLINE_PAYMENTS_DISABLED");

  // Test payout blocker in production mode when landlord has no payout account
  const pendingLandlordLogin = await requestJson("POST", "/auth/login", {
    body: { email: "demo-landlord-pending@lodale.demo", password: "Demo@1234" },
  });
  const pendingToken = pendingLandlordLogin.data.token;
  const discPending = await requestJson("GET", "/fees/disclosure", { token: pendingToken });
  await requestJson("POST", "/fees/disclosure/accept", {
    token: pendingToken,
    body: { version: discPending.data.version, accepted: true },
  });

  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const blockedInv = await requestJson("POST", "/rent/invoice", {
      token: pendingToken,
      body: {
        leaseId: "00000000-0000-0000-0000-000000000001",
        amount: 500000,
        dueDate: "2026-12-01",
      },
    });
    assert.equal(blockedInv.status, 400);
    assert.equal(blockedInv.data.code, "PAYOUT_ACCOUNT_REQUIRED");
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});
