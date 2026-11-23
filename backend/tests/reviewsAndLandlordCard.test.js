import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import test from "node:test";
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

async function api(method, urlPath, body = null, token = null) {
  const headers = { "Content-Type": "application/json" };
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
  return { status: res.status, data };
}

async function registerVerifiedUser(email, nin, role, { firstName = "Test", lastName = "User" } = {}) {
  const created = await createTestUser(pool, {
    email,
    password: TEST_PASSWORD,
    firstName,
    lastName,
    role,
    idVerificationStatus: "verified",
  });
  const login = await api("POST", "/api/auth/login", { email, password: TEST_PASSWORD });
  assert.equal(login.status, 200);
  return { token: login.data.token, user: created };
}

test.before(async () => {
  await runMigrations(pool);
  await resetItTablesClean(pool);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("Reviews rules & GET /tenancies/:id landlord/manager contact gating", async () => {
  const landlord = await registerVerifiedUser("ld.rev@example.com", "11111111111", "landlord", {
    firstName: "Emeka",
    lastName: "Nwosu",
  });
  const tenant = await registerVerifiedUser("tn.rev@example.com", "22222222222", "tenant", {
    firstName: "Funke",
    lastName: "Okafor",
  });
  const otherTenant = await registerVerifiedUser("other.rev@example.com", "33333333333", "tenant");

  await api("POST", "/api/fees/disclosure/accept", { accepted: true }, landlord.token);

  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Lekki Terrace",
      address_line1: "10 Admiralty Road",
      city: "Lagos",
      state: "Lagos",
      units: [{ unit_name: "Unit A", bedrooms: 2, bathrooms: 2, rent_amount: 1000000, payment_plan: "annual", caution_deposit: 100000 }],
    },
    landlord.token
  );
  assert.equal(propRes.status, 201);
  const propId = propRes.data.property?.id || propRes.data.id;
  const unitId = (propRes.data.units || propRes.data.property?.units || [])[0].id;

  const appRes = await api("POST", "/api/applications", { propertyId: propId, unitId }, tenant.token);
  assert.equal(appRes.status, 201);
  const appId = appRes.data.application.id;

  await api("POST", `/api/applications/${appId}/approve`, { annualRentKobo: 100000000, paymentPlan: "annual" }, landlord.token);
  const accRes = await api("POST", `/api/applications/${appId}/offer/accept`, {}, tenant.token);
  const leaseId = accRes.data.lease.id;
  const tenancyId = accRes.data.lease.tenancy_id;

  // Before signing: contact fields MUST be hidden (null) and another tenant MUST be blocked
  const beforeSign = await api("GET", `/api/tenancies/${tenancyId}`, null, tenant.token);
  assert.equal(beforeSign.status, 200);
  assert.equal(beforeSign.data.contactsUnlocked, false);
  assert.equal(beforeSign.data.landlord.phone, null);
  assert.equal(beforeSign.data.landlord.email, null);
  assert.equal(beforeSign.data.manager, null);
  assert.equal(beforeSign.data.landlord.nin, undefined);

  const otherAccess = await api("GET", `/api/tenancies/${tenancyId}`, null, otherTenant.token);
  assert.ok([403, 404].includes(otherAccess.status));

  // Sign both sides -> contacts unlocked
  const tSign = await api("POST", `/api/leases/${leaseId}/sign`, { typedName: "Funke Okafor", declarationAccepted: true, otpCode: "123456" }, tenant.token);
  assert.equal(tSign.status, 200);
  const lSign = await api("POST", `/api/leases/${leaseId}/sign`, { typedName: "Emeka Nwosu", declarationAccepted: true, otpCode: "123456" }, landlord.token);
  assert.equal(lSign.status, 200);

  const afterSign = await api("GET", `/api/tenancies/${tenancyId}`, null, tenant.token);
  assert.equal(afterSign.status, 200);
  assert.equal(afterSign.data.contactsUnlocked, true);
  assert.equal(afterSign.data.landlord.email, "ld.rev@example.com");
  assert.equal(afterSign.data.landlord.nin, undefined);
  assert.equal(afterSign.data.landlord.nin_hash, undefined);

  // Review forbidden before tenancy ends
  const earlyRev = await api(
    "POST",
    "/api/reviews",
    { tenancyId, ratings: { overall: 5 }, text: "Too early", wouldRentAgain: true },
    tenant.token
  );
  assert.equal(earlyRev.status, 409);

  // End tenancy
  await api("POST", `/api/tenancies/${tenancyId}/end`, { reason: "Completed", waiveUnpaid: true, waiveReason: "Test" }, landlord.token);

  // Deposit blocked until both reviews submitted
  const depBlocked = await api("POST", `/api/tenancies/${tenancyId}/deposit-settlement`, { deductions: [] }, landlord.token);
  assert.equal(depBlocked.status, 409);

  // Tenant submits review -> hidden until landlord submits; duplicate blocked
  const tRev = await api(
    "POST",
    "/api/reviews",
    {
      tenancyId,
      ratings: { maintenance_responsiveness: 5, deposit_fairness: 5, listing_accuracy: 5, overall: 5 },
      text: "Great landlord!",
      wouldRentAgain: true,
    },
    tenant.token
  );
  assert.equal(tRev.status, 201);
  assert.equal(tRev.data.revealed, false);

  const dupRev = await api("POST", "/api/reviews", { tenancyId, ratings: { overall: 4 }, text: "Dup" }, tenant.token);
  assert.equal(dupRev.status, 409);

  const hiddenCheck = await api("GET", `/api/reviews?userId=${landlord.user.id}`, null, landlord.token);
  assert.equal(hiddenCheck.data.reviews.length, 0);

  // Landlord submits review -> both revealed, scores updated, deposit unblocked
  const lRev = await api(
    "POST",
    "/api/reviews",
    {
      tenancyId,
      ratings: { payment_reliability: 5, property_condition: 5, communication: 5, overall: 5 },
      text: "Great tenant!",
      wouldRentAgain: true,
    },
    landlord.token
  );
  assert.equal(lRev.status, 201);
  assert.equal(lRev.data.revealed, true);

  const visibleCheck = await api("GET", `/api/reviews?userId=${landlord.user.id}`, null, landlord.token);
  assert.equal(visibleCheck.data.reviews.length, 1);

  const scoreCheck = await api("GET", `/api/scores/${landlord.user.id}`, null, tenant.token);
  assert.equal(scoreCheck.status, 200);
  assert.equal(scoreCheck.data.reviewCount, 1);
  assert.ok(scoreCheck.data.stars >= 4.5 && scoreCheck.data.stars <= 5);

  const depOk = await api("POST", `/api/tenancies/${tenancyId}/deposit-settlement`, { deductions: [] }, landlord.token);
  assert.equal(depOk.status, 200);

  const { rows: notifRows } = await pool.query(`SELECT resolved_at FROM notifications WHERE user_id = $1 AND type = 'review_window_open'`, [tenant.user.id]);
  if (notifRows.length > 0) {
    assert.ok(notifRows[0].resolved_at);
  }
});
