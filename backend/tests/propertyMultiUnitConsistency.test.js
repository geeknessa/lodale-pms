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

test("multi-unit property listings stay consistent across public/landing, tenant, and admin APIs", async () => {
  await resetItTablesClean(pool, runMigrations);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await createTestUser(pool, {
      role: "landlord",
      email: "ll-royal@example.com",
      firstName: "Emeka",
      lastName: "Nwosu",
      verificationStatus: "verified",
    });
    await createTestUser(pool, {
      role: "admin",
      email: "admin-royal@example.com",
      firstName: "System",
      lastName: "Admin",
      verificationStatus: "verified",
    });

    const llToken = await loginAndToken(baseUrl, "ll-royal@example.com");
    const adminToken = await loginAndToken(baseUrl, "admin-royal@example.com");

    const discRes = await fetch(`${baseUrl}/api/fees/disclosure/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llToken}`,
      },
      body: JSON.stringify({ accepted: true }),
    });
    assert.equal(discRes.status, 200);

    // Create a multi-unit property where top-level bathrooms=1 (wizard default when hidden)
    // and 1 building photo + 3 unit photos (total 4 photos -> passes 3-photo screening!)
    const createRes = await fetch(`${baseUrl}/api/properties`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llToken}`,
      },
      body: JSON.stringify({
        title: "Future Royal Court",
        address_line1: "10 Admiralty Way",
        city: "Lekki",
        state: "Lagos",
        property_type: "apartment_building",
        bedrooms: 1,
        bathrooms: 1,
        rent_amount: 0,
        amenities: ["24/7 Security", "Prepaid Meter", "Clean Water / Borehole"],
        rules: "No Pets, No Smoking, Quiet Hours (After 10 PM)",
        house_rules: ["No Pets", "No Smoking", "Quiet Hours (After 10 PM)"],
        minimum_income_required: "₦5,000,000 - ₦10,000,000",
        requires_guarantor: true,
        employment_requirement: "Employed Only",
        ownership_doc: " (cofo.png)",
        ownership_doc_type: "",
        ownership_doc_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        cover_image: "https://example.com/building-ext.jpg",
        images: ["https://example.com/building-ext.jpg"],
        available_from: "2026-12-01",
        units: [
          {
            unit_name: "Flat 101",
            bedrooms: 3,
            bathrooms: 4,
            rent_amount: 3500000,
            rent_period: "annually",
            status: "vacant",
            images: ["https://example.com/flat-101.jpg"],
          },
          {
            unit_name: "Flat 102",
            bedrooms: 3,
            bathrooms: 4,
            rent_amount: 3500000,
            rent_period: "annually",
            status: "vacant",
            images: ["https://example.com/flat-102.jpg"],
          },
          {
            unit_name: "Flat 103",
            bedrooms: 3,
            bathrooms: 4,
            rent_amount: 3500000,
            rent_period: "annually",
            status: "occupied",
            images: ["https://example.com/flat-103.jpg"],
          },
        ],
      }),
    });

    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.status, "approved", "1 building photo + 3 unit photos satisfies min 3 photos");

    // 1. Public / Landing & Tenant Search endpoint: GET /api/properties
    const pubListRes = await fetch(`${baseUrl}/api/properties`);
    assert.equal(pubListRes.status, 200);
    const pubList = await pubListRes.json();
    assert.equal(pubList.length, 1);
    const pubProp = pubList[0];
    assert.equal(pubProp.title, "Future Royal Court");
    assert.equal(pubProp.property_type, "apartment_building");
    assert.equal(pubProp.type, "apartment_building", "legacy type never shadows property_type");
    assert.equal(pubProp.bedrooms, 3, "derived from multi-unit bedrooms");
    assert.equal(pubProp.bathrooms, 4, "derived from multi-unit bathrooms (not stuck at 1)");
    assert.equal(pubProp.rent_amount, 3500000);
    assert.equal(pubProp.units_count, 3);
    assert.equal(pubProp.vacant_units_count, 2);
    assert.equal(pubProp.is_occupied, false);
    assert.equal(pubProp.landlord_name, "Emeka Nwosu");
    assert.equal(pubProp.landlord?.name, "Emeka Nwosu");
    assert.deepEqual(pubProp.amenities, ["24/7 Security", "Prepaid Meter", "Clean Water / Borehole"]);
    assert.deepEqual(pubProp.house_rules, ["No Pets", "No Smoking", "Quiet Hours (After 10 PM)"]);
    assert.equal(pubProp.minimum_income_required, "₦5,000,000 - ₦10,000,000");
    assert.equal(pubProp.requires_guarantor, true);
    assert.equal(pubProp.employment_requirement, "Employed Only");
    assert.equal(pubProp.gallery_images.length, 4, "includes building exterior + all 3 unit photos");

    // 2. Detail endpoint: GET /api/properties/:id
    const detailRes = await fetch(`${baseUrl}/api/properties/${created.id}`);
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.equal(detail.bathrooms, 4);
    assert.equal(detail.units.length, 3);
    assert.equal(detail.units[0].unit_name, "Flat 101");
    assert.equal(detail.units[0].bathrooms, 4);

    // 3. Admin endpoints: GET /api/admin/properties vs GET /api/admin/properties/pending
    const adminAllRes = await fetch(`${baseUrl}/api/admin/properties`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminAllRes.status, 200);
    const adminAll = await adminAllRes.json();
    assert.equal(adminAll.length, 1);
    assert.equal(adminAll[0].property_type, "apartment_building");
    assert.equal(adminAll[0].bathrooms, 4);
    assert.equal(adminAll[0].units_count, 3);
    assert.equal(adminAll[0].vacant_units_count, 2);
    assert.equal(adminAll[0].ownership_doc, "Ownership Proof (cofo.png)");
    assert.deepEqual(adminAll[0].house_rules, ["No Pets", "No Smoking", "Quiet Hours (After 10 PM)"]);

    const adminPendingRes = await fetch(`${baseUrl}/api/admin/properties/pending`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminPendingRes.status, 200);
    const adminPending = await adminPendingRes.json();
    assert.equal(adminPending.length, 0, "approved property must not appear in pending/flagged queue");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
