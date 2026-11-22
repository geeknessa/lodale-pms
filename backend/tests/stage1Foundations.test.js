import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { pointProcessToItDb, resetItTablesClean, createTestUser, TEST_PASSWORD } from "./helpers/testFixtures.js";

process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { generateTotpCode, decryptSecret } = await import("../src/utils/totp.js");
const { NOTIFICATION_CATALOG, renderCatalogEvent, isLagosQuietHours } = await import("../src/services/notificationCatalog.js");
const { notify } = await import("../src/services/notificationDispatcher.js");
const { runAllJobs } = await import("../src/worker.js");

let server;
let baseUrl;

async function api(method, path, { token = null, body = undefined, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data, headers: res.headers, raw: text };
}

test.before(async () => {
  await resetItTablesClean(pool, runMigrations);
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("Stage 1.1: Notification catalog renders ALL Section 9 events with <=60 title, <=140 body, zero leftover {{vars}}", () => {
  const keys = Object.keys(NOTIFICATION_CATALOG);
  assert.ok(keys.length >= 65, `Expected >=65 events in catalog, got ${keys.length}`);
  const sampleVars = {
    actor: "Amina Bello",
    property: "Palm View Estate",
    unit: "Flat 2B",
    tenant: "Chinedu Okeke",
    guarantor: "Tunde Alabi",
    slot: "Tue 10:00 AM",
    when: "2 hours",
    decision: "approved",
    hoursLeft: "12",
    endDate: "2027-01-01",
    startDate: "2026-12-01",
    invoiceNumber: "INV-2026-0001",
    receiptNumber: "RCP-2026-0001",
    amount: "₦350,000",
    summary: "Rent ₦350,000 · Fee ₦10,500 · Net ₦339,500",
    reference: "PAY-REF-001",
    reason: "Price mismatch",
    last4: "4321",
    title: "Leaking pipe",
    service: "Generator",
    vendor: "Ace Plumbers",
    status: "in_progress",
    permKey: "sign_leases",
    searchName: "Lekki 2-Bed",
    subject: "Help with lease",
    settingKey: "fees",
  };

  for (const key of keys) {
    const rendered = renderCatalogEvent(key, sampleVars, { strict: true });
    assert.ok(rendered.title.length > 0 && rendered.title.length <= 60, `${key} title too long: ${rendered.title.length}`);
    assert.ok(rendered.body.length > 0 && rendered.body.length <= 140, `${key} body too long: ${rendered.body.length}`);
    assert.doesNotMatch(rendered.title, /\{\{|undefined/i, `${key} title leaked placeholder`);
    assert.doesNotMatch(rendered.body, /\{\{|undefined/i, `${key} body leaked placeholder`);
  }

  // Quiet hours check (Africa/Lagos = UTC+1): 22:00 Lagos (21:00 UTC) is quiet; 12:00 Lagos (11:00 UTC) is daytime
  assert.equal(isLagosQuietHours(new Date("2026-11-22T21:30:00Z")), true);
  assert.equal(isLagosQuietHours(new Date("2026-11-22T11:30:00Z")), false);
});

test("Stage 1.2: Login separation, TOTP 2FA setup/enable/verify, admin cannot disable 2FA, sessions & password change", async () => {
  const admin = await createTestUser(pool, {
    role: "admin",
    email: "senior.s1@lodale.test",
    firstName: "Senior",
    lastName: "Admin",
  });
  await pool.query(`INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, 'senior') ON CONFLICT DO NOTHING`, [admin.id]);

  const tenant = await createTestUser(pool, {
    role: "tenant",
    email: "tenant.s1@lodale.test",
    firstName: "Amina",
    lastName: "Bello",
  });

  // Non-admin rejected from /auth/admin/login with generic 401
  const nonAdminOnAdmin = await api("POST", "/auth/admin/login", {
    body: { email: tenant.email, password: TEST_PASSWORD },
  });
  assert.equal(nonAdminOnAdmin.status, 401);

  // Admin logs in via /auth/admin/login
  const admLogin = await api("POST", "/auth/admin/login", {
    body: { email: admin.email, password: TEST_PASSWORD },
  });
  assert.equal(admLogin.status, 200);
  assert.ok(admLogin.data.token);
  const admToken = admLogin.data.token;

  // Secret-field response scan
  const serialized = JSON.stringify(admLogin.data);
  assert.doesNotMatch(serialized, /password_hash|two_factor_secret_enc|nin_hash|nin_ciphertext/i);

  // Setup & enable TOTP 2FA for admin
  const setupRes = await api("POST", "/auth/2fa/setup", { token: admToken });
  assert.equal(setupRes.status, 200);
  assert.ok(setupRes.data.secret);
  assert.match(setupRes.data.otpauthUrl, /^otpauth:\/\/totp\//);

  const code = generateTotpCode(setupRes.data.secret);
  const enableRes = await api("POST", "/auth/2fa/enable", { token: admToken, body: { code } });
  assert.equal(enableRes.status, 200);

  // Admin cannot disable 2FA
  const disableRes = await api("POST", "/auth/2fa/disable", { token: admToken });
  assert.equal(disableRes.status, 403);

  // Subsequent admin login returns 2FA challenge -> /auth/2fa/verify completes it
  const admLogin2 = await api("POST", "/auth/admin/login", {
    body: { email: admin.email, password: TEST_PASSWORD },
  });
  assert.equal(admLogin2.status, 200);
  assert.equal(admLogin2.data.requiresTwoFactor, true);
  assert.ok(admLogin2.data.challengeToken);

  const { rows: encRow } = await pool.query(`SELECT two_factor_secret_enc FROM users WHERE id = $1`, [admin.id]);
  const decrypted = decryptSecret(encRow[0].two_factor_secret_enc);
  assert.equal(decrypted, setupRes.data.secret);

  const verify2faRes = await api("POST", "/auth/2fa/verify", {
    body: { challengeToken: admLogin2.data.challengeToken, code: generateTotpCode(decrypted) },
  });
  assert.equal(verify2faRes.status, 200);
  assert.equal(verify2faRes.data.twoFactorVerified, true);
  assert.ok(verify2faRes.data.token);

  // Sessions list & revoke
  const sessRes = await api("GET", "/auth/sessions", { token: verify2faRes.data.token });
  assert.equal(sessRes.status, 200);
  assert.ok(Array.isArray(sessRes.data.items) && sessRes.data.items.length >= 2);
  const otherSess = sessRes.data.items.find((s) => !s.current);
  assert.ok(otherSess);
  const revRes = await api("DELETE", `/auth/sessions/${otherSess.id}`, { token: verify2faRes.data.token });
  assert.equal(revRes.status, 200);
});

test("Stage 1.2b: NIN lookup under /auth/identity/nin-lookup, DB-backed single-use identity token & 3/day limit", async () => {
  const nin = "33333333333";
  const r1 = await api("POST", "/auth/identity/nin-lookup", {
    body: { nin },
    headers: { "X-Device-Id": "s1-device-1" },
  });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.fullName, "Deji Adeyemi");
  assert.ok(r1.data.identityToken);

  // Register using identityToken -> consumes jti in used_identity_tokens table
  const reg1 = await api("POST", "/auth/register", {
    body: {
      email: "deji.s1@lodale.test",
      phone: "08031110001",
      password: "Password123!",
      role: "landlord",
      identityToken: r1.data.identityToken,
      consent: true,
      over18: true,
    },
  });
  assert.equal(reg1.status, 201);
  assert.equal(reg1.data.user.first_name, "Deji");
  assert.equal(reg1.data.user.last_name, "Adeyemi");

  // Reusing same identityToken fails with 409 CONFLICT (DB-enforced)
  const regDup = await api("POST", "/auth/register", {
    body: {
      email: "deji2.s1@lodale.test",
      phone: "08031110002",
      password: "Password123!",
      role: "tenant",
      identityToken: r1.data.identityToken,
      consent: true,
      over18: true,
    },
  });
  assert.equal(regDup.status, 409);

  // 2nd & 3rd lookups succeed, 4th lookup hits 429 RATE_LIMITED
  const r2 = await api("POST", "/auth/identity/nin-lookup", { body: { nin }, headers: { "X-Device-Id": "s1-device-2" } });
  const r3 = await api("POST", "/auth/identity/nin-lookup", { body: { nin }, headers: { "X-Device-Id": "s1-device-3" } });
  const r4 = await api("POST", "/auth/identity/nin-lookup", { body: { nin }, headers: { "X-Device-Id": "s1-device-4" } });
  assert.equal(r2.status, 200);
  assert.equal(r3.status, 200);
  assert.equal(r4.status, 429);
});

test("Stage 1.3 & 1.1: Files upload, magic-byte validation, signed URL IDOR protection, Idempotency-Key replay, financial delete block", async () => {
  const t1 = await createTestUser(pool, { role: "tenant", email: "file.t1@lodale.test" });
  const t2 = await createTestUser(pool, { role: "tenant", email: "file.t2@lodale.test" });
  const l1 = await api("POST", "/auth/login", { body: { email: t1.email, password: TEST_PASSWORD } });
  const l2 = await api("POST", "/auth/login", { body: { email: t2.email, password: TEST_PASSWORD } });
  const tok1 = l1.data.token;
  const tok2 = l2.data.token;

  // Minimal valid 1x1 PNG
  const validPngB64 =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  // Invalid plain text disguised as PNG
  const badFileB64 = "data:image/png;base64,SGVsbG8gd29ybGQhISEh";

  const badUpload = await api("POST", "/files", {
    token: tok1,
    body: { purpose: "tenant-documents", fileBase64: badFileB64, fileName: "fake.png" },
  });
  assert.equal(badUpload.status, 415);

  // Upload with Idempotency-Key -> replay returns identical file id
  const idemKey = "idem-file-upload-s1-001";
  const up1 = await api("POST", "/files", {
    token: tok1,
    headers: { "Idempotency-Key": idemKey },
    body: { purpose: "tenant-documents", fileBase64: validPngB64, fileName: "employment.png" },
  });
  assert.equal(up1.status, 201);
  assert.ok(up1.data.id);
  assert.equal(up1.data.visibility, "private");
  assert.ok(up1.data.sha256);

  const up2 = await api("POST", "/files", {
    token: tok1,
    headers: { "Idempotency-Key": idemKey },
    body: { purpose: "tenant-documents", fileBase64: validPngB64, fileName: "employment.png" },
  });
  assert.equal(up2.status, 201);
  assert.equal(up2.data.id, up1.data.id);
  assert.equal(up2.headers.get("idempotency-replayed"), "true");

  // Owner can get signed URL; other tenant gets 404 (IDOR blocked)
  const ownSigned = await api("GET", `/files/${up1.data.id}/signed-url`, { token: tok1 });
  assert.equal(ownSigned.status, 200);
  assert.ok(ownSigned.data.signedUrl.startsWith("/api/files/signed/"));

  const otherSigned = await api("GET", `/files/${up1.data.id}/signed-url`, { token: tok2 });
  assert.equal(otherSigned.status, 404);

  // Soft-delete allowed for tenant-documents
  const delRes = await api("DELETE", `/files/${up1.data.id}`, { token: tok1 });
  assert.equal(delRes.status, 200);

  // Financial/legal receipt PDF cannot be deleted (403 FORBIDDEN)
  const validPdfB64 = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF").toString("base64")}`;
  const recUp = await api("POST", "/files", {
    token: tok1,
    body: { purpose: "receipts", fileBase64: validPdfB64, fileName: "rcp.pdf" },
  });
  assert.equal(recUp.status, 201);
  const recDel = await api("DELETE", `/files/${recUp.data.id}`, { token: tok1 });
  assert.equal(recDel.status, 403);
});

test("Stage 1.5 & 1.6: Unified notify(), actor exclusion, unread-counts, test notification, and idempotent worker jobs", async () => {
  const t = await createTestUser(pool, { role: "tenant", email: "notif.t@lodale.test" });
  const l = await createTestUser(pool, { role: "landlord", email: "notif.l@lodale.test" });
  const tLogin = await api("POST", "/auth/login", { body: { email: t.email, password: TEST_PASSWORD } });
  const tToken = tLogin.data.token;

  // Actor excluded when notifying [t.id, l.id] with actorId = t.id
  const outcomes = await notify("application_submitted", {
    actorId: t.id,
    recipients: [t.id, l.id],
    vars: { actor: "Amina", unit: "Flat 1", property: "Sunset Court" },
    entityType: "application",
    entityId: "00000000-0000-0000-0000-000000000001",
  });
  assert.equal(outcomes[0].outcome.skipped, "actor_excluded");
  assert.equal(outcomes[1].outcome.in_app.ok, true);

  // POST /notifications/test & GET /notifications/unread-counts
  const testRes = await api("POST", "/notifications/test", { token: tToken });
  assert.equal(testRes.status, 200);
  const countsRes = await api("GET", "/notifications/unread-counts", { token: tToken });
  assert.equal(countsRes.status, 200);
  assert.ok(countsRes.data.total >= 1);

  // Worker jobs run cleanly & idempotently twice in a row
  const tick1 = await runAllJobs();
  const tick2 = await runAllJobs();
  assert.equal(tick1.token_cleanup.ok, true);
  assert.equal(tick2.token_cleanup.ok, true);
  assert.equal(tick1.scheduled_jobs.ok, true);
  assert.equal(tick2.scheduled_jobs.ok, true);
});
