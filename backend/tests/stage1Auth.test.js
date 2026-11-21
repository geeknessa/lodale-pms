import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
if (process.env.DATABASE_URL) {
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `/${process.env.TEST_DB_NAME || "lodale_test"}`;
  process.env.DATABASE_URL = u.toString();
}

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { OUTBOX_DIR } = await import("../src/services/notificationDispatcher.js");

let server;
let baseUrl;

const FORBIDDEN_KEYS = ["password_hash", "nin_ciphertext", "nin_hash", "token_hash", "democode", "defaultpassword"];

function assertNoSecrets(obj, label) {
  const txt = JSON.stringify(obj || {}).toLowerCase();
  for (const key of FORBIDDEN_KEYS) {
    assert.equal(txt.includes(`"${key}"`), false, `Response ${label} leaked forbidden key "${key}"`);
  }
}

async function api(method, urlPath, body = null, headers = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  assertNoSecrets(data, `${method} ${urlPath}`);
  return { status: res.status, data };
}

test.before(async () => {
  await pool.query("DROP SCHEMA IF EXISTS spanr CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(pool);
  fs.rmSync(OUTBOX_DIR, { recursive: true, force: true });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("GET /api/health returns online and connected database", async () => {
  const { status, data } = await api("GET", "/api/health");
  assert.equal(status, 200);
  assert.equal(data.status, "online");
  assert.equal(data.database, "connected");
});

test("NIN lookup: validates, blocks underage/not-found, enforces 3/day limit, and locks name on register", async () => {
  // 1. Not found
  const nf = await api("POST", "/api/identity/nin-lookup", { nin: "00000000000" }, { "x-device-id": "dev-1" });
  assert.equal(nf.status, 404);

  // 2. Underage
  const ua = await api("POST", "/api/identity/nin-lookup", { nin: "99999999999" }, { "x-device-id": "dev-2" });
  assert.equal(ua.status, 400);

  // 3. Valid lookup
  const ok = await api("POST", "/api/identity/nin-lookup", { nin: "12345678901" }, { "x-device-id": "dev-3" });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.fullName, "Babajide Adeyemi");
  assert.ok(ok.data.identityToken);

  // 4. 4th lookup from same IP hits 3/day limit -> 429
  const limited = await api("POST", "/api/identity/nin-lookup", { nin: "22222222222" }, { "x-device-id": "dev-4" });
  assert.equal(limited.status, 429);

  // 5. Register with tampered name -> locked to NIMC fullName
  const reg = await api("POST", "/api/auth/register", {
    email: "babajide.test@lodale.demo",
    password: "Password123!",
    firstName: "Tampered",
    lastName: "Name",
    role: "tenant",
    identityToken: ok.data.identityToken,
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.first_name, "Babajide");
  assert.equal(reg.data.user.last_name, "Adeyemi");
  assert.equal(reg.data.user.id_verification_status, "verified");
  assert.ok(reg.data.token);
  assert.ok(reg.data.refreshToken);

  // 6. Reusing the same identityToken is rejected
  const reuse = await api("POST", "/api/auth/register", {
    email: "other@lodale.demo",
    password: "Password123!",
    firstName: "A",
    lastName: "B",
    role: "tenant",
    identityToken: ok.data.identityToken,
  });
  assert.equal(reuse.status, 400);

  // 7. Admin self-registration is blocked
  const adm = await api("POST", "/api/auth/register", {
    email: "eviladmin@lodale.demo",
    password: "Password123!",
    firstName: "Evil",
    lastName: "Admin",
    role: "admin",
  });
  assert.equal(adm.status, 400);
});

test("Duplicate NIN for same role is blocked with 409", async () => {
  await pool.query("DELETE FROM nin_lookup_logs");
  const l1 = await api("POST", "/api/identity/nin-lookup", { nin: "22222222222" }, { "x-device-id": "dev-dup-1" });
  assert.equal(l1.status, 200);
  const r1 = await api("POST", "/api/auth/register", {
    email: "amina1@lodale.demo",
    password: "Password123!",
    role: "tenant",
    identityToken: l1.data.identityToken,
  });
  assert.equal(r1.status, 201);

  const l2 = await api("POST", "/api/identity/nin-lookup", { nin: "22222222222" }, { "x-device-id": "dev-dup-2" });
  assert.equal(l2.status, 200);
  const r2 = await api("POST", "/api/auth/register", {
    email: "amina2@lodale.demo",
    password: "Password123!",
    role: "tenant",
    identityToken: l2.data.identityToken,
  });
  assert.equal(r2.status, 409);
});

test("Login, refresh rotation, reuse detection, and logout", async () => {
  const login = await api("POST", "/api/auth/login", {
    email: "babajide.test@lodale.demo",
    password: "Password123!",
  });
  assert.equal(login.status, 200);
  const rt1 = login.data.refreshToken;

  const ref1 = await api("POST", "/api/auth/refresh", { refreshToken: rt1 });
  assert.equal(ref1.status, 200);
  const rt2 = ref1.data.refreshToken;
  assert.notEqual(rt2, rt1);

  // Reuse rt1 -> 401 and revokes family (rt2 also invalidated)
  const reuse = await api("POST", "/api/auth/refresh", { refreshToken: rt1 });
  assert.equal(reuse.status, 401);

  const afterRevoke = await api("POST", "/api/auth/refresh", { refreshToken: rt2 });
  assert.equal(afterRevoke.status, 401);

  // Logout
  const out = await api("POST", "/api/auth/logout", {}, { Authorization: `Bearer ${login.data.token}` });
  assert.equal(out.status, 200);
});

test("Forgot password neutral ack and single-use reset token via outbox", async () => {
  const f1 = await api("POST", "/api/auth/forgot-password", { email: "babajide.test@lodale.demo" });
  const f2 = await api("POST", "/api/auth/forgot-password", { email: "nobody@lodale.demo" });
  assert.equal(f1.status, 200);
  assert.equal(f2.status, 200);
  assert.deepEqual(f1.data, f2.data);

  const files = fs.readdirSync(OUTBOX_DIR).filter((f) => f.includes("-email-"));
  const resetFile = files
    .map((f) => JSON.parse(fs.readFileSync(path.join(OUTBOX_DIR, f), "utf8")))
    .find((m) => m.type === "password_reset");
  assert.ok(resetFile?.metadata?.resetToken);

  const res1 = await api("POST", "/api/auth/reset-password", {
    token: resetFile.metadata.resetToken,
    newPassword: "NewPassword123!",
  });
  assert.equal(res1.status, 200);

  // Reusing reset token fails
  const res2 = await api("POST", "/api/auth/reset-password", {
    token: resetFile.metadata.resetToken,
    newPassword: "OtherPassword123!",
  });
  assert.equal(res2.status, 400);
});

test("Phone OTP never returns code, verifies from outbox, enforces 5 attempts", async () => {
  const send = await api("POST", "/api/auth/send-otp", { phone: "+2348011112222" });
  assert.equal(send.status, 200);
  assert.equal(send.data.code, undefined);

  for (let i = 0; i < 5; i++) {
    const bad = await api("POST", "/api/auth/verify-otp", { phone: "+2348011112222", code: "000000" });
    assert.equal(bad.status, 400);
  }
  const locked = await api("POST", "/api/auth/verify-otp", { phone: "+2348011112222", code: "000000" });
  assert.equal(locked.status, 429);

  // Fresh OTP succeeds
  await api("POST", "/api/auth/send-otp", { phone: "+2348099998888" });
  const smsFiles = fs.readdirSync(OUTBOX_DIR).filter((f) => f.includes("-sms-"));
  const otpMsg = smsFiles
    .map((f) => JSON.parse(fs.readFileSync(path.join(OUTBOX_DIR, f), "utf8")))
    .find((m) => m.to === "+2348099998888");
  const ok = await api("POST", "/api/auth/verify-otp", {
    phone: "+2348099998888",
    code: otpMsg.metadata.otpCode,
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.verified, true);
});

test("Alternative ID upload sets pending_review without leaking secrets", async () => {
  const reg = await api("POST", "/api/auth/register", {
    email: "unverified@lodale.demo",
    password: "Password123!",
    firstName: "Kemi",
    lastName: "Ogunleye",
    role: "landlord",
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.id_verification_status, "unverified");

  const alt = await api(
    "POST",
    "/api/verifications/alternative-id",
    { documentType: "International Passport", fileName: "passport.pdf", reason: "No NIN" },
    { Authorization: `Bearer ${reg.data.token}` }
  );
  assert.equal(alt.status, 201);
  assert.equal(alt.data.status, "pending");

  const me = await api("GET", "/api/auth/me", null, { Authorization: `Bearer ${reg.data.token}` });
  assert.equal(me.data.user.id_verification_status, "pending");
});
