import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { pointProcessToItDb, resetItTablesClean, createTestUser, TEST_PASSWORD } from "./helpers/testFixtures.js";

process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { runSavedSearchAlerts } = await import("../src/worker.js");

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
  return { status: res.status, ok: res.ok, data };
}

async function loginAndAcceptFee(email, role) {
  const r = await api("POST", "/auth/login", { body: { email, password: TEST_PASSWORD } });
  assert.equal(r.status, 200);
  if (role === "landlord") {
    const acc = await api("POST", "/fees/disclosure/accept", { token: r.data.token, body: { accepted: true } });
    assert.equal(acc.status, 200);
  }
  return r.data.token;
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

const PNG_1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const PNG_2 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG_3 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("Stage 2.1: Property draft, units (paymentPlan required), photos, SHA-256 reused-photo & banned-words screening", async () => {
  const ll1 = await createTestUser(pool, { role: "landlord", email: "ll1.s2@lodale.test", firstName: "Amaka", lastName: "Obi" });
  const ll2 = await createTestUser(pool, { role: "landlord", email: "ll2.s2@lodale.test", firstName: "Ngozi", lastName: "Eze" });
  const tok1 = await loginAndAcceptFee(ll1.email, "landlord");
  const tok2 = await loginAndAcceptFee(ll2.email, "landlord");

  // Create clean property
  const p1 = await api("POST", "/properties", {
    token: tok1,
    body: {
      title: "Lekki Palm Residences",
      property_type: "Apartment",
      address: "12 Admiralty Way, Lekki",
      city: "Lagos",
      state: "Lagos",
      description: "Spacious newly built apartment with steady power and clean borehole.",
      rent_amount: 1500000,
    },
  });
  assert.equal(p1.status, 201);
  const prop1Id = (p1.data.property || p1.data).id;

  // Draft autosave
  const draftRes = await api("PUT", `/properties/${prop1Id}/draft`, {
    token: tok1,
    body: { lga: "Eti-Osa", area: "Lekki Phase 1", draftStep: 3 },
  });
  assert.equal(draftRes.status, 200);

  // Add unit with integer kobo & required paymentPlan
  const u1 = await api("POST", `/properties/${prop1Id}/units`, {
    token: tok1,
    body: {
      name: "Flat 1A",
      bedrooms: 2,
      bathrooms: 2,
      annualRentKobo: 150000000,
      paymentPlan: "annual",
      serviceChargeKobo: 15000000,
      cautionDepositKobo: 10000000,
    },
  });
  assert.equal(u1.status, 201);
  assert.equal(u1.data.annualRentKobo, 150000000);

  // Duplicate & delete unit
  const dup = await api("POST", `/units/${u1.data.id}/duplicate`, { token: tok1 });
  assert.equal(dup.status, 201);
  const delDup = await api("DELETE", `/units/${dup.data.id}`, { token: tok1 });
  assert.equal(delDup.status, 200);

  // Upload 3 valid PNG photos (records file_hashes)
  const ph1 = await api("POST", `/properties/${prop1Id}/photos`, { token: tok1, body: { fileBase64: PNG_1, fileName: "p1.png", isCover: true } });
  const ph2 = await api("POST", `/properties/${prop1Id}/photos`, { token: tok1, body: { fileBase64: PNG_2, fileName: "p2.png" } });
  const ph3 = await api("POST", `/properties/${prop1Id}/photos`, { token: tok1, body: { fileBase64: PNG_3, fileName: "p3.png" } });
  assert.equal(ph1.status, 201);
  assert.equal(ph2.status, 201);
  assert.equal(ph3.status, 201);

  // Submit listing -> passes all screening rules -> status = live
  const list1 = await api("POST", "/listings", { token: tok1, body: { propertyId: prop1Id } });
  assert.equal(list1.status, 201);
  assert.equal(list1.data.status, "live");
  assert.equal(list1.data.screening.decision, "approved");

  // IDOR: Landlord 2 cannot edit or delete Landlord 1's property
  const idorDraft = await api("PUT", `/properties/${prop1Id}/draft`, { token: tok2, body: { title: "Hacked" } });
  assert.equal(idorDraft.status, 404);

  // Landlord 2 uploads the EXACT SAME photo bytes (SHA-256 reuse!) -> screening MUST flag it!
  const p2 = await api("POST", "/properties", {
    token: tok2,
    body: {
      title: "Ikoyi Tower Suite",
      property_type: "Apartment",
      address: "99 Bourdillon Rd, Ikoyi",
      city: "Lagos",
      state: "Lagos",
      description: "Clean executive apartment with generator.",
      rent_amount: 2000000,
    },
  });
  const prop2Id = (p2.data.property || p2.data).id;
  await api("POST", `/properties/${prop2Id}/units`, {
    token: tok2,
    body: { name: "Unit 1", bedrooms: 2, bathrooms: 2, annualRentKobo: 200000000, paymentPlan: "annual" },
  });
  await api("POST", `/properties/${prop2Id}/photos`, { token: tok2, body: { fileBase64: PNG_1, fileName: "stolen.png" } });
  await api("POST", `/properties/${prop2Id}/photos`, { token: tok2, body: { fileBase64: PNG_2, fileName: "stolen2.png" } });
  await api("POST", `/properties/${prop2Id}/photos`, { token: tok2, body: { fileBase64: PNG_3, fileName: "stolen3.png" } });

  const list2 = await api("POST", "/listings", { token: tok2, body: { propertyId: prop2Id } });
  assert.equal(list2.status, 201);
  assert.equal(list2.data.status, "in_review");
  assert.equal(list2.data.screening.decision, "flagged");
  assert.ok(list2.data.screening.reasons.some((r) => /SHA-256|reused photo/i.test(r)));

  // Pause & resume listing 1
  const pauseRes = await api("PATCH", `/listings/${prop1Id}/status`, { token: tok1, body: { status: "paused" } });
  assert.equal(pauseRes.status, 200);
  const resumeRes = await api("PATCH", `/listings/${prop1Id}/status`, { token: tok1, body: { status: "live" } });
  assert.equal(resumeRes.status, 200);
});

test("Stage 2.2: Public explore, FTS search, favourites, saved searches (max 10) + alert job, report, and dashboards", async () => {
  const ll = await createTestUser(pool, { role: "landlord", email: "ll.dash.s2@lodale.test" });
  const tn = await createTestUser(pool, { role: "tenant", email: "tn.dash.s2@lodale.test" });
  const llTok = await loginAndAcceptFee(ll.email, "landlord");
  const tnTok = await loginAndAcceptFee(tn.email, "tenant");

  // Public explore & FTS search find Lekki Palm Residences
  const explore = await api("GET", "/explore/listings?q=Lekki");
  assert.equal(explore.status, 200);
  assert.ok(Array.isArray(explore.data.items) && explore.data.items.length >= 1);
  const liveId = explore.data.items[0].id;
  assert.ok(explore.data.items[0].annualRentKobo > 0);

  // Listing detail & similar & report
  const detail = await api("GET", `/listings/${liveId}`, { token: tnTok });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.id, liveId);
  const sim = await api("GET", `/listings/${liveId}/similar`);
  assert.equal(sim.status, 200);
  const rep = await api("POST", `/listings/${liveId}/report`, { token: tnTok, body: { reason: "Suspicious contact details" } });
  assert.equal(rep.status, 201);

  // Favourites CRUD
  const favAdd = await api("POST", "/favourites", { token: tnTok, body: { listingId: liveId, note: "Close to work", priceAlert: true } });
  assert.equal(favAdd.status, 201);
  const favList = await api("GET", "/favourites", { token: tnTok });
  assert.equal(favList.status, 200);
  assert.equal(favList.data.items.length, 1);
  const favPatch = await api("PATCH", `/favourites/${favAdd.data.id}`, { token: tnTok, body: { note: "Updated note" } });
  assert.equal(favPatch.status, 200);
  const favDel = await api("DELETE", `/favourites/${favAdd.data.id}`, { token: tnTok });
  assert.equal(favDel.status, 200);

  // Saved searches: max 10 enforced
  for (let i = 1; i <= 10; i++) {
    const s = await api("POST", "/saved-searches", {
      token: tnTok,
      body: { name: `Search ${i}`, filters: { city: "Lagos" }, channels: ["in_app"], frequency: "instant" },
    });
    assert.equal(s.status, 201);
  }
  const s11 = await api("POST", "/saved-searches", {
    token: tnTok,
    body: { name: "Search 11", filters: { city: "Lagos" } },
  });
  assert.equal(s11.status, 400);

  // Saved-search alert worker runs cleanly
  const alertJob = await runSavedSearchAlerts();
  assert.equal(alertJob.ok, true);

  // Landlord & Tenant dashboards
  const llDash = await api("GET", "/dashboard/landlord?chartView=cash_received", { token: llTok });
  assert.equal(llDash.status, 200);
  assert.equal(typeof llDash.data.kpis.rentReceivedNetKobo, "number");
  const llDashEarned = await api("GET", "/dashboard/landlord?chartView=rent_earned", { token: llTok });
  assert.equal(llDashEarned.status, 200);

  const tnDash = await api("GET", "/dashboard/tenant", { token: tnTok });
  assert.equal(tnDash.status, 200);
  assert.equal(typeof tnDash.data.balanceKobo, "number");
});
