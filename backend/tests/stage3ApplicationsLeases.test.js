import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import dotenv from "dotenv";

import { TEST_PASSWORD, createTestUser, pointProcessToItDb, resetItTablesClean } from "./helpers/testFixtures.js";
import { canTransitionApplication } from "../src/services/applicationStateMachine.js";
import { amountInWordsNaira } from "../src/documents/leaseTemplate.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { setDevClock } = await import("../src/utils/clock.js");
const { runOfferExpiry, runGuarantorExpiry, runTenancyStart } = await import("../src/worker.js");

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
  return { status: res.status, data, headers: res.headers };
}

test.before(async () => {
  await resetItTablesClean(pool, runMigrations);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

async function createAndLogin(opts) {
  const user = await createTestUser(pool, opts);
  const login = await api("POST", "/api/auth/login", { email: user.email, password: TEST_PASSWORD });
  assert.equal(login.status, 200, `Login failed for ${user.email}: ${JSON.stringify(login.data)}`);
  return { user, token: login.data.token };
}

test.after(async () => {
  setDevClock(null);
  await new Promise((resolve) => server?.close(resolve));
  await pool.end();
});

test("Stage 3 Unit: Application state machine transitions & amountInWordsNaira", () => {
  assert.equal(canTransitionApplication("draft", "submitted"), true);
  assert.equal(canTransitionApplication("submitted", "under_review"), true);
  assert.equal(canTransitionApplication("under_review", "info_requested"), true);
  assert.equal(canTransitionApplication("info_requested", "under_review"), true);
  assert.equal(canTransitionApplication("under_review", "shortlisted"), true);
  assert.equal(canTransitionApplication("shortlisted", "offer_sent"), true);
  assert.equal(canTransitionApplication("offer_sent", "offer_accepted"), true);
  // Forbidden transitions
  assert.equal(canTransitionApplication("draft", "offer_sent"), false);
  assert.equal(canTransitionApplication("rejected", "offer_sent"), false);
  assert.equal(canTransitionApplication("withdrawn", "submitted"), false);
  assert.equal(canTransitionApplication("offer_expired", "offer_accepted"), false);

  assert.equal(amountInWordsNaira(35000000), "Three hundred and fifty thousand naira only");
  assert.equal(amountInWordsNaira(100000000), "One million naira only");
  assert.equal(amountInWordsNaira(15050), "One hundred and fifty naira and fifty kobo only");
});

test("Stage 3 API: Viewings, full application state machine, guarantor, lease revise/diff/sign/PDF/verify, tenancy & expiry jobs", async () => {
  const landlord = await createAndLogin({
    email: "s3.landlord@example.com",
    role: "landlord",
    firstName: "Adebayo",
    lastName: "Okafor",
  });
  const otherLandlord = await createAndLogin({
    email: "s3.otherlandlord@example.com",
    role: "landlord",
    firstName: "Chidi",
    lastName: "Bello",
  });
  const tenant = await createAndLogin({
    email: "s3.tenant@example.com",
    role: "tenant",
    firstName: "Funke",
    lastName: "Balogun",
  });
  const tenant2 = await createAndLogin({
    email: "s3.tenant2@example.com",
    role: "tenant",
    firstName: "Emeka",
    lastName: "Nwosu",
  });

  // Accept fee disclosure for landlord
  await api("POST", "/api/fees/disclosure/accept", { accepted: true }, landlord.token);
  await api("POST", "/api/fees/disclosure/accept", { accepted: true }, otherLandlord.token);

  // Create property + unit
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Lekki Palms Court",
      description: "Spacious 2-bedroom apartment in Lekki Phase 1",
      address_line1: "22 Admiralty Way",
      city: "Lagos",
      state: "Lagos",
      lga: "Eti-Osa",
      area: "Lekki Phase 1",
      property_type: "apartment",
      rent_amount: 1000000,
      units: [
        {
          unit_name: "Flat 2A",
          bedrooms: 2,
          bathrooms: 2,
          rent_amount: 1000000,
          payment_plan: "annual",
          service_charge_kobo: 15000000,
          caution_deposit_kobo: 20000000,
        },
      ],
    },
    landlord.token
  );
  assert.equal(propRes.status, 201);
  const propId = propRes.data.property?.id || propRes.data.id;
  const { rows: unitRows } = await pool.query(`SELECT id FROM property_units WHERE property_id = $1`, [propId]);
  const unitId = unitRows[0].id;

  // 1. Viewing request + confirm (schedules 24h & 2h reminders)
  const slot1 = new Date(Date.now() + 72 * 3600000).toISOString();
  const viewRes = await api("POST", `/api/listings/${propId}/viewings`, { proposedSlots: [slot1], unitId }, tenant.token);
  assert.equal(viewRes.status, 201);
  const viewingId = viewRes.data.viewing.id;

  // IDOR: other landlord cannot confirm
  const idorView = await api("PATCH", `/api/viewings/${viewingId}`, { action: "confirm" }, otherLandlord.token);
  assert.equal(idorView.status, 404);

  const confirmView = await api("PATCH", `/api/viewings/${viewingId}`, { action: "confirm", confirmedSlot: slot1 }, landlord.token);
  assert.equal(confirmView.status, 200);
  assert.equal(confirmView.data.viewing.status, "confirmed");

  // 2. Application draft -> patch -> submit -> forbidden direct approve? Wait: submitted -> under_review on first landlord GET
  const draftRes = await api(
    "POST",
    "/api/applications",
    {
      listingId: propId,
      unitId,
      asDraft: true,
      form: { occupation: "Engineer", monthlyIncome: 500000 },
      guarantorName: "Chief Tunde Balogun",
      guarantorEmail: "guarantor.s3@example.com",
    },
    tenant.token
  );
  assert.equal(draftRes.status, 201);
  assert.equal(draftRes.data.application.status, "draft");
  const appId = draftRes.data.application.id;

  const patchDraft = await api("PATCH", `/api/applications/${appId}`, { form: { employer: "Paystack" } }, tenant.token);
  assert.equal(patchDraft.status, 200);

  // Forbidden: landlord cannot approve a draft before submission
  const badApprove = await api("POST", `/api/applications/${appId}/approve`, {}, landlord.token);
  assert.equal(badApprove.status, 409);

  // Submit draft -> submitted + chat thread opened
  const subRes = await api("POST", `/api/applications/${appId}/submit`, {}, tenant.token);
  assert.equal(subRes.status, 200);
  assert.equal(subRes.data.application.status, "submitted");

  // Duplicate active application on same unit blocked (409)
  const dupApp = await api("POST", "/api/applications", { listingId: propId, unitId, asDraft: true }, tenant.token);
  assert.equal(dupApp.status, 409);

  // First landlord open sets status to under_review ONCE
  const open1 = await api("GET", `/api/applications/${appId}`, null, landlord.token);
  assert.equal(open1.status, 200);
  assert.equal(open1.data.application.status, "under_review");
  assert.ok(open1.data.application.under_review_at);

  // Add internal note -> visible to landlord, HIDDEN from tenant!
  const noteRes = await api("POST", `/api/applications/${appId}/notes`, { body: "Strong income docs" }, landlord.token);
  assert.equal(noteRes.status, 201);
  const tenantGet = await api("GET", `/api/applications/${appId}`, null, tenant.token);
  assert.equal(tenantGet.status, 200);
  assert.equal(tenantGet.data.notes, undefined);

  // Info request -> info_requested -> tenant responds -> under_review
  const irRes = await api("POST", `/api/applications/${appId}/info-request`, { checklist: ["Recent payslip"], message: "Upload payslip" }, landlord.token);
  assert.equal(irRes.status, 201);
  assert.equal(irRes.data.application.status, "info_requested");

  const respRes = await api("POST", `/api/applications/${appId}/info-response`, { response: "Attached payslip details" }, tenant.token);
  assert.equal(respRes.status, 200);
  assert.equal(respRes.data.application.status, "under_review");

  // Shortlist (tenant is NOT notified)
  const beforeShortlistNotifs = await pool.query(`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1`, [tenant.user.id]);
  const slRes = await api("POST", `/api/applications/${appId}/shortlist`, {}, landlord.token);
  assert.equal(slRes.status, 200);
  assert.equal(slRes.data.application.status, "shortlisted");
  const afterShortlistNotifs = await pool.query(`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1`, [tenant.user.id]);
  assert.equal(afterShortlistNotifs.rows[0].n, beforeShortlistNotifs.rows[0].n);

  // Guarantor request + public confirm
  const gReq = await api("POST", `/api/applications/${appId}/guarantor/request`, {}, landlord.token);
  assert.equal(gReq.status, 201);
  assert.ok(gReq.data.devToken);
  const gGet = await api("GET", `/api/guarantor/${gReq.data.devToken}`);
  assert.equal(gGet.status, 200);
  const gConf = await api("POST", `/api/guarantor/${gReq.data.devToken}/confirm`, {
    identityRef: "NIN-LAST4-9999",
    consent: true,
    signatureName: "Chief Tunde Balogun",
  });
  assert.equal(gConf.status, 200);
  assert.equal(gConf.data.guarantorRequest.status, "confirmed");

  // Compare endpoint
  const cmpRes = await api("GET", `/api/applications/compare?ids=${appId}`, null, landlord.token);
  assert.equal(cmpRes.status, 200);
  assert.equal(cmpRes.data.applications.length, 1);

  // Approve -> offer_sent (72h) + draft lease v1 + 2 scheduled offer reminders
  const apprRes = await api("POST", `/api/applications/${appId}/approve`, {}, landlord.token);
  assert.equal(apprRes.status, 200);
  assert.equal(apprRes.data.application.status, "offer_sent");
  assert.ok(apprRes.data.lease?.id);
  assert.ok(apprRes.data.lease.agreement_number.startsWith("LDL-TA-"));
  const leaseId = apprRes.data.lease.id;
  const verifyCode = apprRes.data.lease.verification_code;

  const { rows: schedRows } = await pool.query(
    `SELECT type FROM scheduled_jobs WHERE entity_id = $1 AND type LIKE 'offer_reminder_%'`,
    [appId]
  );
  assert.equal(schedRows.length, 2);

  // Offer extend allowed ONCE (+24h); second attempt -> 409
  const ext1 = await api("POST", `/api/applications/${appId}/offer/extend`, {}, landlord.token);
  assert.equal(ext1.status, 200);
  assert.equal(ext1.data.application.offer_extended, true);
  const ext2 = await api("POST", `/api/applications/${appId}/offer/extend`, {}, landlord.token);
  assert.equal(ext2.status, 409);

  // Tenant accepts offer -> lease auto-sent & pending tenancy created
  const accRes = await api("POST", `/api/applications/${appId}/offer/accept`, {}, tenant.token);
  assert.equal(accRes.status, 200);
  assert.equal(accRes.data.application.status, "lease_in_progress");
  assert.equal(accRes.data.lease.status, "sent");
  assert.equal(accRes.data.tenancy.status, "pending");
  const tenancyId = accRes.data.tenancy.id;

  // 3. Lease change request -> disallowed field rejected -> allowed field revision -> diff -> PDF check
  const crRes = await api(
    "POST",
    `/api/leases/${leaseId}/change-requests`,
    { clauseId: "clause_11", comment: "Allow one small indoor cat" },
    tenant.token
  );
  assert.equal(crRes.status, 201);
  assert.equal(crRes.data.lease.status, "changes_requested");

  // Disallowed field in revise -> 400
  const badRev = await api("POST", `/api/leases/${leaseId}/revise`, { annualRentKobo: 50000000 }, landlord.token);
  assert.equal(badRev.status, 400);

  // Allowed fields -> v2 created with diff
  const okRev = await api(
    "POST",
    `/api/leases/${leaseId}/revise`,
    { specialConditions: "One small indoor cat permitted.", noticePeriodDays: 60 },
    landlord.token
  );
  assert.equal(okRev.status, 200);
  assert.equal(okRev.data.lease.status, "revised");
  assert.equal(okRev.data.version.version_no, 2);
  assert.ok(okRev.data.diff.length >= 2);

  const diffRes = await api("GET", `/api/leases/${leaseId}/diff?from=1&to=2`, null, tenant.token);
  assert.equal(diffRes.status, 200);
  assert.ok(diffRes.data.changes.some((c) => c.field === "noticePeriodDays"));

  // Draft PDF download & verify it starts with %PDF and has DRAFT watermark
  const draftPdfMeta = await api("GET", `/api/leases/${leaseId}/pdf`, null, tenant.token);
  assert.equal(draftPdfMeta.status, 200);
  assert.equal(draftPdfMeta.data.isExecuted, false);
  const draftPdfResp = await fetch(`${baseUrl}${draftPdfMeta.data.signedUrl}`);
  assert.equal(draftPdfResp.status, 200);
  const draftPdfBuf = Buffer.from(await draftPdfResp.arrayBuffer());
  assert.equal(draftPdfBuf.subarray(0, 4).toString("ascii"), "%PDF");
  assert.ok(draftPdfBuf.toString("latin1").includes("(DRAFT) Tj"));

  // 4. Signing order: landlord CANNOT countersign before tenant!
  const earlyLandlordSign = await api(
    "POST",
    `/api/leases/${leaseId}/sign`,
    { typedName: "Adebayo Okafor", declarationAccepted: true, otpCode: "123456" },
    landlord.token
  );
  assert.equal(earlyLandlordSign.status, 409);

  // Tenant signs first
  const tenantSign = await api(
    "POST",
    `/api/leases/${leaseId}/sign`,
    { typedName: "Funke Balogun", declarationAccepted: true, otpCode: "123456" },
    tenant.token
  );
  assert.equal(tenantSign.status, 200);
  assert.equal(tenantSign.data.lease.status, "signed_by_tenant");

  // Landlord countersigns -> locks lease, renders executed.pdf (NO DRAFT watermark), stores SHA-256, creates move-in invoice!
  const landlordSign = await api(
    "POST",
    `/api/leases/${leaseId}/sign`,
    { typedName: "Adebayo Okafor", declarationAccepted: true, otpCode: "654321" },
    landlord.token
  );
  assert.equal(landlordSign.status, 200);
  assert.equal(landlordSign.data.lease.status, "fully_signed");
  assert.ok(landlordSign.data.lease.locked_at);
  assert.ok(landlordSign.data.executedSha256);
  assert.ok(landlordSign.data.invoice?.id);
  // Move-in invoice = rent (1,000,000) + SC (150,000) + deposit (200,000) = 1,350,000 NGN = 135,000,000 kobo
  assert.equal(Number(landlordSign.data.invoice.amount_kobo), 135000000);

  // Verify executed PDF SHA-256 matches DB & has NO DRAFT watermark
  const execPdfMeta = await api("GET", `/api/leases/${leaseId}/pdf`, null, tenant.token);
  assert.equal(execPdfMeta.status, 200);
  assert.equal(execPdfMeta.data.isExecuted, true);
  const execPdfResp = await fetch(`${baseUrl}${execPdfMeta.data.signedUrl}`);
  assert.equal(execPdfResp.status, 200);
  const execPdfBuf = Buffer.from(await execPdfResp.arrayBuffer());
  assert.equal(crypto.createHash("sha256").update(execPdfBuf).digest("hex"), landlordSign.data.executedSha256);
  assert.equal(execPdfBuf.toString("latin1").includes("(DRAFT) Tj"), false);

  // Locked lease refuses revise
  const revAfterLock = await api("POST", `/api/leases/${leaseId}/revise`, { houseRules: "Updated" }, landlord.token);
  assert.equal(revAfterLock.status, 409);

  // Public agreement verification (no PII!)
  const pubVerify = await api("GET", `/api/verify/agreement/${verifyCode}`);
  assert.equal(pubVerify.status, 200);
  assert.equal(pubVerify.data.valid, true);
  assert.equal(pubVerify.data.agreementNumber, apprRes.data.lease.agreement_number);
  assert.equal(pubVerify.data.propertyName, "Lekki Palms Court");
  assert.equal(pubVerify.data.tenantName, undefined);
  assert.equal(pubVerify.data.landlordEmail, undefined);

  // Addendum proposed & signed by both -> executed with PDF
  const addRes = await api("POST", `/api/leases/${leaseId}/addenda`, { title: "Parking Bay", content: "Bay #3 assigned." }, landlord.token);
  assert.equal(addRes.status, 201);
  const aid = addRes.data.addendum.id;
  await api("POST", `/api/leases/${leaseId}/addenda/${aid}/sign`, { typedName: "Adebayo Okafor" }, landlord.token);
  const addSign2 = await api("POST", `/api/leases/${leaseId}/addenda/${aid}/sign`, { typedName: "Funke Balogun" }, tenant.token);
  assert.equal(addSign2.status, 200);
  assert.equal(addSign2.data.addendum.status, "executed");
  assert.ok(addSign2.data.addendum.pdf_file_id);

  // Checklist & Inspection & Tenancy Start job (closes competing applicant)
  const app2 = await api("POST", "/api/applications", { listingId: propId, unitId, asDraft: true }, tenant2.token);
  await api("POST", `/api/applications/${app2.data.application.id}/submit`, {}, tenant2.token);

  await api("PUT", `/api/tenancies/${tenancyId}/checklist`, { items: [{ room: "Living", condition: "Good" }] }, landlord.token);
  await api("POST", `/api/tenancies/${tenancyId}/checklist/confirm`, {}, landlord.token);
  const chkConf = await api("POST", `/api/tenancies/${tenancyId}/checklist/confirm`, {}, tenant.token);
  assert.ok(chkConf.data.checklist.tenant_confirmed_at && chkConf.data.checklist.landlord_confirmed_at);

  const inspRes = await api("POST", `/api/tenancies/${tenancyId}/inspections`, { type: "move_in", data: { meter: 120 } }, landlord.token);
  assert.equal(inspRes.status, 201);

  // Spec 7.9: tenancy must NOT activate before start_date or without confirmed move-in payment
  await pool.query(`UPDATE tenancies SET status = 'ready', start_date = (CURRENT_DATE + INTERVAL '3 days')::date WHERE id = $1`, [tenancyId]);
  const earlyJob = await runTenancyStart();
  assert.equal(earlyJob.ok, true);
  assert.equal(earlyJob.processed, 0);

  await pool.query(`UPDATE tenancies SET status = 'ready', start_date = CURRENT_DATE WHERE id = $1`, [tenancyId]);
  const unpaidJob = await runTenancyStart();
  assert.equal(unpaidJob.ok, true);
  assert.equal(unpaidJob.processed, 0);

  // Confirm move-in invoice payment -> runTenancyStart activates tenancy & closes tenant2 application!
  await pool.query(`UPDATE rent_invoices SET status = 'paid', paid_amount_kobo = amount_kobo, paid_at = NOW() WHERE lease_id = $1`, [leaseId]);
  const startJob = await runTenancyStart();
  assert.equal(startJob.ok, true);
  assert.equal(startJob.processed, 1);

  const { rows: tAfter } = await pool.query(`SELECT status FROM tenancies WHERE id = $1`, [tenancyId]);
  assert.equal(tAfter[0].status, "active");
  const { rows: app2After } = await pool.query(`SELECT status FROM property_applications WHERE id = $1`, [app2.data.application.id]);
  assert.equal(app2After[0].status, "closed_unit_let");

  // Add an unpaid renewal invoice so ending tenancy is still blocked unless waived
  await pool.query(
    `INSERT INTO rent_invoices (id, lease_id, tenancy_id, property_id, tenant_id, landlord_id, invoice_number, invoice_type, amount_kobo, amount, due_date, status)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 'INV-TEST-END-GUARD', 'rent', 100000, 1000, CURRENT_DATE, 'pending')`,
    [leaseId, tenancyId, propRes.data.property?.id || propRes.data.id, tenant.user.id, landlord.user.id]
  );

  // Ending tenancy blocked while unpaid move-in invoice exists, succeeds with waiveUnpaid + waiveReason
  const blockEnd = await api("POST", `/api/tenancies/${tenancyId}/end`, { reason: "Early end" }, landlord.token);
  assert.equal(blockEnd.status, 409);
  const okEnd = await api(
    "POST",
    `/api/tenancies/${tenancyId}/end`,
    { reason: "Mutual agreement", waiveUnpaid: true, waiveReason: "Settled via mutual cancellation" },
    landlord.token
  );
  assert.equal(okEnd.status, 200);
  assert.equal(okEnd.data.tenancy.status, "ended");

  // Deposit settlement blocked until both tenant and landlord reviews are submitted
  const depBlocked = await api(
    "POST",
    `/api/tenancies/${tenancyId}/deposit-settlement`,
    { deductions: [{ description: "Broken lock", amountKobo: 2500000 }], note: "Fair wear excepted" },
    landlord.token
  );
  assert.equal(depBlocked.status, 409);

  const tRevRes = await api(
    "POST",
    "/api/reviews",
    {
      tenancyId,
      ratings: { maintenance_responsiveness: 5, deposit_fairness: 5, listing_accuracy: 5, overall: 5 },
      text: "Great landlord, fast responses.",
      wouldRentAgain: true,
    },
    tenant.token
  );
  assert.equal(tRevRes.status, 201);

  const lRevRes = await api(
    "POST",
    "/api/reviews",
    {
      tenancyId,
      ratings: { payment_reliability: 5, property_condition: 4, communication: 5, overall: 5 },
      text: "Clean handover.",
      wouldRentAgain: true,
    },
    landlord.token
  );
  assert.equal(lRevRes.status, 201);
  assert.equal(lRevRes.data.revealed, true);

  // Deposit settlement succeeds once both reviews are submitted
  const depRes = await api(
    "POST",
    `/api/tenancies/${tenancyId}/deposit-settlement`,
    { deductions: [{ description: "Broken lock", amountKobo: 2500000 }], note: "Fair wear excepted" },
    landlord.token
  );
  assert.equal(depRes.status, 200);
  assert.equal(Number(depRes.data.depositSettlement.returned_kobo), 17500000);

  // Expiry jobs (offer expiry + guarantor expiry) via dev clock hook
  const app3 = await api("POST", "/api/applications", { listingId: propId, unitId, asDraft: true }, tenant2.token);
  const app3Id = app3.data.application.id;
  await api("POST", `/api/applications/${app3Id}/submit`, {}, tenant2.token);
  await api("GET", `/api/applications/${app3Id}`, null, landlord.token);
  await api("POST", `/api/applications/${app3Id}/guarantor/request`, { name: "G Exp", email: "gexp@example.com" }, landlord.token);
  await api("POST", `/api/applications/${app3Id}/approve`, {}, landlord.token);

  // Advance clock +6 days -> both offer (72h) and guarantor (5d) expire idempotently!
  setDevClock(new Date(Date.now() + 6 * 86400000).toISOString());
  const oe1 = await runOfferExpiry();
  const oe2 = await runOfferExpiry();
  assert.equal(oe1.processed, 1);
  assert.equal(oe2.processed, 0);

  const ge1 = await runGuarantorExpiry();
  const ge2 = await runGuarantorExpiry();
  assert.equal(ge1.processed, 1);
  assert.equal(ge2.processed, 0);

  // Timeline check (append-only verified)
  const tl = await api("GET", `/api/applications/${appId}/timeline`, null, landlord.token);
  assert.equal(tl.status, 200);
  assert.ok(tl.data.events.length >= 6);
});
