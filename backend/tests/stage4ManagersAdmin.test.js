import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import http from "node:http";
import dotenv from "dotenv";
import { createIsolatedTestFixtures, pointProcessToItDb, resetItTablesClean, TEST_PASSWORD } from "./helpers/testFixtures.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");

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

test("Stage 4: Isolated fixtures, Manager X-Acting-For, Permissions, Private Chat, Maintenance Cost Limit, Admin Audit & Settings", async () => {
  const ids = await createIsolatedTestFixtures(pool);
  assert.ok(ids.landlord1 && ids.landlord2 && ids.manager1 && ids.tenant1 && ids.admin1 && ids.admin2);

  const loginLl = await api("POST", "/api/auth/login", { email: "ll1.it@example.com", password: TEST_PASSWORD });
  const disc = await api("GET", "/api/fees/disclosure", null, loginLl.data.token);
  await api("POST", "/api/fees/disclosure/accept", { version: disc.data.version, accepted: true }, loginLl.data.token);

  const loginMgr = await api("POST", "/api/auth/login", { email: "mgr1.it@example.com", password: TEST_PASSWORD });
  const loginTenant = await api("POST", "/api/auth/login", { email: "tenant1.it@example.com", password: TEST_PASSWORD });
  const loginAdmin1 = await api("POST", "/api/auth/login", { email: "admin1.it@example.com", password: TEST_PASSWORD });
  const loginAdmin2 = await api("POST", "/api/auth/login", { email: "admin2.it@example.com", password: TEST_PASSWORD });

  assert.equal(loginMgr.status, 200);

  // Manager with 2 landlords omitting X-Acting-For -> 400 ACTING_FOR_REQUIRED
  const noActing = await api("GET", "/api/finance/performance", null, loginMgr.data.token);
  assert.equal(noActing.status, 400);
  assert.equal(noActing.data.code, "ACTING_FOR_REQUIRED");

  // With X-Acting-For: landlord1 -> 200
  const withActing = await api("GET", "/api/finance/performance", null, loginMgr.data.token, { "X-Acting-For": ids.landlord1 });
  assert.equal(withActing.status, 200);

  // Manager missing permission (decide_applications=false) -> 403 PERMISSION_REQUIRED
  const noPerm = await api("PATCH", `/api/applications/${ids.landlord1}/status`, { status: "approved" }, loginMgr.data.token, { "X-Acting-For": ids.landlord1 });
  assert.equal(noPerm.status, 403);
  assert.equal(noPerm.data.code, "PERMISSION_REQUIRED");

  // Private manager-tenant chat: landlord CANNOT read it
  const privMsg = await api("POST", "/api/chat", { receiverId: ids.manager1, message: "Private tenant note" }, loginTenant.data.token);
  assert.equal(privMsg.status, 201);
  assert.equal(privMsg.data.is_manager_private, true);

  const llPeek = await api("GET", `/api/chat/thread/${ids.tenant1}/${ids.manager1}`, null, loginLl.data.token);
  assert.equal(llPeek.status, 403);

  // Maintenance cost-limit + approved_once consumption
  const { rows: mRows } = await pool.query(
    `INSERT INTO maintenance_requests (id, property_id, tenant_id, reported_by, title, description, status, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $2, 'Gen ATS', 'Needs repair', 'open', NOW()) RETURNING id`,
    [ids.property1, ids.tenant1]
  );
  const maintId = mRows[0].id;

  const overLimit = await api(
    "PATCH",
    `/api/maintenance/${maintId}`,
    { status: "in_progress", actualCostKobo: 8000000 },
    loginMgr.data.token,
    { "X-Acting-For": ids.landlord1 }
  );
  assert.equal(overLimit.status, 403);
  assert.equal(overLimit.data.code, "COST_LIMIT_EXCEEDED");

  const apprReq = await api(
    "POST",
    "/api/manager/approvals",
    { actionType: "repair_cost", targetId: maintId, title: "Approve 80k ATS", amountKobo: 8000000 },
    loginMgr.data.token,
    { "X-Acting-For": ids.landlord1 }
  );
  assert.equal(apprReq.status, 201);

  const apprDec = await api("PATCH", `/api/managers/approvals/${apprReq.data.id}`, { decision: "approved_once" }, loginLl.data.token);
  assert.equal(apprDec.status, 200);

  // First use consumes approved_once
  const allowedNow = await api(
    "PATCH",
    `/api/maintenance/${maintId}`,
    { status: "in_progress", actualCostKobo: 8000000 },
    loginMgr.data.token,
    { "X-Acting-For": ids.landlord1 }
  );
  assert.equal(allowedNow.status, 200);

  // Second use blocked again because approved_once was consumed
  const secondUse = await api(
    "PATCH",
    `/api/maintenance/${maintId}`,
    { status: "resolved", actualCostKobo: 8000000 },
    loginMgr.data.token,
    { "X-Acting-For": ids.landlord1 }
  );
  assert.equal(secondUse.status, 403);

  // Admin settings versioning & dual-admin approval for risky section
  const sInit = await api("PUT", "/api/admin/settings/listing_rules", { value: { minPhotos: 3 } }, loginAdmin1.data.token);
  assert.equal(sInit.status, 200);
  const sProp = await api("PUT", "/api/admin/settings/listing_rules", { value: { minPhotos: 4 } }, loginAdmin1.data.token);
  assert.equal(sProp.data.requiresSecondAdmin, true);

  // Same admin cannot approve own risky change
  const sSelf = await api("PUT", "/api/admin/settings/listing_rules", { value: { minPhotos: 4 }, approvePending: true }, loginAdmin1.data.token);
  assert.equal(sSelf.status, 403);

  // Second admin approves
  const sApp = await api("PUT", "/api/admin/settings/listing_rules", { value: { minPhotos: 4 }, approvePending: true }, loginAdmin2.data.token);
  assert.equal(sApp.status, 200);
  assert.equal(sApp.data.current_value.minPhotos, 4);

  // Rollback
  const sRb = await api("POST", "/api/admin/settings/listing_rules/rollback", {}, loginAdmin1.data.token);
  assert.equal(sRb.status, 200);
  assert.equal(sRb.data.current_value.minPhotos, 3);

  // Recycle bin purge skips financial records
  const purge = await api("POST", "/api/admin/recycle-bin/purge", {}, loginAdmin1.data.token);
  assert.equal(purge.status, 200);
  assert.equal(purge.data.financialRecordsPreserved, true);

  // Admin audit log & health
  const auditRes = await api("GET", "/api/admin/audit-log", null, loginAdmin1.data.token);
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.length >= 4);

  const healthRes = await api("GET", "/api/admin/health", null, loginAdmin1.data.token);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.data.database, "connected");
});

