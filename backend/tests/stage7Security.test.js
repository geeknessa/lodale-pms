import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import dotenv from "dotenv";

import { TEST_PASSWORD, createTestUser, pointProcessToItDb, resetItTablesClean } from "./helpers/testFixtures.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");

let server;
let baseUrl;

const FORBIDDEN_RESPONSE_PATTERNS = [
  /password_hash/i,
  /nin_hash/i,
  /two_factor_secret_enc/i,
  /guarantor_token_hash/i,
  /token_hash/i,
  /sk_test_[a-zA-Z0-9]+/,
  /sk_live_[a-zA-Z0-9]+/,
  /postgres(ql)?:\/\//i,
];

function assertNoSecretsInBody(label, rawText) {
  for (const pat of FORBIDDEN_RESPONSE_PATTERNS) {
    assert.doesNotMatch(rawText, pat, `Secret/forbidden field leaked in ${label}: matched ${pat}`);
  }
}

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
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Stage 7 Security: Secret scan, security headers, login separation, upload EICAR/magic-byte guards, cross-role IDOR sweep", async () => {
  const llA = await createAndLogin({ email: "sec.lla@example.com", role: "landlord", firstName: "Landlord", lastName: "Alpha" });
  const llB = await createAndLogin({ email: "sec.llb@example.com", role: "landlord", firstName: "Landlord", lastName: "Beta" });
  const tnA = await createAndLogin({ email: "sec.tna@example.com", role: "tenant", firstName: "Tenant", lastName: "Alpha" });
  const tnB = await createAndLogin({ email: "sec.tnb@example.com", role: "tenant", firstName: "Tenant", lastName: "Beta" });
  const adm = await createAndLogin({ email: "sec.adm@example.com", role: "admin", firstName: "Sec", lastName: "Admin" });

  // 1. Security headers + zero x-powered-by
  const health = await api("GET", "/api/health");
  assert.equal(health.status, 200);
  assert.ok(health.headers.get("x-request-id"));
  assert.equal(health.headers.get("x-powered-by"), null);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assertNoSecretsInBody("GET /api/health", health.text);

  // 2. Response-body secret scan across user/profile/admin endpoints
  for (const [label, url, tok] of [
    ["GET /api/auth/me (llA)", "/api/auth/me", llA.token],
    ["GET /api/profile (tnA)", "/api/profile", tnA.token],
    ["GET /api/admin/users/:id", `/api/admin/users/${llA.user.id}`, adm.token],
    ["GET /api/admin/overview", "/api/admin/overview", adm.token],
    ["GET /api/admin/payments", "/api/admin/payments", adm.token],
  ]) {
    const r = await api("GET", url, null, tok);
    assert.equal(r.status, 200, `${label} returned ${r.status}`);
    assertNoSecretsInBody(label, r.text);
  }

  // 3. Login separation: non-admin cannot use /auth/admin/login; /auth/register cannot create admin
  const nonAdminLogin = await api("POST", "/api/auth/admin/login", { email: tnA.user.email, password: TEST_PASSWORD });
  assert.ok([401, 403].includes(nonAdminLogin.status));

  const regAdmin = await api("POST", "/api/auth/register", {
    email: "evil.admin@example.com",
    password: "Password123!",
    firstName: "Evil",
    lastName: "Admin",
    role: "admin",
  });
  assert.equal(regAdmin.status, 400);

  // 4. Upload security: EICAR virus signature & fake PNG magic bytes rejected
  const eicar = Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*").toString("base64");
  const eicarRes = await api("POST", "/api/files", { purpose: "documents", fileName: "eicar.pdf", fileBase64: eicar }, tnA.token);
  assert.ok([400, 415].includes(eicarRes.status));

  const fakePng = Buffer.from("not-really-a-png-file-at-all").toString("base64");
  const fakePngRes = await api("POST", "/api/files", { purpose: "property-images", fileName: "fake.png", fileBase64: fakePng }, llA.token);
  assert.equal(fakePngRes.status, 415);

  // 5. Cross-role IDOR sweep across core :id resources
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "IDOR Test House",
      description: "Test house",
      address_line1: "1 Sec Way",
      city: "Lagos",
      state: "Lagos",
      property_type: "apartment",
      rent_amount: 500000,
      units: [{ unit_name: "U1", bedrooms: 1, bathrooms: 1, rent_amount: 500000, payment_plan: "annual" }],
    },
    llA.token
  );
  const propId = propRes.data.property?.id || propRes.data.id;

  const appRes = await api("POST", "/api/applications", { listingId: propId, asDraft: true }, tnA.token);
  const appId = appRes.data.application.id;
  await api("POST", `/api/applications/${appId}/submit`, {}, tnA.token);

  const invRes = await api(
    "POST",
    "/api/invoices",
    {
      propertyId: propId,
      tenantId: tnA.user.id,
      dueDate: new Date().toISOString().slice(0, 10),
      lines: [{ lineType: "rent", description: "Rent", amountKobo: 50000000 }],
    },
    llA.token
  );
  const invId = invRes.data.invoice.id;

  const tktRes = await api("POST", "/api/support/tickets", { subject: "Private issue", message: "Help" }, tnA.token);
  const tktId = tktRes.data.ticket.id;

  const pngB64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const fileRes = await api("POST", "/api/files", { purpose: "tenant-documents", fileName: "priv.png", fileBase64: pngB64 }, tnA.token);
  assert.equal(fileRes.status, 201);
  const fileId = fileRes.data.file?.id || fileRes.data.id;
  assert.ok(fileId);

  // IDOR checks: User B / Landlord B MUST be denied (403 or 404)
  assert.ok([403, 404].includes((await api("PATCH", `/api/properties/${propId}`, { title: "Pwned" }, llB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/applications/${appId}`, null, tnB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/applications/${appId}`, null, llB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/invoices/${invId}`, null, tnB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/invoices/${invId}`, null, llB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/support/tickets/${tktId}`, null, tnB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/files/${fileId}/signed-url`, null, tnB.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/admin/overview`, null, llA.token)).status));
  assert.ok([403, 404].includes((await api("GET", `/api/admin/audit-log`, null, llA.token)).status));
});
