import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import http from "node:http";
import dotenv from "dotenv";
import { createIsolatedTestFixtures, pointProcessToItDb, resetItTablesClean, TEST_PASSWORD } from "./helpers/testFixtures.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
process.env.PAYMENTS_PROVIDER = "fake";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool, withTransaction } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { applyPaymentSettlement } = await import("../src/services/paymentSettlementService.js");

let server;
let baseUrl;
let ids;

async function api(method, urlPath, body = null, token = null, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, headers: res.headers };
}

async function loginAndAcceptIfLandlord(email) {
  const res = await api("POST", "/api/auth/login", { email, password: TEST_PASSWORD });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  const token = res.data.token;
  if (res.data.feeAckRequired) {
    const disc = await api("GET", "/api/fees/disclosure", null, token);
    const ack = await api("POST", "/api/fees/disclosure/accept", { version: disc.data.version, accepted: true }, token);
    assert.equal(ack.status, 200);
  }
  return token;
}

// Valid 1x1 transparent PNG bytes
const VALID_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test.before(async () => {
  await resetItTablesClean(pool, runMigrations);
  ids = await createIsolatedTestFixtures(pool);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Stage 5.1: Chat attachments upload, validation, signed download, and message persistence", async () => {
  const llToken = await loginAndAcceptIfLandlord("ll1.it@example.com");
  const tnToken = await loginAndAcceptIfLandlord("tenant1.it@example.com");

  // Invalid magic bytes rejected
  const badUp = await api(
    "POST",
    "/api/chat/attachments",
    { fileBase64: "data:text/plain;base64,SGVsbG8gd29ybGQhISEh", fileName: "evil.txt" },
    tnToken
  );
  assert.equal(badUp.status, 400);

  // Valid PNG accepted
  const okUp = await api(
    "POST",
    "/api/chat/attachments",
    { fileBase64: VALID_PNG_BASE64, fileName: "leak-photo.png" },
    tnToken
  );
  assert.equal(okUp.status, 201);
  assert.equal(okUp.data.mimeType, "image/png");
  assert.ok(okUp.data.storageKey.startsWith("chat/"));
  assert.ok(okUp.data.signedUrl.startsWith("/api/files/signed/"));

  // Download signed file
  const dlRes = await fetch(`${baseUrl}${okUp.data.signedUrl}`);
  assert.equal(dlRes.status, 200);
  const buf = Buffer.from(await dlRes.arrayBuffer());
  assert.equal(buf[0], 0x89);
  assert.equal(buf[1], 0x50);

  // Send chat message referencing attachment
  const sendRes = await api(
    "POST",
    "/api/chat",
    {
      receiverId: ids.landlord1,
      message: "Photo attached",
      propertyId: ids.property1,
      attachmentStorageKey: okUp.data.storageKey,
      attachmentName: okUp.data.fileName,
      attachmentMime: okUp.data.mimeType,
      attachmentSizeBytes: okUp.data.sizeBytes,
    },
    tnToken
  );
  assert.equal(sendRes.status, 201);

  // Landlord reads thread and sees persisted attachment_name + signed attachment_url
  const thread = await api("GET", `/api/chat/${ids.tenant1}`, null, llToken);
  assert.equal(thread.status, 200);
  const msgs = thread.data.messages || [];
  const attMsg = msgs.find((m) => m.attachment_name === "leak-photo.png");
  assert.ok(attMsg, "Expected message with attachment_name");
  assert.ok(attMsg.attachment_url?.startsWith("/api/files/signed/"));
});

test("Stage 5.2: Persistent user settings (GET/PUT /api/profile/settings)", async () => {
  const llToken = await loginAndAcceptIfLandlord("ll1.it@example.com");
  const tnToken = await loginAndAcceptIfLandlord("tenant1.it@example.com");

  // Invalid section rejected
  const badSec = await api(
    "PUT",
    "/api/profile/settings",
    { section: "invalid_key", data: { foo: 1 } },
    llToken
  );
  assert.equal(badSec.status, 400);

  // Landlord persists rent_rules and invoice_branding
  const putRent = await api(
    "PUT",
    "/api/profile/settings",
    { section: "rent_rules", data: { dueDay: "5", graceDays: "7", lateFeeEnabled: true, lateFeeAmount: "15000" } },
    llToken
  );
  assert.equal(putRent.status, 200);
  assert.equal(putRent.data.settings.rent_rules.dueDay, "5");

  const putBrand = await api(
    "PUT",
    "/api/profile/settings",
    { section: "invoice_branding", data: { footerText: "Pay strictly through Lodale." } },
    llToken
  );
  assert.equal(putBrand.status, 200);

  const getLl = await api("GET", "/api/profile/settings", null, llToken);
  assert.equal(getLl.status, 200);
  assert.equal(getLl.data.settings.rent_rules.graceDays, "7");
  assert.equal(getLl.data.settings.invoice_branding.footerText, "Pay strictly through Lodale.");

  // Tenant persists passport_extras independently
  const putPass = await api(
    "PUT",
    "/api/profile/settings",
    { section: "passport_extras", data: { occupation: "Architect", employer: "Studio Lagos" } },
    tnToken
  );
  assert.equal(putPass.status, 200);
  const getTn = await api("GET", "/api/profile/settings", null, tnToken);
  assert.equal(getTn.data.settings.passport_extras.occupation, "Architect");
  assert.equal(getTn.data.settings.rent_rules, undefined);
});

