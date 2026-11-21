import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const BACKEND_DIR = path.join(REPO_ROOT, "backend");
export const OUTBOX_DIR = path.join(BACKEND_DIR, ".data", "outbox");

export const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:5174";
export const API_BASE = process.env.PLAYWRIGHT_API_BASE || "http://localhost:5051/api";

function getPaystackSecretSilently() {
  const envPath = path.join(BACKEND_DIR, ".env");
  if (!fs.existsSync(envPath)) return "dev-paystack-secret";
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*PAYSTACK_SECRET_KEY\s*=\s*(.*)\s*$/);
    if (m) return m[1].replace(/^['"]|['"]$/g, "").trim() || "dev-paystack-secret";
  }
  return "dev-paystack-secret";
}

export function resetEmptyItDb() {
  execSync("node src/scripts/runItEnv.js reset-empty", {
    cwd: BACKEND_DIR,
    stdio: "pipe",
  });
}

export function createItAdmin({ email, password, firstName = "System", lastName = "Admin" }) {
  execSync("node src/scripts/runItEnv.js admin:create", {
    cwd: BACKEND_DIR,
    stdio: "pipe",
    env: {
      ...process.env,
      ADMIN_EMAIL: email,
      ADMIN_PASSWORD: password,
      ADMIN_FIRST_NAME: firstName,
      ADMIN_LAST_NAME: lastName,
    },
  });
}

export function clearOutbox() {
  if (!fs.existsSync(OUTBOX_DIR)) return;
  for (const f of fs.readdirSync(OUTBOX_DIR)) {
    fs.rmSync(path.join(OUTBOX_DIR, f), { force: true });
  }
}

export function readOutboxEntries() {
  if (!fs.existsSync(OUTBOX_DIR)) return [];
  return fs
    .readdirSync(OUTBOX_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      try {
        return { file: f, ...JSON.parse(fs.readFileSync(path.join(OUTBOX_DIR, f), "utf8")) };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(a.ts || "").localeCompare(String(b.ts || "")));
}

export async function apiCall(method, endpoint, { token = null, body = undefined, actingFor = null, headers = {} } = {}) {
  const reqHeaders = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(actingFor ? { "X-Acting-For": actingFor } : {}),
    ...headers,
  };
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, data: json, rawText: text };
}

export async function sendSignedPaystackWebhook(payloadObj, { invalidSignature = false } = {}) {
  const rawBody = JSON.stringify(payloadObj);
  const secret = invalidSignature ? "wrong-secret-key" : getPaystackSecretSilently();
  const sig = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  const res = await fetch(`${API_BASE}/webhooks/paystack`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": sig,
    },
    body: rawBody,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

/**
 * Registers a real user via /api/identity/nin/lookup + /api/auth/register using a sandbox NIN,
 * OR signs them up through the real browser UI.
 */
export async function apiRegisterWithNin({ role, nin, email, phone, password, inviteToken = undefined }) {
  const lookup = await apiCall("POST", "/identity/nin/lookup", {
    body: { nin },
    headers: { "X-Device-Id": `test-device-${nin}` },
  });
  if (!lookup.ok) {
    throw new Error(`NIN lookup failed (${lookup.status}): ${JSON.stringify(lookup.data)}`);
  }
  const parts = String(lookup.data.fullName || "Test User").trim().split(/\s+/);
  const reg = await apiCall("POST", "/auth/register", {
    body: {
      email,
      phone,
      password,
      firstName: parts[0],
      lastName: parts.slice(1).join(" ") || "User",
      role,
      primary_role: role,
      identityToken: lookup.data.identityToken,
      consentAccepted: true,
      over18Confirmed: true,
      ...(inviteToken ? { inviteToken } : {}),
    },
  });
  if (!reg.ok) {
    throw new Error(`Register failed (${reg.status}): ${JSON.stringify(reg.data)}`);
  }
  return reg.data;
}

export async function uiSignIn(page, { email, password, admin = false, acceptFee = true }) {
  const url = admin ? `${FRONTEND_URL}/login/admin` : `${FRONTEND_URL}/login`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.click('button[type="submit"]');
  if (admin) {
    await page.waitForURL(/\/admin\/overview/, { timeout: 15000 });
    return;
  }
  await page.waitForURL(/\/(fee-disclosure|dashboard\/)/, { timeout: 15000 });
  if (acceptFee && page.url().includes("/fee-disclosure")) {
    await uiAcceptFeeDisclosure(page);
  }
}

export async function uiAcceptFeeDisclosure(page) {
  await page.waitForSelector('input[type="checkbox"]', { timeout: 10000 });
  const cb = page.locator('input[type="checkbox"]').first();
  if (!(await cb.isChecked())) {
    await cb.check();
  }
  await page.getByRole("button", { name: /Accept and continue|I understand and continue/i }).click();
  await page.waitForURL(/\/dashboard\/landlord/, { timeout: 15000 });
}

export async function setBrowserSessionFromAuth(page, authPayload, role, targetPath) {
  await page.goto(`${FRONTEND_URL}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(({ payload, r }) => {
    const u = payload.user || {};
    window.sessionStorage.setItem("lodale_token", payload.token);
    if (payload.refreshToken) window.sessionStorage.setItem("lodale_refresh_token", payload.refreshToken);
    window.sessionStorage.setItem("isAuthenticated", "true");
    if (r === "admin") window.sessionStorage.setItem("adminAuthenticated", "true");
    window.sessionStorage.setItem("userRole", r);
    window.sessionStorage.setItem("primary_role", r);
    window.sessionStorage.setItem("db_user_id", String(u.id || ""));
    window.sessionStorage.setItem("username", `${u.first_name || ""} ${u.last_name || ""}`.trim());
    window.sessionStorage.setItem("id_verification_status", String(u.id_verification_status || "verified"));
    window.sessionStorage.setItem("lodale_user", JSON.stringify(u));
    window.sessionStorage.setItem("currentUserProfile", JSON.stringify(u));
    window.sessionStorage.setItem("lodale_fee_ack_required", payload.feeAckRequired ? "true" : "false");
  }, { payload: authPayload, r: role });
  if (targetPath) {
    await page.goto(`${FRONTEND_URL}${targetPath}`, { waitUntil: "networkidle" });
  }
}

export async function setDevClock(isoStringOrNull) {
  return apiCall("POST", "/dev/clock", {
    body: isoStringOrNull ? { now: isoStringOrNull } : { reset: true },
  });
}

export async function triggerWorkerTick() {
  return apiCall("POST", "/dev/worker/tick");
}

export async function getNotificationsFor(token) {
  const res = await apiCall("GET", "/notifications", { token });
  return Array.isArray(res.data) ? res.data : res.data?.notifications || [];
}

export async function getIndicatorsFor(token, actingFor = null) {
  const res = await apiCall("GET", "/notifications/indicators", { token, actingFor });
  return res.data;
}

export async function getSidebarBadge(page, navLabel) {
  const link = page.locator("aside a, nav a").filter({ hasText: navLabel }).first();
  if ((await link.count()) === 0) return 0;
  const badge = link.locator("span").filter({ hasText: /^\d+$/ }).last();
  if ((await badge.count()) === 0) return 0;
  const txt = (await badge.innerText()).trim();
  return Number.parseInt(txt, 10) || 0;
}
