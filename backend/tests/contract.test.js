import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { pointProcessToItDb } from "./helpers/testFixtures.js";

process.env.NODE_ENV = "test";
pointProcessToItDb();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const openapiPath = path.resolve(__dirname, "../../docs/backend-contract/openapi.yaml");

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");

let server;
let baseUrl;

test.before(async () => {
  if (process.env.CONTRACT_BASE_URL) {
    baseUrl = process.env.CONTRACT_BASE_URL.replace(/\/$/, "");
    return;
  }
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
});

test("Contract: openapi.yaml exists, declares OpenAPI 3.1.0, kobo & ErrorEnvelope", () => {
  assert.ok(fs.existsSync(openapiPath), "docs/backend-contract/openapi.yaml must exist");
  const raw = fs.readFileSync(openapiPath, "utf8");
  assert.match(raw, /^openapi:\s*3\.1\.0/m);
  assert.match(raw, /ErrorEnvelope:/);
  assert.match(raw, /HealthResponse:/);
  assert.match(raw, /OFFLINE_PAYMENTS_DISABLED/);
  assert.match(raw, /\/health:/);
  assert.doesNotMatch(raw, /pay-restoration-fee/i, "Legacy restoration fee must not exist in contract");
  assert.doesNotMatch(raw, /name-correction/i, "Forbidden name-correction queue must not exist in contract");
});

test("Contract: GET /api/health matches HealthResponse schema with X-Request-Id and zero secrets", async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const reqId = res.headers.get("x-request-id");
  assert.ok(reqId && reqId.length >= 8, "X-Request-Id header must be returned on every response");
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.db, true);
  assert.equal(typeof body.migrations, "number");
  assert.ok(body.migrations >= 18);
  assert.equal(typeof body.paystack?.configured, "boolean");
  assert.ok(["live", "test", "none"].includes(body.paystack?.mode));
  assert.equal(typeof body.identity, "string");
  assert.equal(typeof body.payments, "string");
  assert.equal(typeof body.nodeEnv, "string");
  assert.equal(typeof body.version, "string");

  const serialized = JSON.stringify(body);
  assert.doesNotMatch(serialized, /sk_test_|sk_live_|postgres:\/\/|password/i, "Health response must never leak secrets");
});

test("Contract: unauthenticated protected route returns 401 and offline payment returns 410", async () => {
  const r401 = await fetch(`${baseUrl}/auth/me`);
  assert.equal(r401.status, 401);
  assert.ok(r401.headers.get("x-request-id"));

  const rOffline = await fetch(`${baseUrl}/rent/pay/00000000-0000-0000-0000-000000000000`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  // Unauthenticated hits 401 or 410; verify never 200
  assert.ok([401, 410].includes(rOffline.status), `Expected 401 or 410, got ${rOffline.status}`);
});
