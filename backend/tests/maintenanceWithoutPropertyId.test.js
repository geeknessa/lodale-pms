import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import dotenv from "dotenv";
import { createTestUser, pointProcessToItDb, resetItTablesClean, TEST_PASSWORD } from "./helpers/testFixtures.js";

dotenv.config({ path: path.resolve("backend/.env") });
process.env.NODE_ENV = "test";
pointProcessToItDb();

const { default: app } = await import("../src/server.js");
const { pool } = await import("../src/db/db.js");
const { runMigrations } = await import("../src/db/migrate.js");

async function loginAndToken(baseUrl, email, password = TEST_PASSWORD) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.token;
}

test("tenant can submit maintenance request without explicit propertyId and with attachments", async () => {
  await resetItTablesClean(pool, runMigrations);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const landlord = await createTestUser(pool, {
      role: "landlord",
      email: "ll-maint@example.com",
      firstName: "Emeka",
      lastName: "Nwosu",
    });
    const tenant = await createTestUser(pool, {
      role: "tenant",
      email: "ten-maint@example.com",
      firstName: "Funke",
      lastName: "Okafor",
    });

    const propRes = await pool.query(
      `INSERT INTO properties (landlord_id, title, slug, property_type, address_line1, city, state, bedrooms, bathrooms, rent_amount, rent_amount_kobo, status)
       VALUES ($1, 'Palm City', 'palm-city-maint', 'single_house', '123 Ralph Shodiende Street', 'Central Business District', 'FCT - Abuja', 3, 4, 2500000, 250000000, 'approved')
       RETURNING id`,
      [landlord.id]
    );
    const propertyId = propRes.rows[0].id;

    const unitRes = await pool.query(
      `INSERT INTO property_units (property_id, unit_name, bedrooms, bathrooms, rent_amount, annual_rent_kobo, payment_plan, status, occupancy)
       VALUES ($1, 'Main Unit', 3, 4, 2500000, 250000000, 'annual', 'occupied', 'occupied')
       RETURNING id`,
      [propertyId]
    );
    const unitId = unitRes.rows[0].id;

    const tenRes = await pool.query(
      `INSERT INTO tenancies (property_id, unit_id, landlord_id, tenant_id, status, start_date, end_date, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'active', CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year', NOW(), NOW())
       RETURNING id`,
      [propertyId, unitId, landlord.id, tenant.id]
    );
    const tenancyId = tenRes.rows[0].id;

    await pool.query(
      `INSERT INTO leases (
         id, tenancy_id, property_id, unit_id, tenant_id, landlord_id, start_date, end_date,
         rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
         periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, terms_hash, letting_fee_bps, status, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year',
         250000000, 250000000, 2500000, 'QUARTERLY'::"RentPeriod", 'annual',
         1, 0, 0, 'NONE'::"LateFeeType", 'hash-maint', 300, 'active', NOW()
       )`,
      [tenancyId, propertyId, unitId, tenant.id, landlord.id]
    );

    const tenantToken = await loginAndToken(baseUrl, "ten-maint@example.com");
    const landlordToken = await loginAndToken(baseUrl, "ll-maint@example.com");

    const feeAckRes = await fetch(`${baseUrl}/api/fees/disclosure/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${landlordToken}`,
      },
      body: JSON.stringify({ accepted: true }),
    });
    assert.equal(feeAckRes.status, 200);

    // Submit exact payload from TenantMaintenance modal (even without propertyId!)
    const createRes = await fetch(`${baseUrl}/api/maintenance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tenantToken}`,
      },
      body: JSON.stringify({
        title: "Electrical issue",
        category: "Electrical",
        priority: "urgent",
        urgency: "urgent",
        description: "the bulbs are burning frequently",
        attachments: [
          {
            name: "Screenshot (10).png",
            mime: "image/png",
            url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          },
        ],
      }),
    });

    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.property_id, propertyId);
    assert.equal(created.unit_id, unitId);
    assert.equal(created.category, "Electrical");
    assert.equal(created.urgency, "urgent");
    assert.equal(created.priority, "urgent");
    assert.equal(created.description, "the bulbs are burning frequently");
    assert.equal(created.attachments.length, 1);
    assert.equal(created.attachments[0].name, "Screenshot (10).png");

    // Landlord sees the request, unit_name, and attachment, and can update cost/contractor/status
    const llListRes = await fetch(`${baseUrl}/api/maintenance`, {
      headers: { Authorization: `Bearer ${landlordToken}` },
    });
    assert.equal(llListRes.status, 200);
    const llList = await llListRes.json();
    assert.equal(llList.length, 1);
    assert.equal(llList[0].property_title, "Palm City");
    assert.equal(llList[0].unit_name, "Main Unit");
    assert.equal(llList[0].attachments.length, 1);

    const patchRes = await fetch(`${baseUrl}/api/maintenance/${created.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${landlordToken}`,
      },
      body: JSON.stringify({
        status: "assigned",
        actual_cost: 15000,
        assignedContractor: "Chinedu Electrical",
        notes: "Electrician scheduled for 2pm",
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.status, "assigned");
    assert.equal(Number(patched.actual_cost), 15000);
    assert.equal(patched.assigned_contractor, "Chinedu Electrical");

    // Tenant sees maintenance notification (badge = 1), and opening the maintenance card clears sidebar & bell count
    const tenNotifBefore = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${tenantToken}` },
    }).then((r) => r.json());
    assert.ok(tenNotifBefore.counts.maintenance >= 1);

    const entityReadRes = await fetch(`${baseUrl}/api/notifications/entity-read`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tenantToken}`,
      },
      body: JSON.stringify({ entityType: "maintenance", entityId: created.id }),
    });
    assert.equal(entityReadRes.status, 200);

    const tenNotifAfterCard = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${tenantToken}` },
    }).then((r) => r.json());
    assert.equal(tenNotifAfterCard.counts.maintenance, 0);
    assert.equal(tenNotifAfterCard.counts.total, 0);

    // Submit a second request and verify "Mark all read" clears action notifications for Landlord & Manager too
    const createRes2 = await fetch(`${baseUrl}/api/maintenance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tenantToken}`,
      },
      body: JSON.stringify({
        title: "Plumbing issue",
        category: "Plumbing",
        priority: "medium",
        urgency: "normal",
        description: "Bathroom tap dripping",
      }),
    });
    assert.equal(createRes2.status, 201);

    const llNotifBeforeReadAll = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${landlordToken}` },
    }).then((r) => r.json());
    assert.ok(llNotifBeforeReadAll.counts.total >= 1);
    assert.ok(llNotifBeforeReadAll.counts.maintenance >= 1);

    const llMarkAllRes = await fetch(`${baseUrl}/api/notifications/all/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${landlordToken}` },
    });
    assert.equal(llMarkAllRes.status, 200);

    const llNotifAfterReadAll = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${landlordToken}` },
    }).then((r) => r.json());
    assert.equal(llNotifAfterReadAll.counts.total, 0);
    assert.equal(llNotifAfterReadAll.counts.maintenance, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
