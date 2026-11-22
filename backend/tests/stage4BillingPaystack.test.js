import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import dotenv from "dotenv";

import { TEST_PASSWORD, createTestUser, pointProcessToItDb, resetItTablesClean } from "./helpers/testFixtures.js";
import { calculateFee } from "../src/utils/fees.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
process.env.PAYSTACK_SECRET_KEY = "";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool, withTransaction } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { applyPaymentSettlement } = await import("../src/services/paymentSettlementService.js");
const { setDevClock } = await import("../src/utils/clock.js");
const { runPaymentExpiry, runReceiptPdfRendering, runReconciliation } = await import("../src/worker.js");

let server;
let baseUrl;

async function api(method, urlPath, body = null, token = null, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, text, headers: res.headers };
}

async function createAndLogin(opts) {
  const user = await createTestUser(pool, opts);
  const login = await api("POST", "/api/auth/login", { email: user.email, password: TEST_PASSWORD });
  assert.equal(login.status, 200);
  if (login.data.feeAckRequired) {
    const disc = await api("GET", "/api/fees/disclosure", null, login.data.token);
    await api("POST", "/api/fees/disclosure/accept", { version: disc.data.version, accepted: true }, login.data.token);
  }
  return { user, token: login.data.token };
}

test.before(async () => {
  await resetItTablesClean(pool, runMigrations);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  setDevClock(null);
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Stage 4 Unit: Exact 3% fee calculation on rent lines only (350,000 -> 10,500 / 339,500)", () => {
  const r1 = calculateFee({
    lines: [
      { lineType: "rent", amountKobo: 35000000 },
      { lineType: "service_charge", amountKobo: 5000000 },
      { lineType: "deposit", amountKobo: 10000000 },
    ],
    bps: 300,
    lineTypes: ["rent"],
  });
  assert.equal(r1.totalKobo, 50000000);
  assert.equal(r1.basisKobo, 35000000);
  assert.equal(r1.feeKobo, 1050000);
  assert.equal(r1.netKobo, 48950000);

  const r2 = calculateFee({
    lines: [{ lineType: "rent", amountKobo: 100000000 }],
    bps: 300,
    lineTypes: ["rent"],
  });
  assert.equal(r2.feeKobo, 3000000);
  assert.equal(r2.netKobo, 97000000);
});

