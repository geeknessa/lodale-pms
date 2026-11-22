import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import http from "node:http";
import dotenv from "dotenv";

import { pointProcessToItDb, resetItTablesClean } from "./helpers/testFixtures.js";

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

async function registerVerifiedUser(email, nin, role) {
  const lk = await api("POST", "/api/identity/nin-lookup", { nin }, null, { "x-device-id": `dev-${nin}-${role}` });
  assert.equal(lk.status, 200);
  const reg = await api("POST", "/api/auth/register", {
    email,
    password: "Password123!",
    role,
    identityToken: lk.data.identityToken,
  });
  assert.equal(reg.status, 201);
  return reg.data;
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

test("Stage 2: Property CRUD, IDOR, screening, search, saved searches, applications, leases, reviews, worker", async () => {
  const landlordA = await registerVerifiedUser("la@example.com", "33333333333", "landlord");
  const landlordB = await registerVerifiedUser("lb@example.com", "55555555555", "landlord");
  await api("POST", "/api/fees/disclosure/accept", { accepted: true }, landlordA.token);
  await api("POST", "/api/fees/disclosure/accept", { accepted: true }, landlordB.token);
  const tenant = await registerVerifiedUser("ten@example.com", "12345678901", "tenant");

  // Unverified tenant for requireVerified test
  const unvTenant = await api("POST", "/api/auth/register", {
    email: "unv@example.com",
    password: "Password123!",
    firstName: "Unv",
    lastName: "User",
    role: "tenant",
  });
  assert.equal(unvTenant.status, 201);

  // Unit missing payment_plan rejected
  const badProp = await api(
    "POST",
    "/api/properties",
    {
      title: "Bad Prop",
      address_line1: "10 Abuja Way",
      city: "Abuja",
      state: "FCT",
      units: [{ unit_name: "U1", rent_amount: 1000000 }],
    },
    landlordA.token
  );
  assert.equal(badProp.status, 400);

  // Create valid property
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Katampe Villa",
      description: "Clean modern residence in Katampe",
      address_line1: "14 Katampe Rd",
      city: "Abuja",
      state: "FCT",
      lga: "Bwari",
      area: "Katampe",
      property_type: "apartment",
      rent_amount: 1400000,
      cover_image: "https://example.com/1.jpg",
      images: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
      units: [{ unit_name: "Unit B1", bedrooms: 2, bathrooms: 2, rent_amount: 1400000, payment_plan: "quarterly" }],
    },
    landlordA.token
  );
  assert.equal(propRes.status, 201);
  const propId = propRes.data.property?.id || propRes.data.id;
  assert.ok(propId);

  // Sync rent_amount_kobo & screen
  await pool.query(`UPDATE properties SET rent_amount_kobo = 140000000 WHERE id = $1`, [propId]);
  const screenOk = await api("POST", `/api/properties/${propId}/screen`, {}, landlordA.token);
  assert.equal(screenOk.status, 200);
  assert.equal(screenOk.data.decision, "approved");

  // IDOR: Landlord B cannot update or delete Landlord A's property
  const idorPut = await api("PUT", `/api/properties/${propId}`, { title: "Hijacked" }, landlordB.token);
  assert.equal(idorPut.status, 403);
  const idorDel = await api("DELETE", `/api/properties/${propId}`, {}, landlordB.token);
  assert.equal(idorDel.status, 403);

  // Saved searches (limit 10)
  const ss = await api("POST", "/api/searches", { name: "Abuja Flats", filters: { city: "Abuja" } }, tenant.token);
  assert.equal(ss.status, 201);
  const ssList = await api("GET", "/api/searches", null, tenant.token);
  assert.equal(ssList.status, 200);
  assert.equal(ssList.data.length, 1);

  // Unverified tenant blocked from applying
  const blockedApp = await api("POST", "/api/applications", { propertyId: propId }, unvTenant.data.token);
  assert.equal(blockedApp.status, 403);

  // Verified tenant applies
  const appRes = await api("POST", "/api/applications", { propertyId: propId, notes: "Ready to move in" }, tenant.token);
  assert.equal(appRes.status, 201);
  const appId = appRes.data.application?.id || appRes.data.id;

  // Trust summary IDOR
  const idorTrust = await api("GET", `/api/applications/${appId}/trust-summary`, null, landlordB.token);
  assert.equal(idorTrust.status, 403);
  const okTrust = await api("GET", `/api/applications/${appId}/trust-summary`, null, landlordA.token);
  assert.equal(okTrust.status, 200);
  assert.equal(okTrust.data.badge, "New · ID Verified");

  // Landlord approves application -> sets offer_expires_at & auto-creates draft lease
  const approveApp = await api("PATCH", `/api/applications/${appId}/status`, { status: "approved" }, landlordA.token);
  assert.equal(approveApp.status, 200);
  assert.ok(approveApp.data.application.offer_expires_at);
  assert.ok(approveApp.data.draftLeaseId);

  const leaseId = approveApp.data.draftLeaseId;
  // Both sign -> locked
  await api("PATCH", `/api/leases/${leaseId}/sign`, {}, tenant.token);
  await api("PATCH", `/api/leases/${leaseId}/sign`, {}, landlordA.token);
  await pool.query(`UPDATE leases SET status = 'fully_signed', security_deposit_kobo = 35000000 WHERE id = $1`, [leaseId]);

  // Direct clause edit blocked on fully_signed lease
  const lockedEdit = await api("PATCH", `/api/leases/${leaseId}`, { custom_clauses: "Changed" }, landlordA.token);
  assert.equal(lockedEdit.status, 403);

  // Addendum allowed
  const addRes = await api("POST", `/api/leases/${leaseId}/addendum`, { text: "Parking space #4 included" }, landlordA.token);
  assert.equal(addRes.status, 201);

  // End tenancy with deposit calculation (waiving unpaid test invoices with written reason)
  const endRes = await api(
    "POST",
    `/api/leases/${leaseId}/end`,
    { reason: "Lease term completed", waiveUnpaid: true, waiveReason: "Test end settlement", deductionsKobo: 5000000 },
    landlordA.token
  );
  assert.equal(endRes.status, 200);
  assert.equal(endRes.data.refundKobo, 30000000);

  // Double-blind review: 1 side submits -> hidden; 2nd side submits -> both visible
  const rev1 = await api("POST", "/api/ratings", { leaseId, rateeId: landlordA.user.id, rating: 5, comment: "Great landlord" }, tenant.token);
  assert.equal(rev1.status, 201);
  const hiddenCheck = await api("GET", `/api/ratings/user/${landlordA.user.id}`);
  assert.equal(hiddenCheck.data.count, 0);

  const rev2 = await api("POST", "/api/ratings", { leaseId, rateeId: tenant.user.id, rating: 5, comment: "Great tenant" }, landlordA.token);
  assert.equal(rev2.status, 201);
  const revealedCheck = await api("GET", `/api/ratings/user/${landlordA.user.id}`);
  assert.equal(revealedCheck.data.count, 1);

  // Duplicate review -> 409
  const dupRev = await api("POST", "/api/ratings", { leaseId, rateeId: landlordA.user.id, rating: 4 }, tenant.token);
  assert.equal(dupRev.status, 409);

  // Worker tick runs cleanly
  const tick = await api("POST", "/api/dev/worker/tick");
  assert.equal(tick.status, 200);
  assert.equal(tick.data.ok, true);
});

