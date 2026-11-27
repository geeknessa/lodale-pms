import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { pointProcessToItDb, resetItTablesClean } from "./helpers/testFixtures.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { runTenancyStart } = await import("../src/worker.js");
const { setDevClock } = await import("../src/utils/clock.js");

let server;
let baseUrl;

async function api(method, path, body, token, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function registerUser({ email, role, nin, phone }) {
  const look = await api("POST", "/api/identity/nin-lookup", { nin, consent: true, over18: true });
  assert.equal(look.status, 200);
  const reg = await api("POST", "/api/auth/register", {
    email,
    password: "Password123!",
    phone,
    role,
    primary_role: role,
    identityToken: look.data.identityToken,
    consent: true,
    over18: true,
  });
  assert.equal(reg.status, 201);
  if (role === "landlord") {
    await api("POST", "/api/fees/disclosure/accept", { accepted: true }, reg.data.token);
  }
  return reg.data;
}

test.before(async () => {
  await runMigrations(pool);
  await resetItTablesClean(pool);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  setDevClock(null);
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("Tenancy start job activates on start date & cross-role notifications correlate across Tenant, Landlord, and Manager", async () => {
  const landlord = await registerUser({ email: "ld.sync@example.com", role: "landlord", nin: "12345678901", phone: "08031000001" });
  const landlordB = await registerUser({ email: "ldb.sync@example.com", role: "landlord", nin: "33333333333", phone: "08031000004" });
  const manager = await registerUser({ email: "mgr.sync@example.com", role: "manager", nin: "44444444444", phone: "08031000002" });
  const tenant = await registerUser({ email: "ten.sync@example.com", role: "tenant", nin: "22222222222", phone: "08031000003" });

  // Create & approve property for Landlord A
  const propRes = await api(
    "POST",
    "/api/properties",
    {
      title: "Palm City",
      property_type: "single_house",
      address: "123 Ralph Shodiende Street",
      city: "Abuja",
      state: "FCT",
      bedrooms: 3,
      bathrooms: 4,
      rent_amount: 2500000,
      ownership_doc: "Deed.pdf",
      ownership_doc_type: "Deed of Assignment",
      cover_image: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2",
      images: ["https://images.unsplash.com/photo-1560448204-e02f11c3d0e2"],
      units: [{ unit_name: "Main Unit", bedrooms: 3, bathrooms: 4, rent_amount: 2500000, rent_period: "annual" }],
    },
    landlord.token
  );
  const propertyId = propRes.data?.property?.id || propRes.data?.id;
  await pool.query(`UPDATE properties SET status = 'approved' WHERE id = $1`, [propertyId]);
  const { rows: unitRows } = await pool.query(`SELECT id FROM property_units WHERE property_id = $1`, [propertyId]);
  const unitId = unitRows[0].id;

  // Assign active manager to Landlord A (with maintenance, finance, and lease permissions)
  await pool.query(
    `INSERT INTO manager_access (landlord_id, manager_user_id, invited_email, status, property_ids, permissions, accepted_at, updated_at)
     VALUES ($1, $2, $3, 'ACTIVE'::"ManagerAccessStatus", ARRAY[$4::uuid], $5::jsonb, NOW(), NOW())`,
    [
      landlord.user.id,
      manager.user.id,
      manager.user.email,
      propertyId,
      JSON.stringify({ manage_maintenance: true, view_financials: true, sign_leases: true, view_leases: true }),
    ]
  );

  // Set clock to 22 Nov 2026, lease start date = 25 Nov 2026
  setDevClock("2026-11-22T10:00:00+01:00");

  const appRes = await api(
    "POST",
    "/api/applications",
    {
      listingId: propertyId,
      unitId,
      desiredMoveInDate: "2026-11-25",
      employmentStatus: "Employed",
      monthlyIncomeNaira: 900000,
    },
    tenant.token
  );
  const appId = appRes.data.application.id;
  await api("POST", `/api/applications/${appId}/submit`, {}, tenant.token);
  await api("POST", `/api/applications/${appId}/under-review`, {}, landlord.token);
  await api("POST", `/api/applications/${appId}/approve`, {}, landlord.token);
  const accRes = await api("POST", `/api/applications/${appId}/offer/accept`, {}, tenant.token);
  const leaseId = accRes.data.lease.id;
  const tenancyId = accRes.data.lease.tenancy_id;

  // Ensure start_date is 2026-11-25
  await pool.query(`UPDATE leases SET start_date = '2026-11-25', end_date = '2027-11-25' WHERE id = $1`, [leaseId]);
  await pool.query(`UPDATE tenancies SET start_date = '2026-11-25', end_date = '2027-11-25' WHERE id = $1`, [tenancyId]);

  await api("POST", `/api/leases/${leaseId}/sign`, { typedName: "Funke Okafor", declarationAccepted: true, otpCode: "123456" }, tenant.token);
  await api("POST", `/api/leases/${leaseId}/sign`, { typedName: "Emeka Nwosu", declarationAccepted: true, otpCode: "123456" }, landlord.token);

  // Simulate confirmed move-in payment on 22 Nov 2026 -> status MUST stay 'ready' before 25 Nov 2026
  const { rows: invRows } = await pool.query(`SELECT * FROM rent_invoices WHERE lease_id = $1`, [leaseId]);
  const inv = invRows[0];
  const initPay = await api("POST", "/api/payments/initialize", { invoiceIds: [inv.id] }, tenant.token);
  const secret = process.env.PAYSTACK_SECRET_KEY || "dev-paystack-secret";
  const payloadStr = JSON.stringify({
    event: "charge.success",
    data: { reference: initPay.data.reference, amount: initPay.data.amountKobo, currency: "NGN", channel: "card", id: 8812345 },
  });
  const sig = crypto.createHmac("sha512", secret).update(payloadStr).digest("hex");
  await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": sig },
    body: payloadStr,
  });

  // Manager received payment_received notification with /dashboard/manager/... link
  const mgrNotifsA = await api("GET", "/api/notifications", null, manager.token, { "X-Acting-For": landlord.user.id });
  assert.ok(mgrNotifsA.data.notifications.some((n) => n.type === "payment_received" && n.link.startsWith("/dashboard/manager/")));
  // When acting for Landlord B, manager sees 0 notifications from Landlord A
  const mgrNotifsB = await api("GET", "/api/notifications", null, manager.token, { "X-Acting-For": landlordB.user.id });
  assert.equal(mgrNotifsB.data.notifications.filter((n) => n.type === "payment_received").length, 0);

  // Before 25 Nov 2026: runTenancyStart keeps tenancy in 'ready'
  await runTenancyStart();
  const beforeStart = await api("GET", `/api/tenancies/${tenancyId}`, null, tenant.token);
  assert.equal(beforeStart.data.tenancy.status, "ready");

  // Advance clock to 25 Nov 2026 -> runTenancyStart activates BOTH tenancy and lease and notifies all 3 roles!
  setDevClock("2026-11-25T09:00:00+01:00");
  const activatedRes = await runTenancyStart();
  assert.ok(activatedRes.processed >= 1);

  const onStart = await api("GET", `/api/tenancies/${tenancyId}`, null, tenant.token);
  assert.equal(onStart.data.tenancy.status, "active");
  assert.equal(onStart.data.leases[0].status, "active");

  // Maintenance back-and-forth correlation: Tenant submits -> both Landlord & Manager get action count = 1 -> Manager acknowledges -> Landlord action count drops to 0 & Tenant gets update!
  const maintCreate = await api(
    "POST",
    "/api/maintenance",
    { propertyId, title: "Leaking tap", description: "Kitchen sink dripping", priority: "medium" },
    tenant.token
  );
  assert.equal(maintCreate.status, 201);
  const maintId = maintCreate.data.id;

  const ldBeforeMaint = await api("GET", "/api/notifications", null, landlord.token);
  const mgrBeforeMaint = await api("GET", "/api/notifications", null, manager.token, { "X-Acting-For": landlord.user.id });
  assert.ok(ldBeforeMaint.data.counts.maintenance >= 1);
  assert.ok(mgrBeforeMaint.data.counts.maintenance >= 1);

  // Manager updates status to in_progress -> clears action badge for BOTH manager and landlord, and notifies tenant
  const maintUpd = await api(
    "PATCH",
    `/api/maintenance/${maintId}`,
    { status: "in_progress", notes: "Plumber scheduled" },
    manager.token,
    { "X-Acting-For": landlord.user.id }
  );
  assert.equal(maintUpd.status, 200);

  const ldAfterMaint = await api("GET", "/api/notifications", null, landlord.token);
  const tenAfterMaint = await api("GET", "/api/notifications", null, tenant.token);
  assert.equal(ldAfterMaint.data.counts.maintenance, 0);
  assert.ok(tenAfterMaint.data.notifications.some((n) => n.type === "maintenance_update" && n.link === "/dashboard/tenant/maintenance"));
});
