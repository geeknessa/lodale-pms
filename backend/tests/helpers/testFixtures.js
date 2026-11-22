import "dotenv/config";
import bcrypt from "bcryptjs";
import { listMigrationFiles } from "../../src/db/migrate.js";

export const TEST_PASSWORD = "TestUserPass#2026";

/**
 * Guard: test suites may ONLY target the isolated scratch database `lodale_it`.
 * Never touch `lodale`, `lodale_test`, or `lodale_dev`.
 */
export function pointProcessToItDb() {
  const raw = process.env.DATABASE_URL || "postgresql://postgres@localhost:5432/lodale_it";
  const u = new URL(raw);
  const dbName = process.env.TEST_DB_NAME || "lodale_it";
  if (dbName !== "lodale_it") {
    throw new Error(`Refusing to run tests against "${dbName}". Only isolated "lodale_it" is permitted.`);
  }
  u.pathname = `/${dbName}`;
  process.env.DATABASE_URL = u.toString();
  return process.env.DATABASE_URL;
}

export async function resetItTablesClean(pool, runMigrations) {
  const latestMig = listMigrationFiles().at(-1) || "018_stage1_foundations.sql";
  const { rows: migCheck } = await pool
    .query(`SELECT COUNT(*)::int AS n FROM schema_migrations WHERE filename = $1`, [latestMig])
    .catch(() => ({ rows: [{ n: 0 }] }));
  if (!migCheck[0]?.n) {
    await runMigrations(pool);
  }
  const { rows } = await pool.query(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename NOT IN ('schema_migrations', 'platform_settings')`
  );
  if (rows.length > 0) {
    const quoted = rows.map((r) => `"${r.tablename.replace(/"/g, '""')}"`).join(", ");
    await pool.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
  }
  await pool.query(
    `DELETE FROM platform_settings WHERE section <> 'fees'`
  ).catch(() => { });
  await pool.query(
    `INSERT INTO platform_settings (section, current_value, versions, pending_change, updated_at)
     VALUES (
       'fees',
       '{"version":1,"platform_fee_bps":300,"fee_line_types":["rent"],"paystack_fee_bearer":"account","disclosure_template":"Lodale charges a 3% platform fee on rent collected through Lodale. The tenant pays the invoice amount; the 3% fee is deducted from the landlord payout."}'::jsonb,
       '[]'::jsonb,
       NULL,
       NOW()
     )
     ON CONFLICT (section) DO UPDATE
     SET current_value = EXCLUDED.current_value,
         versions = '[]'::jsonb,
         pending_change = NULL,
         updated_at = NOW()`
  );
}

export async function createTestUser(
  pool,
  { role = "tenant", email, firstName = "Test", lastName = "User", verificationStatus = "verified", password = TEST_PASSWORD }
) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to create test user in production!");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const cleanEmail = String(email).trim().toLowerCase();
  const { rows } = await pool.query(
    `INSERT INTO users (
       id, first_name, last_name, email, password_hash, role, primary_role,
       id_verification_status, verified_full_name, verified_at, account_status,
       two_factor_enabled, admin_role_level, consent_accepted_at, over_18_confirmed_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4, $5::text, $5::text,
       $6::text, $7, CASE WHEN $6::text = 'verified' THEN NOW() ELSE NULL END, 'active',
       CASE WHEN $5::text = 'admin' THEN TRUE ELSE FALSE END,
       CASE WHEN $5::text = 'admin' THEN 'senior' ELSE NULL END,
       NOW(), NOW(), NOW()
     )
     RETURNING id, email, first_name, last_name, primary_role`,
    [firstName, lastName, cleanEmail, passwordHash, role, verificationStatus, `${firstName} ${lastName}`]
  );
  const u = rows[0];
  if (role === "landlord") {
    await pool.query(`INSERT INTO landlord_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u.id]);
  } else if (role === "tenant") {
    await pool.query(`INSERT INTO tenant_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u.id]);
  } else if (role === "admin") {
    await pool.query(`INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, 'senior') ON CONFLICT DO NOTHING`, [u.id]);
  }
  return u;
}