test("Stage 5.3: Scoped invoice reminders (POST /api/rent/invoices/:id/remind)", async () => {
  const ll1Token = await loginAndAcceptIfLandlord("ll1.it@example.com");
  const ll2Token = await loginAndAcceptIfLandlord("ll2.it@example.com");
  const tnToken = await loginAndAcceptIfLandlord("tenant1.it@example.com");

  // Tenant forbidden
  const tnRemind = await api("POST", `/api/rent/invoices/${ids.invoice1}/remind`, { channel: "in_app" }, tnToken);
  assert.equal(tnRemind.status, 403);

  // Other landlord gets 404
  const otherLlRemind = await api("POST", `/api/rent/invoices/${ids.invoice1}/remind`, { channel: "in_app" }, ll2Token);
  assert.equal(otherLlRemind.status, 404);

  // Owning landlord succeeds and writes reminder_logs + notification
  const okRemind = await api("POST", `/api/rent/invoices/${ids.invoice1}/remind`, { channel: "in_app" }, ll1Token);
  assert.equal(okRemind.status, 200);
  assert.equal(okRemind.data.ok, true);

  const { rows: logRows } = await pool.query(`SELECT * FROM reminder_logs WHERE invoice_id = $1`, [ids.invoice1]);
  assert.equal(logRows.length, 1);

  const { rows: notifRows } = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND type = 'rent_reminder'`,
    [ids.tenant1]
  );
  assert.ok(notifRows.length >= 1);
});

test("Stage 5.4: Ownership-protected single receipt retrieval (GET /api/receipts/:id) & paid reminder guard", async () => {
  const ll1Token = await loginAndAcceptIfLandlord("ll1.it@example.com");
  const ll2Token = await loginAndAcceptIfLandlord("ll2.it@example.com");
  const tn1Token = await loginAndAcceptIfLandlord("tenant1.it@example.com");
  const tn2Token = await loginAndAcceptIfLandlord("tenant2.it@example.com");
  const adminToken = await loginAndAcceptIfLandlord("admin1.it@example.com");

  // Initialize and settle invoice1 so a genuine receipt exists
  const initRes = await api("POST", "/api/payments/initialize", { invoiceIds: [ids.invoice1] }, tn1Token);
  assert.equal(initRes.status, 201);
  await withTransaction((tx) =>
    applyPaymentSettlement(tx, {
      reference: initRes.data.reference,
      amountKobo: 35000000,
      currency: "NGN",
      channel: "card",
    })
  );

  const { rows: rcps } = await pool.query(`SELECT id FROM receipts WHERE invoice_id = $1`, [ids.invoice1]);
  assert.equal(rcps.length, 1);
  const receiptId = rcps[0].id;

  // Reminding an already-paid invoice must fail with 400
  const paidRemind = await api("POST", `/api/rent/invoices/${ids.invoice1}/remind`, { channel: "in_app" }, ll1Token);
  assert.equal(paidRemind.status, 400);

  // Tenant 1 gets own receipt WITH NO FEE FIELDS
  const tn1Rec = await api("GET", `/api/receipts/${receiptId}`, null, tn1Token);
  assert.equal(tn1Rec.status, 200);
  assert.equal(Number(tn1Rec.data.amount_kobo), 35000000);
  assert.equal(tn1Rec.data.platform_fee_kobo, undefined);
  assert.equal(tn1Rec.data.landlord_net_kobo, undefined);
  assert.equal(tn1Rec.data.platform_fee_bps, undefined);

  // Tenant 2 gets 404 (IDOR protection)
  const tn2Rec = await api("GET", `/api/receipts/${receiptId}`, null, tn2Token);
  assert.equal(tn2Rec.status, 404);

  // Landlord 2 gets 404 (IDOR protection)
  const ll2Rec = await api("GET", `/api/receipts/${receiptId}`, null, ll2Token);
  assert.equal(ll2Rec.status, 404);

  // Owning landlord 1 gets receipt WITH fee breakdown
  const ll1Rec = await api("GET", `/api/receipts/${receiptId}`, null, ll1Token);
  assert.equal(ll1Rec.status, 200);
  assert.equal(Number(ll1Rec.data.platform_fee_kobo), 1050000);
  assert.equal(Number(ll1Rec.data.landlord_net_kobo), 33950000);

  // Admin gets 200
  const admRec = await api("GET", `/api/receipts/${receiptId}`, null, adminToken);
  assert.equal(admRec.status, 200);
});
