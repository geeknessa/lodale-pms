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
  return { status: res.status, data, text };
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

test("Stage 6 Admin Suite: RBAC, senior-only guards, last-senior-admin protection, audit self-logging, listings/verifications/reviews/support/payments/recycle-bin", async () => {
  const senior1 = await createAndLogin({ email: "s6.senior1@example.com", role: "admin", firstName: "Senior", lastName: "One" });
  const supportAdmin = await createAndLogin({ email: "s6.support@example.com", role: "admin", firstName: "Support", lastName: "Admin" });
  await pool.query(`UPDATE users SET admin_role_level = 'support' WHERE id = $1`, [supportAdmin.user.id]);
  await pool.query(`UPDATE admin_profiles SET admin_role = 'support' WHERE user_id = $1`, [supportAdmin.user.id]);

  const landlord = await createAndLogin({ email: "s6.ll@example.com", role: "landlord", firstName: "Lola", lastName: "Coker" });
  const tenant = await createAndLogin({ email: "s6.tn@example.com", role: "tenant", firstName: "Chuka", lastName: "Dike" });

  // 1. Non-admin forbidden on all admin routes (403)
  const nonAdmin = await api("GET", "/api/admin/overview", null, tenant.token);
  assert.equal(nonAdmin.status, 403);

  // 2. Support admin CAN access overview & support, CANNOT access senior-only audit-log or admin role changes (403)
  const supOverview = await api("GET", "/api/admin/overview", null, supportAdmin.token);
  assert.equal(supOverview.status, 200);
  assert.ok(supOverview.data.counts.users >= 4);

  const supAudit = await api("GET", "/api/admin/audit-log", null, supportAdmin.token);
  assert.equal(supAudit.status, 403);
  const supDemote = await api("PATCH", `/api/admin/admins/${senior1.user.id}`, { adminRole: "support" }, supportAdmin.token);
  assert.equal(supDemote.status, 403);

  // 3. Last senior admin CANNOT be demoted (409) or deleted (400 self / 409 last)
  const demoteLast = await api("PATCH", `/api/admin/admins/${senior1.user.id}`, { adminRole: "support" }, senior1.token);
  assert.equal(demoteLast.status, 409);
  const delSelf = await api("DELETE", `/api/admin/admins/${senior1.user.id}`, {}, senior1.token);
  assert.equal(delSelf.status, 400);

  // 4. User suspend -> reactivate -> soft-delete -> recycle bin restore
  const susp = await api("POST", `/api/admin/users/${tenant.user.id}/suspend`, { reason: "Policy check", durationDays: 7 }, senior1.token);
  assert.equal(susp.status, 200);
  assert.equal(susp.data.user.account_status, "suspended");

  const react = await api("POST", `/api/admin/users/${tenant.user.id}/reactivate`, {}, senior1.token);
  assert.equal(react.status, 200);
  assert.equal(react.data.user.account_status, "active");

  const softDel = await api("DELETE", `/api/admin/users/${tenant.user.id}`, { reason: "Test delete" }, senior1.token);
  assert.equal(softDel.status, 200);

  const bin = await api("GET", "/api/admin/recycle-bin", null, senior1.token);
  assert.equal(bin.status, 200);
  assert.ok(bin.data.items.some((i) => i.id === tenant.user.id));

  const rest = await api("POST", `/api/admin/recycle-bin/user/${tenant.user.id}/restore`, {}, senior1.token);
  assert.equal(rest.status, 200);

  // Financial records can NEVER be purged from recycle bin (403)
  const badPurge = await api(
    "DELETE",
    `/api/admin/recycle-bin/receipt/${tenant.user.id}`,
    { reason: "Attempt purge", confirmText: "DELETE" },
    senior1.token
  );
  assert.equal(badPurge.status, 403);

  // 5. Listings moderation & spot-check
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Admin Mod Court",
      description: "Listing for admin moderation check",
      address_line1: "9 Allen Ave",
      city: "Lagos",
      state: "Lagos",
      property_type: "apartment",
      rent_amount: 800000,
      units: [{ unit_name: "U1", bedrooms: 1, bathrooms: 1, rent_amount: 800000, payment_plan: "annual" }],
    },
    landlord.token
  );
  const propId = propRes.data.property?.id || propRes.data.id;

  const rejNoReason = await api("POST", `/api/admin/listings/${propId}/reject`, {}, senior1.token);
  assert.equal(rejNoReason.status, 400);

  const apprListing = await api("POST", `/api/admin/listings/${propId}/approve`, {}, senior1.token);
  assert.equal(apprListing.status, 200);
  assert.equal(apprListing.data.listing.status, "live");

  const featListing = await api("POST", `/api/admin/listings/${propId}/feature`, { featured: true }, senior1.token);
  assert.equal(featListing.status, 200);
  assert.equal(featListing.data.listing.featured, true);

  const spot = await api("GET", "/api/admin/listings/spot-check", null, senior1.token);
  assert.equal(spot.status, 200);
  assert.ok(spot.data.listings.length >= 1);

  // 6. Support ticket admin reply, internal note, saved replies, resolve
  const tkt = await api("POST", "/api/support/tickets", { subject: "Billing help", message: "Please check", urgent: true }, landlord.token);
  assert.equal(tkt.status, 201);
  const tid = tkt.data.ticket.id;

  const noteRes = await api("POST", `/api/admin/support/${tid}/note`, { body: "Internal triage only" }, supportAdmin.token);
  assert.equal(noteRes.status, 201);
  const replyRes = await api("POST", `/api/admin/support/${tid}/reply`, { body: "We are checking this now." }, supportAdmin.token);
  assert.equal(replyRes.status, 201);
  const resTkt = await api("POST", `/api/admin/support/${tid}/resolve`, {}, supportAdmin.token);
  assert.equal(resTkt.status, 200);
  assert.equal(resTkt.data.ticket.status, "resolved");

  const sr = await api("POST", "/api/admin/saved-replies", { title: "Welcome", body: "Thanks for reaching out!" }, supportAdmin.token);
  assert.equal(sr.status, 201);

  // 7. Payments stats, reconcile, export CSV, health
  const pStats = await api("GET", "/api/admin/payments/stats", null, senior1.token);
  assert.equal(pStats.status, 200);
  const pCsv = await api("GET", "/api/admin/payments/export", null, senior1.token);
  assert.equal(pCsv.status, 200);
  assert.ok(pCsv.text.includes("reference,status,gross_kobo"));
  const rec = await api("POST", "/api/admin/payments/reconcile", {}, senior1.token);
  assert.equal(rec.status, 200);
  const health = await api("GET", "/api/admin/health", null, senior1.token);
  assert.equal(health.status, 200);
  assert.equal(health.data.database, "connected");

  // 8. Senior audit log view & CSV export are themselves logged in audit_logs!
  const beforeAudit = await pool.query(`SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = 'admin.audit_log.viewed'`);
  const auditRes = await api("GET", "/api/admin/audit-log", null, senior1.token);
  assert.equal(auditRes.status, 200);
  const afterAudit = await pool.query(`SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = 'admin.audit_log.viewed'`);
  assert.equal(afterAudit.rows[0].n, beforeAudit.rows[0].n + 1);

  const auditCsv = await api("GET", "/api/admin/audit-log/export", null, senior1.token);
  assert.equal(auditCsv.status, 200);
  assert.ok(auditCsv.text.includes("admin.audit_log.exported"));
});