test("Stage 4 API: Canonical invoices, 410 offline block, Paystack webhook/idempotency/needs_review, 20 parallel receipts, tenant vs landlord PDFs, verify, export CSV, maker-checker refund, jobs", async () => {
  const landlord = await createAndLogin({ email: "s4.ll@example.com", role: "landlord", firstName: "Tunde", lastName: "Fashola" });
  const otherLandlord = await createAndLogin({ email: "s4.ll2@example.com", role: "landlord", firstName: "Sola", lastName: "Ade" });
  const tenant = await createAndLogin({ email: "s4.tn@example.com", role: "tenant", firstName: "Ngozi", lastName: "Okonkwo" });
  const otherTenant = await createAndLogin({ email: "s4.tn2@example.com", role: "tenant", firstName: "Musa", lastName: "Ibrahim" });
  const admin1 = await createAndLogin({ email: "s4.a1@example.com", role: "admin", firstName: "Admin", lastName: "One" });
  const admin2 = await createAndLogin({ email: "s4.a2@example.com", role: "admin", firstName: "Admin", lastName: "Two" });

  // Create property
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Ikoyi Towers",
      description: "Luxury apartment in Ikoyi",
      address_line1: "5 Bourdillon Rd",
      city: "Lagos",
      state: "Lagos",
      lga: "Eti-Osa",
      area: "Ikoyi",
      property_type: "apartment",
      rent_amount: 350000,
      units: [{ unit_name: "Unit 1A", bedrooms: 2, bathrooms: 2, rent_amount: 350000, payment_plan: "quarterly" }],
    },
    landlord.token
  );
  assert.equal(propRes.status, 201);
  const propId = propRes.data.property?.id || propRes.data.id;

  // 1. Offline payment recording returns 410 OFFLINE_PAYMENTS_DISABLED
  const off1 = await api("POST", "/api/rent/record-payment", { amount: 350000 }, landlord.token);
  assert.equal(off1.status, 410);
  assert.equal(off1.data.code, "OFFLINE_PAYMENTS_DISABLED");

  // 2. Canonical manual invoice with rent (350,000 NGN) + service_charge (50,000 NGN)
  const invRes = await api(
    "POST",
    "/api/invoices",
    {
      propertyId: propId,
      tenantId: tenant.user.id,
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      lines: [
        { lineType: "rent", description: "Q1 Rent", amountKobo: 35000000 },
        { lineType: "service_charge", description: "Q1 Service Charge", amountKobo: 5000000 },
      ],
    },
    landlord.token
  );
  assert.equal(invRes.status, 201);
  const invId = invRes.data.invoice.id;
  assert.equal(Number(invRes.data.invoice.amount_kobo), 40000000);
  assert.equal(Number(invRes.data.invoice.lodale_fee_kobo), 1050000); // 3% of 350k rent only!

  // Tenant view of invoice hides lodale_fee_kobo; IDOR blocks otherTenant
  const tInv = await api("GET", `/api/invoices/${invId}`, null, tenant.token);
  assert.equal(tInv.status, 200);
  assert.equal(tInv.data.invoice.lodale_fee_kobo, undefined);
  const idorInv = await api("GET", `/api/invoices/${invId}`, null, otherTenant.token);
  assert.equal(idorInv.status, 404);

  // Invoice remind & dispute
  const remRes = await api("POST", `/api/invoices/${invId}/remind`, {}, landlord.token);
  assert.equal(remRes.status, 200);
  const dispRes = await api("POST", `/api/invoices/${invId}/dispute`, { reason: "Confirming service charge" }, tenant.token);
  assert.equal(dispRes.status, 201);
  assert.equal(dispRes.data.dispute.status, "open");

  // Voidable manual invoice (2nd invoice)
  const invVoid = await api(
    "POST",
    "/api/invoices",
    {
      propertyId: propId,
      tenantId: tenant.user.id,
      dueDate: new Date().toISOString().slice(0, 10),
      lines: [{ lineType: "other", description: "Duplicate charge", amountKobo: 500000 }],
    },
    landlord.token
  );
  const voidRes = await api("POST", `/api/invoices/${invVoid.data.invoice.id}/void`, { reason: "Issued in error" }, landlord.token);
  assert.equal(voidRes.status, 200);
  assert.equal(voidRes.data.invoice.status, "void");

  // 3. Initialize payment -> webhook wrong sig 401 -> wrong amount needs_review -> valid webhook -> duplicate idempotent
  const initBad = await api("POST", "/api/payments/initialize", { invoiceIds: [invId] }, tenant.token);
  assert.equal(initBad.status, 201);
  const badRef = initBad.data.reference;

  // Wrong HMAC -> 401
  const badSig = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": "invalid-sig" },
    body: JSON.stringify({ event: "charge.success", data: { id: 101, reference: badRef, amount: 40000000, currency: "NGN" } }),
  });
  assert.equal(badSig.status, 401);

  // Wrong amount -> needs_review (invoice stays unpaid!)
  const mismatchBody = JSON.stringify({
    event: "charge.success",
    data: { id: 102, reference: badRef, amount: 39999900, currency: "NGN", channel: "card" },
  });
  const mismatchSig = crypto.createHmac("sha512", "dev-paystack-secret").update(mismatchBody).digest("hex");
  const mmHook = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": mismatchSig },
    body: mismatchBody,
  });
  assert.equal(mmHook.status, 200);
  const { rows: mmTxn } = await pool.query(`SELECT status, needs_review_reason FROM payment_transactions WHERE reference = $1`, [badRef]);
  assert.equal(mmTxn[0].status, "needs_review");
  assert.ok(mmTxn[0].needs_review_reason);

  // Valid payment initialize & webhook settlement
  const initOk = await api("POST", "/api/payments/initialize", { invoiceIds: [invId] }, tenant.token);
  assert.equal(initOk.status, 201);
  const ref = initOk.data.reference;

  const okBody = JSON.stringify({
    event: "charge.success",
    data: { id: 103, reference: ref, amount: 40000000, currency: "NGN", channel: "bank_transfer" },
  });
  const okSig = crypto.createHmac("sha512", "dev-paystack-secret").update(okBody).digest("hex");
  const hook1 = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": okSig },
    body: okBody,
  });
  assert.equal(hook1.status, 200);
  // Duplicate webhook -> 200 & duplicate: true (1 receipt, 1 ledger row)
  const hook2 = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": okSig },
    body: okBody,
  });
  assert.equal(hook2.status, 200);
  const hook2Json = await hook2.json();
  assert.equal(hook2Json.duplicate, true);

  // Check payment_invoices populated & GET /api/payments strips fee for tenant
  const tPays = await api("GET", "/api/payments", null, tenant.token);
  assert.equal(tPays.status, 200);
  assert.equal(tPays.data.payments[0].platform_fee_kobo, undefined);

  // Paid invoice cannot be voided (409)
  const voidPaid = await api("POST", `/api/invoices/${invId}/void`, { reason: "Try void paid" }, landlord.token);
  assert.equal(voidPaid.status, 409);

  // 4. Receipt PDF: tenant copy hides fee; landlord copy shows Gross, Lodale Fee & Net!
  const { rows: rcps } = await pool.query(`SELECT * FROM receipts WHERE landlord_id = $1`, [landlord.user.id]);
  assert.equal(rcps.length, 1);
  const receiptId = rcps[0].id;

  const tPdfMeta = await api("GET", `/api/receipts/${receiptId}/pdf`, null, tenant.token);
  assert.equal(tPdfMeta.status, 200);
  assert.equal(tPdfMeta.data.viewRole, "tenant");
  const tPdfBuf = Buffer.from(await (await fetch(`${baseUrl}${tPdfMeta.data.signedUrl}`)).arrayBuffer());
  assert.equal(tPdfBuf.subarray(0, 4).toString("ascii"), "%PDF");
  assert.equal(tPdfBuf.toString("latin1").includes("Lodale Platform Fee"), false);

  const lPdfMeta = await api("GET", `/api/receipts/${receiptId}/pdf`, null, landlord.token);
  assert.equal(lPdfMeta.status, 200);
  assert.equal(lPdfMeta.data.viewRole, "landlord");
  const lPdfBuf = Buffer.from(await (await fetch(`${baseUrl}${lPdfMeta.data.signedUrl}`)).arrayBuffer());
  assert.equal(lPdfBuf.subarray(0, 4).toString("ascii"), "%PDF");
  assert.equal(lPdfBuf.toString("latin1").includes("Lodale Platform Fee"), true);

  // IDOR on receipt PDF
  const idorPdf = await api("GET", `/api/receipts/${receiptId}/pdf`, null, otherLandlord.token);
  assert.equal(idorPdf.status, 404);

  // Public receipt verify (/api/verify/receipt/:code) — ZERO PII!
  const pubVerify = await api("GET", `/api/verify/receipt/${rcps[0].verification_code}`);
  assert.equal(pubVerify.status, 200);
  assert.equal(pubVerify.data.valid, true);
  assert.equal(pubVerify.data.amountKobo, 40000000);
  assert.equal(pubVerify.data.tenantName, undefined);
  assert.equal(pubVerify.data.email, undefined);

  // Finance CSV export (audited!)
  const csvRes = await api("GET", "/api/finance/export", null, landlord.token);
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes("reference,receipt_number"));
  assert.ok(csvRes.text.includes(ref));

  // 5. 20 parallel settlements -> 20 gapless sequential receipts (0002..0021)
  const parRefs = [];
  for (let i = 0; i < 20; i++) {
    const pRef = `LDL-S4-PAR-${i}-${Date.now()}`;
    parRefs.push(pRef);
    await pool.query(
      `INSERT INTO payment_transactions (reference, tenant_id, landlord_id, invoice_ids, amount_kobo, platform_fee_kobo, landlord_net_kobo, status)
       VALUES ($1, $2, $3, $4::uuid[], 1000000, 30000, 970000, 'pending')`,
      [pRef, tenant.user.id, landlord.user.id, [invId]]
    );
  }
  await Promise.all(
    parRefs.map((pRef) =>
      withTransaction((tx) => applyPaymentSettlement(tx, { reference: pRef, amountKobo: 1000000, currency: "NGN", channel: "card" }))
    )
  );
  const { rows: allRcps } = await pool.query(
    `SELECT receipt_number FROM receipts WHERE landlord_id = $1 ORDER BY receipt_number ASC`,
    [landlord.user.id]
  );
  assert.equal(allRcps.length, 21);
  assert.equal(allRcps[20].receipt_number, `RCP-${new Date().getFullYear()}-0021`);

  // 6. Maker-checker refund + proportional fee reversal + immutable reversal receipt
  const { rows: txRows } = await pool.query(`SELECT id FROM payment_transactions WHERE reference = $1`, [ref]);
  const rfCreate = await api("POST", "/api/refunds", { transactionId: txRows[0].id, amountKobo: 20000000, reason: "Half refund" }, admin1.token);
  assert.equal(rfCreate.status, 201);
  const rfSelf = await api("POST", `/api/refunds/${rfCreate.data.id}/approve`, {}, admin1.token);
  assert.equal(rfSelf.status, 403);
  const rfOk = await api("POST", `/api/refunds/${rfCreate.data.id}/approve`, {}, admin2.token);
  assert.equal(rfOk.status, 200);
  assert.equal(rfOk.data.reversedFeeKobo, 525000); // Half of 1,050,000 kobo fee!

  const { rows: revRcps } = await pool.query(`SELECT id, reversal_of FROM receipts WHERE reversal_of = $1`, [receiptId]);
  assert.equal(revRcps.length, 1);

  // 7. Stage 4 worker jobs: receipt PDF rendering, reconciliation, payment expiry (24h+)
  const pdfJob = await runReceiptPdfRendering();
  assert.equal(pdfJob.ok, true);
  assert.ok(pdfJob.processed >= 20);

  const recJob = await runReconciliation();
  assert.equal(recJob.ok, true);
  const { rows: recRuns } = await pool.query(`SELECT * FROM reconciliation_runs ORDER BY started_at DESC LIMIT 1`);
  assert.equal(recRuns.length, 1);
  assert.equal(recRuns[0].mismatch_count, 0);

  // Create a stale pending payment & advance clock +25h -> expires
  await pool.query(
    `INSERT INTO payment_transactions (reference, tenant_id, landlord_id, invoice_ids, amount_kobo, platform_fee_kobo, landlord_net_kobo, status, initiated_at)
     VALUES ('LDL-STALE-1', $1, $2, $3::uuid[], 100000, 3000, 97000, 'initiated', NOW())`,
    [tenant.user.id, landlord.user.id, [invId]]
  );
  setDevClock(new Date(Date.now() + 25 * 3600000).toISOString());
  const expJob = await runPaymentExpiry();
  assert.equal(expJob.ok, true);
  assert.equal(expJob.processed, 1);
  const { rows: staleAfter } = await pool.query(`SELECT status FROM payment_transactions WHERE reference = 'LDL-STALE-1'`);
  assert.equal(staleAfter[0].status, "expired");
});