/**
 * Creates a clean isolated test dataset directly in `lodale_it` for backend tests
 * (zero demo accounts, zero `lodale.demo` emails).
 */
export async function createIsolatedTestFixtures(pool) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to create test fixtures in production!");
  }
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  const usersSpec = [
    { key: "landlord1", email: "ll1.it@example.com", first: "Amaka", last: "Obi", role: "landlord", ver: "verified" },
    { key: "landlord2", email: "ll2.it@example.com", first: "Ngozi", last: "Eze", role: "landlord", ver: "verified" },
    { key: "landlordPending", email: "llpending.it@example.com", first: "Kemi", last: "Ogunleye", role: "landlord", ver: "pending" },
    { key: "manager1", email: "mgr1.it@example.com", first: "Chinedu", last: "Okeke", role: "manager", ver: "verified" },
    { key: "tenant1", email: "tenant1.it@example.com", first: "Babajide", last: "Adeyemi", role: "tenant", ver: "verified" },
    { key: "tenant2", email: "tenant2.it@example.com", first: "Amina", last: "Bello", role: "tenant", ver: "verified" },
    { key: "admin1", email: "admin1.it@example.com", first: "Primary", last: "Admin", role: "admin", ver: "verified" },
    { key: "admin2", email: "admin2.it@example.com", first: "Second", last: "Admin", role: "admin", ver: "verified" },
  ];

  const ids = {};
  for (const u of usersSpec) {
    const { rows } = await pool.query(
      `INSERT INTO users (
         id, first_name, last_name, email, password_hash, role, primary_role,
         id_verification_status, account_status, verified_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, $5, $6::text, 'active',
         CASE WHEN $6::text = 'verified' THEN NOW() ELSE NULL END, NOW()
       )
       ON CONFLICT (email) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         primary_role = EXCLUDED.primary_role,
         id_verification_status = EXCLUDED.id_verification_status,
         updated_at = NOW()
       RETURNING id`,
      [u.first, u.last, u.email, passwordHash, u.role, u.ver]
    );
    ids[u.key] = rows[0].id;
  }

  // Payout profile + subaccount on landlord1 (not landlordPending)
  await pool.query(
    `INSERT INTO landlord_profiles (user_id, bank_name, bank_account_number, bank_account_name, updated_at)
     VALUES ($1, 'GTBank', '0123456789', 'Amaka Obi', NOW())
     ON CONFLICT (user_id) DO UPDATE SET bank_account_number = '0123456789', updated_at = NOW()`,
    [ids.landlord1]
  );
  await pool.query(
    `INSERT INTO payout_accounts (
       id, landlord_id, bank_code, bank_name, account_number, resolved_account_name,
       name_match, account_name, provider_subaccount_code, paystack_subaccount_code, is_active, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, '058', 'GTBank', '0123456789', 'Amaka Obi',
       TRUE, 'Amaka Obi', 'ACCT_test_sub_001', 'ACCT_test_sub_001', TRUE, NOW()
     )`,
    [ids.landlord1]
  );

  // Properties for landlord1 & landlord2
  const { rows: p1Rows } = await pool.query(
    `INSERT INTO properties (
       id, landlord_id, title, description, address, city, state, lga, area, property_type,
       bedrooms, bathrooms, rent_amount, rent_amount_kobo, status, approved_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, 'Katampe Residence', 'Test property in Katampe.',
       '14 Katampe Road', 'Abuja', 'FCT', 'Bwari', 'Katampe', 'apartment',
       2, 2, 1400000, 140000000, 'approved', NOW(), NOW()
     )
     RETURNING id`,
    [ids.landlord1]
  );
  ids.property1 = p1Rows[0].id;

  const { rows: p2Rows } = await pool.query(
    `INSERT INTO properties (
       id, landlord_id, title, description, address, city, state, lga, area, property_type,
       bedrooms, bathrooms, rent_amount, rent_amount_kobo, status, approved_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, 'Lekki Court', 'Test property in Lekki.',
       '8 Admiralty Way', 'Lagos', 'Lagos', 'Eti-Osa', 'Lekki Phase 1', 'apartment',
       3, 3, 2500000, 250000000, 'approved', NOW(), NOW()
     )
     RETURNING id`,
    [ids.landlord2]
  );
  ids.property2 = p2Rows[0].id;

  // Link manager1 to BOTH landlord1 (with 50,000 NGN cost limit and decide_applications=false) and landlord2
  await pool.query(
    `INSERT INTO manager_access (
       id, landlord_id, manager_user_id, invited_email, invitee_name, status,
       property_ids, permissions, cost_limit_kobo, accepted_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, 'mgr1.it@example.com', 'Chinedu Okeke', 'ACTIVE'::"ManagerAccessStatus",
       ARRAY[$3::uuid],
       '{"edit_properties":true,"publish_listings":true,"review_applications":true,"decide_applications":false,"manage_repairs":true,"manage_invoices":true,"view_financials":true,"create_leases":true,"sign_leases":false,"manage_tenancies":false}'::jsonb,
       5000000, NOW(), NOW()
     )`,
    [ids.landlord1, ids.manager1, ids.property1]
  );

  await pool.query(
    `INSERT INTO manager_access (
       id, landlord_id, manager_user_id, invited_email, invitee_name, status,
       property_ids, permissions, cost_limit_kobo, accepted_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, 'mgr1.it@example.com', 'Chinedu Okeke', 'ACTIVE'::"ManagerAccessStatus",
       ARRAY[$3::uuid],
       '{"edit_properties":true,"view_financials":true}'::jsonb,
       5000000, NOW(), NOW()
     )`,
    [ids.landlord2, ids.manager1, ids.property2]
  );

  // Lease + 2 unpaid ₦350,000 invoices for tenant1 under landlord1
  const { rows: lRows } = await pool.query(
    `INSERT INTO leases (
       id, property_id, tenant_id, landlord_id, start_date, end_date,
       rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
       periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, terms_hash, letting_fee_bps, status, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, CURRENT_DATE, CURRENT_DATE + INTERVAL '1 year',
       140000000, 140000000, 1400000, 'QUARTERLY'::"RentPeriod", 'quarterly',
       1, 35000000, 15000000, 'NONE'::"LateFeeType", 'hash-it', 300, 'active', NOW()
     )
     RETURNING id`,
    [ids.property1, ids.tenant1, ids.landlord1]
  );
  ids.lease1 = lRows[0].id;

  const { rows: inv1Rows } = await pool.query(
    `INSERT INTO rent_invoices (
       id, lease_id, property_id, tenant_id, landlord_id, amount, amount_kobo, subtotal_kobo,
       grand_total, due_date, status, invoice_number, invoice_type, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4, 350000, 35000000, 35000000,
       350000, CURRENT_DATE + INTERVAL '10 days', 'sent', 'INV-IT-0001', 'rent', NOW()
     )
     RETURNING id`,
    [ids.lease1, ids.property1, ids.tenant1, ids.landlord1]
  );
  ids.invoice1 = inv1Rows[0].id;

  const { rows: inv2Rows } = await pool.query(
    `INSERT INTO rent_invoices (
       id, lease_id, property_id, tenant_id, landlord_id, amount, amount_kobo, subtotal_kobo,
       grand_total, due_date, status, invoice_number, invoice_type, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4, 350000, 35000000, 35000000,
       350000, CURRENT_DATE + INTERVAL '100 days', 'sent', 'INV-IT-0002', 'rent', NOW()
     )
     RETURNING id`,
    [ids.lease1, ids.property1, ids.tenant1, ids.landlord1]
  );
  ids.invoice2 = inv2Rows[0].id;

  return ids;
}
