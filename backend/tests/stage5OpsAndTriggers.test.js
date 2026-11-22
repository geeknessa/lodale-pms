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
const { setDevClock } = await import("../src/utils/clock.js");
const { runDoubleBlindReviewReveal, runRecurringServices } = await import("../src/worker.js");

let server;
let baseUrl;

async function api(method, urlPath, body = null, token = null, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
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
  setDevClock(null);
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Stage 5: Maintenance SLA/cost-limit/comments, private manager-tenant chat, support internal notes, managers & approval-requests, double-blind reviews & weighted scores", async () => {
  const landlord = await createAndLogin({ email: "s5.ll@example.com", role: "landlord", firstName: "Ike", lastName: "Eze" });
  const otherLandlord = await createAndLogin({ email: "s5.ll2@example.com", role: "landlord", firstName: "Bola", lastName: "Sadiq" });
  const manager = await createAndLogin({ email: "s5.mgr@example.com", role: "manager", firstName: "Uche", lastName: "Okafor" });
  const tenant = await createAndLogin({ email: "s5.tn@example.com", role: "tenant", firstName: "Kemi", lastName: "Adesina" });
  const admin = await createAndLogin({ email: "s5.adm@example.com", role: "admin", firstName: "Sys", lastName: "Admin" });

  // Property + ended tenancy/lease
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Victoria Crest",
      description: "Clean residence in VI",
      address_line1: "8 Adeola Odeku",
      city: "Lagos",
      state: "Lagos",
      lga: "Eti-Osa",
      area: "Victoria Island",
      property_type: "apartment",
      rent_amount: 1200000,
      units: [{ unit_name: "U1", bedrooms: 2, bathrooms: 2, rent_amount: 1200000, payment_plan: "annual" }],
    },
    landlord.token
  );
  const propId = propRes.data.property?.id || propRes.data.id;
  const { rows: uRows } = await pool.query(`SELECT id FROM property_units WHERE property_id = $1`, [propId]);
  const unitId = uRows[0].id;

  const { rows: tenRows } = await pool.query(
    `INSERT INTO tenancies (id, property_id, unit_id, listing_id, landlord_id, tenant_id, source, status, claim_status, start_date, end_date, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $1, $3, $4, 'marketplace', 'ended', 'claimed', CURRENT_DATE - 365, CURRENT_DATE, NOW())
     RETURNING id`,
    [propId, unitId, landlord.user.id, tenant.user.id]
  );
  const tenancyId = tenRows[0].id;
  const { rows: lRows } = await pool.query(
    `INSERT INTO leases (id, tenancy_id, property_id, unit_id, tenant_id, landlord_id, start_date, end_date, rent_kobo, annual_rent_kobo, rent_amount, status, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, CURRENT_DATE - 365, CURRENT_DATE, 120000000, 120000000, 1200000, 'ended', NOW())
     RETURNING id`,
    [tenancyId, propId, unitId, tenant.user.id, landlord.user.id]
  );
  const leaseId = lRows[0].id;

  // 1. Invite & activate manager with cost_limit_kobo = 5,000,000 (50k NGN)
  const invMgr = await api(
    "POST",
    "/api/managers",
    {
      name: "Uche Okafor",
      email: manager.user.email,
      propertyIds: [propId],
      permissions: { handle_maintenance: true, decide_applications: false },
      costLimitKobo: 5000000,
      exclusive: true,
    },
    landlord.token
  );
  assert.equal(invMgr.status, 201);
  const linkId = invMgr.data.manager.id;
  await pool.query(`UPDATE manager_access SET status = 'ACTIVE'::"ManagerAccessStatus", accepted_at = NOW() WHERE id = $1`, [linkId]);

  // Exclusive manager cannot be invited by another landlord (409)
  const exclConflict = await api("POST", "/api/managers", { name: "Uche", email: manager.user.email }, otherLandlord.token);
  assert.equal(exclConflict.status, 409);

  // 2. Maintenance lifecycle: acknowledge -> assign -> cost above limit triggers approval -> landlord approves once -> manager consumes once -> internal comment hidden from tenant -> resolve
  const { rows: mrRows } = await pool.query(
    `INSERT INTO maintenance_requests (id, property_id, unit_id, tenancy_id, tenant_id, landlord_id, reported_by, title, description, status, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $4, 'Generator Fault', 'Will not start', 'new', NOW()) RETURNING id`,
    [propId, unitId, tenancyId, tenant.user.id, landlord.user.id]
  );
  const mrId = mrRows[0].id;

  const ackRes = await api("POST", `/api/maintenance/${mrId}/acknowledge`, {}, manager.token, { "X-Acting-For": landlord.user.id });
  assert.equal(ackRes.status, 200);
  assert.equal(ackRes.data.request.status, "acknowledged");
  assert.ok(ackRes.data.request.acknowledged_at);

  const assignRes = await api("POST", `/api/maintenance/${mrId}/assign`, { vendorName: "PowerFix Ltd" }, manager.token, { "X-Acting-For": landlord.user.id });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.data.request.status, "assigned");

  // Cost 8,000,000 kobo > 5,000,000 limit -> 202 approvalRequired + approval_request created!
  const costOver = await api("POST", `/api/maintenance/${mrId}/cost`, { costKobo: 8000000, note: "Alternator coil" }, manager.token, { "X-Acting-For": landlord.user.id });
  assert.equal(costOver.status, 202);
  assert.equal(costOver.data.approvalRequired, true);
  const arId = costOver.data.approvalRequest.id;

  // Landlord approves once -> manager retries cost -> 200 approved & consumed!
  const arResp = await api("POST", `/api/approval-requests/${arId}/respond`, { decision: "approved_once" }, landlord.token);
  assert.equal(arResp.status, 200);
  const costNow = await api("POST", `/api/maintenance/${mrId}/cost`, { costKobo: 8000000 }, manager.token, { "X-Acting-For": landlord.user.id });
  assert.equal(costNow.status, 200);
  assert.equal(costNow.data.request.cost_approval, "approved");

  // Internal comment HIDDEN from tenant!
  await api("POST", `/api/maintenance/${mrId}/comments`, { body: "Internal margin note", visibility: "internal" }, landlord.token);
  await api("POST", `/api/maintenance/${mrId}/comments`, { body: "Technician coming at 2pm", visibility: "tenant" }, landlord.token);
  const tMr = await api("GET", `/api/maintenance/${mrId}`, null, tenant.token);
  assert.equal(tMr.status, 200);
  assert.equal(tMr.data.comments.length, 1);
  assert.equal(tMr.data.comments[0].body, "Technician coming at 2pm");

  // Manager activity & performance (actions only, NO message text)
  const actRes = await api("GET", `/api/managers/${linkId}/activity`, null, landlord.token);
  assert.equal(actRes.status, 200);
  assert.ok(actRes.data.activity.length >= 2);
  const perfRes = await api("GET", `/api/managers/${linkId}/performance`, null, landlord.token);
  assert.equal(perfRes.status, 200);
  assert.ok(perfRes.data.totalActions >= 2);

  // 3. Private Manager-Tenant Chat Thread: landlord BLOCKED (403), until tenant calls add-landlord!
  const thrRes = await api("POST", "/api/chat/threads", { participantId: manager.user.id, type: "tenancy", propertyId: propId }, tenant.token);
  assert.equal(thrRes.status, 201);
  const threadId = thrRes.data.thread.id;

  const msgRes = await api("POST", `/api/chat/threads/${threadId}/messages`, { body: "Private question for manager" }, tenant.token);
  assert.equal(msgRes.status, 201);

  const landlordPeek = await api("GET", `/api/chat/threads/${threadId}/messages`, null, landlord.token);
  assert.equal(landlordPeek.status, 403);

  // Tenant adds landlord -> landlord can now read!
  const addLl = await api("POST", `/api/chat/threads/${threadId}/add-landlord`, { landlordId: landlord.user.id }, tenant.token);
  assert.equal(addLl.status, 200);
  const landlordNow = await api("GET", `/api/chat/threads/${threadId}/messages`, null, landlord.token);
  assert.equal(landlordNow.status, 200);
  assert.equal(landlordNow.data.messages.length, 1);

  // 4. Support Tickets: user creates ticket, admin adds internal note (in DB), user NEVER sees internal note!
  const tktRes = await api("POST", "/api/support/tickets", { subject: "Receipt question", message: "Need help downloading", urgent: false }, tenant.token);
  assert.equal(tktRes.status, 201);
  const tktId = tktRes.data.ticket.id;
  await pool.query(
    `INSERT INTO support_messages (ticket_id, user_id, author_id, sender_role, body, message, from_support, internal)
     VALUES ($1, $2, $3, 'admin', 'Internal admin triage note', 'Internal admin triage note', TRUE, TRUE)`,
    [tktId, tenant.user.id, admin.user.id]
  );
  const tktGet = await api("GET", `/api/support/tickets/${tktId}`, null, tenant.token);
  assert.equal(tktGet.status, 200);
  assert.equal(tktGet.data.messages.length, 1);
  assert.equal(tktGet.data.messages.some((m) => m.body.includes("Internal admin")), false);

  // 5. Scores visibility & Double-blind Reviews
  // Before any review, fresh user gets "New · ID Verified" (never 0)
  const freshTenant = await createAndLogin({ email: "s5.fresh@example.com", role: "tenant", firstName: "Fresh", lastName: "Tenant" });
  const freshScore = await api("GET", `/api/scores/${freshTenant.user.id}`, null, freshTenant.token);
  assert.equal(freshScore.status, 200);
  assert.equal(freshScore.data.stars, null);
  assert.equal(freshScore.data.displayLabel, "New · ID Verified");

  // Other landlord who has NO relationship with tenant CANNOT view tenant's score (403)
  const blockedScore = await api("GET", `/api/scores/${tenant.user.id}`, null, otherLandlord.token);
  assert.equal(blockedScore.status, 403);

  // Tenant submits review -> stays pending_both (hidden!)
  const r1 = await api(
    "POST",
    "/api/reviews",
    { tenancyId, ratings: { depositFairness: 5, listingAccuracy: 4 }, rating: 5, text: "Great landlord" },
    tenant.token
  );
  assert.equal(r1.status, 201);
  assert.equal(r1.data.revealed, false);
  const hiddenList = await api("GET", `/api/reviews?userId=${landlord.user.id}`, null, tenant.token);
  assert.equal(hiddenList.data.count, 0);

  // Landlord submits review -> BOTH revealed & weighted scores computed!
  const r2 = await api(
    "POST",
    "/api/reviews",
    { tenancyId, ratings: { condition: 5 }, rating: 5, wouldRentAgain: true, text: "Excellent tenant" },
    landlord.token
  );
  assert.equal(r2.status, 201);
  assert.equal(r2.data.revealed, true);

  const revealedList = await api("GET", `/api/reviews?userId=${landlord.user.id}`, null, tenant.token);
  assert.equal(revealedList.data.count, 1);

  const tScore = await api("GET", `/api/scores/${tenant.user.id}`, null, landlord.token);
  assert.equal(tScore.status, 200);
  assert.ok(Number(tScore.data.stars) >= 4.0);
  const lScore = await api("GET", `/api/scores/${landlord.user.id}`, null, tenant.token);
  assert.equal(lScore.status, 200);
  assert.ok(Number(lScore.data.stars) >= 4.0);

  // Subject replies once; second reply rejected
  const rep1 = await api("POST", `/api/reviews/${r1.data.review.id}/reply`, { reply: "Thank you!" }, landlord.token);
  assert.equal(rep1.status, 200);
  const rep2 = await api("POST", `/api/reviews/${r1.data.review.id}/reply`, { reply: "Again!" }, landlord.token);
  assert.equal(rep2.status, 404);

  // 6. Recurring services worker job
  await pool.query(
    `INSERT INTO recurring_services (property_id, landlord_id, title, category, frequency, next_due_date, paused)
     VALUES ($1, $2, 'Gen Oil Change', 'generator', 'monthly', CURRENT_DATE, FALSE)`,
    [propId, landlord.user.id]
  );
  const recJob = await runRecurringServices();
  assert.equal(recJob.ok, true);
  assert.equal(recJob.processed, 1);

  // Double-blind 14-day reveal job runs cleanly
  const revJob = await runDoubleBlindReviewReveal();
  assert.equal(revJob.ok, true);
});
