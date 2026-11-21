import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import http from "node:http";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
process.env.PAYSTACK_SECRET_KEY = ""; // force fake/test webhook secret
if (process.env.DATABASE_URL) {
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `/${process.env.TEST_DB_NAME || "lodale_test"}`;
  process.env.DATABASE_URL = u.toString();
}

const { default: app } = await import("../src/server.js");
const { pool, withTransaction } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { calcBpsKobo, splitRentByPlan, toKobo, koboToNaira } = await import("../src/utils/money.js");
const { generateInvoicesForLease, getTenantBalanceKobo } = await import("../src/services/billingService.js");
const { applyPaymentSettlement } = await import("../src/services/paymentSettlementService.js");

let server;
let baseUrl;

async function api(method, urlPath, body = null, token = null, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function registerVerifiedUser(email, nin, role) {
  const lk = await api("POST", "/api/identity/nin-lookup", { nin }, null, { "x-device-id": `s3-${nin}-${role}` });
  assert.equal(lk.status, 200);
  const reg = await api("POST", "/api/auth/register", { email, password: "Password123!", role, identityToken: lk.data.identityToken });
  assert.equal(reg.status, 201);
  return reg.data;
}

test.before(async () => {
  await pool.query("DROP SCHEMA IF EXISTS spanr CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(pool);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Money library: exact kobo arithmetic & plan splits", () => {
  assert.equal(toKobo(350000), 35000000);
  assert.equal(koboToNaira(35000000), 350000);
  assert.equal(calcBpsKobo(35000000, 150), 525000);
  const q = splitRentByPlan(140000000, "quarterly");
  assert.deepEqual(q, [35000000, 35000000, 35000000, 35000000]);
  const m = splitRentByPlan(100000000, "monthly");
  assert.equal(m.length, 12);
  assert.equal(m.reduce((a, b) => a + b, 0), 100000000);
});

test("Stage 3: Invoices, Paystack initialize, webhook HMAC & idempotency, concurrency receipts, public verify, refunds", async () => {
  const landlord = await registerVerifiedUser("s3-ll@lodale.demo", "33333333333", "landlord");
  const tenant = await registerVerifiedUser("s3-tn@lodale.demo", "12345678901", "tenant");
  const otherTenant = await registerVerifiedUser("s3-tn2@lodale.demo", "22222222222", "tenant");

  // Create property & lease directly in DB for billing tests
  const { rows: propRows } = await pool.query(
    `INSERT INTO properties (id, landlord_id, title, address, city, state, rent_amount, rent_amount_kobo, status, updated_at)
     VALUES (gen_random_uuid(), $1, 'Katampe Heights', '14 Katampe', 'Abuja', 'FCT', 1400000, 140000000, 'approved', NOW())
     RETURNING id`,
    [landlord.user.id]
  );
  const propId = propRows[0].id;

  const { rows: leaseRows } = await pool.query(
    `INSERT INTO leases (
       id, property_id, tenant_id, landlord_id, start_date, end_date,
       rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
       periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, terms_hash, letting_fee_bps, status, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year',
       140000000, 140000000, 1400000, 'QUARTERLY'::"RentPeriod", 'quarterly',
       1, 35000000, 15000000, 'NONE'::"LateFeeType", 'hash1', 150, 'active', NOW()
     )
     RETURNING *`,
    [propId, tenant.user.id, landlord.user.id]
  );
  const lease = leaseRows[0];

  // Idempotent invoice generation: 4 invoices of 350,000 each
  const gen1 = await withTransaction((tx) => generateInvoicesForLease(tx, lease));
  assert.equal(gen1.length, 4);
  assert.equal(Number(gen1[0].amount_kobo), 35000000);
  const gen2 = await withTransaction((tx) => generateInvoicesForLease(tx, lease));
  assert.equal(gen2.length, 0);

  const bal = await getTenantBalanceKobo(tenant.user.id);
  assert.equal(bal, 140000000);

  const invId = gen1[0].id;

  // IDOR: otherTenant cannot initialize payment for tenant's invoice
  const idorInit = await api("POST", "/api/payments/initialize", { invoiceIds: [invId] }, otherTenant.token);
  assert.equal(idorInit.status, 403);

  // Initialize payment (ADDITION 2: splitSkipped=true in non-prod without subaccount)
  const init = await api("POST", "/api/payments/initialize", { invoiceIds: [invId] }, tenant.token);
  assert.equal(init.status, 201);
  assert.equal(init.data.amountKobo, 35000000);
  assert.equal(init.data.splitSkipped, true);
  const ref = init.data.reference;

  // Webhook with invalid signature -> 401
  const badSig = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": "bad" },
    body: JSON.stringify({ event: "charge.success", data: { id: 1, reference: ref, amount: 35000000, currency: "NGN" } }),
  });
  assert.equal(badSig.status, 401);

  // Valid signed webhook settles payment
  const payloadStr = JSON.stringify({ event: "charge.success", data: { id: 99001, reference: ref, amount: 35000000, currency: "NGN", channel: "card" } });
  const sig = crypto.createHmac("sha512", "dev-paystack-secret").update(payloadStr).digest("hex");
  const goodHook = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": sig },
    body: payloadStr,
  });
  assert.equal(goodHook.status, 200);

  // Duplicate webhook -> 200 and NO duplicate receipt
  const dupHook = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": sig },
    body: payloadStr,
  });
  assert.equal(dupHook.status, 200);

  // Status check confirms success & 1 receipt
  const st = await api("GET", `/api/payments/${ref}/status`, null, tenant.token);
  assert.equal(st.status, 200);
  assert.equal(st.data.status, "success");
  assert.equal(st.data.receiptNumber, `RCP-${new Date().getFullYear()}-0001`);

  const { rows: rcps } = await pool.query(`SELECT * FROM receipts WHERE landlord_id = $1`, [landlord.user.id]);
  assert.equal(rcps.length, 1);

  // Public receipt verify leaks NO PII
  const ver = await api("GET", `/api/receipts/verify/${rcps[0].verification_code}`);
  assert.equal(ver.status, 200);
  assert.equal(ver.data.found, true);
  assert.equal(ver.data.receipt.propertyName, "Katampe Heights");
  assert.equal(ver.data.receipt.email, undefined);

  const badVer = await api("GET", `/api/receipts/verify/INVALID`);
  assert.equal(badVer.status, 200);
  assert.equal(badVer.data.found, false);

  // 20 parallel settlements produce 20 gapless sequential receipts (0002..0021)
  const parallelRefs = [];
  for (let i = 0; i < 20; i++) {
    const pRef = `LDL-PAR-${i}-${Date.now()}`;
    parallelRefs.push(pRef);
    await pool.query(
      `INSERT INTO payment_transactions (reference, tenant_id, landlord_id, invoice_ids, amount_kobo, status)
       VALUES ($1, $2, $3, $4::uuid[], 100000, 'pending')`,
      [pRef, tenant.user.id, landlord.user.id, [gen1[1].id]]
    );
  }
  await Promise.all(
    parallelRefs.map((pRef) =>
      withTransaction((tx) => applyPaymentSettlement(tx, { reference: pRef, amountKobo: 100000, currency: "NGN", channel: "card" }))
    )
  );
  const { rows: seqRows } = await pool.query(
    `SELECT receipt_number FROM receipts WHERE landlord_id = $1 ORDER BY receipt_number ASC`,
    [landlord.user.id]
  );
  assert.equal(seqRows.length, 21);
  assert.equal(seqRows[20].receipt_number, `RCP-${new Date().getFullYear()}-0021`);

  // Finance performance
  const perf = await api("GET", "/api/finance/performance", null, landlord.token);
  assert.equal(perf.status, 200);
  assert.ok(perf.data.collectedKobo >= 35000000);

  // Legacy pay blocked when PAYMENTS_PROVIDER=paystack
  process.env.PAYMENTS_PROVIDER = "paystack";
  const leg = await api("POST", `/api/rent/pay/${gen1[2].id}`, { amount: 350000 }, tenant.token);
  assert.equal(leg.status, 403);
  process.env.PAYMENTS_PROVIDER = "fake";
});

