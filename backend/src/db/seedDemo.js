import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { pool, withTransaction } from "./db.js";
import { generateInvoicesForLease } from "../services/billingService.js";
import { generateVerificationCode, nextReceiptNumber } from "../services/paymentSettlementService.js";
import { createSubaccount } from "../services/paystackClient.js";
import { audit } from "../utils/audit.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export async function seedDemoData(dbPool = pool) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run db:seed:demo in production!");
  }

  const passwordHash = await bcrypt.hash("Demo@1234", 10);

  const users = [
    { key: "deji", email: "demo-landlord@lodale.demo", first: "Deji", last: "Adeyemi", role: "landlord", ver: "verified" },
    { key: "ngozi", email: "ngozi.eze@lodale.demo", first: "Ngozi", last: "Eze", role: "landlord", ver: "verified" },
    { key: "kemi", email: "demo-landlord-pending@lodale.demo", first: "Kemi", last: "Ogunleye", role: "landlord", ver: "pending" },
    { key: "chinedu", email: "demo-manager@lodale.demo", first: "Chinedu", last: "Okeke", role: "manager", ver: "verified" },
    { key: "aisha", email: "aisha.bello.mgr@lodale.demo", first: "Aisha", last: "Bello", role: "manager", ver: "verified" },
    { key: "babajide", email: "demo-tenant-babajide@lodale.demo", first: "Babajide", last: "Adeyemi", role: "tenant", ver: "verified" },
    { key: "amina", email: "demo-tenant-amina@lodale.demo", first: "Amina", last: "Bello", role: "tenant", ver: "verified" },
    { key: "tunde", email: "demo-tenant-tunde@lodale.demo", first: "Tunde", last: "Alabi", role: "tenant", ver: "verified" },
    { key: "admin", email: "demo-admin@lodale.demo", first: "System", last: "Admin", role: "admin", ver: "verified" },
  ];

  const ids = {};
  await withTransaction(async (tx) => {
    for (const u of users) {
      const { rows: existing } = await tx.query(`SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`, [u.email]);
      if (existing.length > 0) {
        ids[u.key] = existing[0].id;
      } else {
        const { rows } = await tx.query(
          `INSERT INTO users (
             id, first_name, last_name, email, password_hash, role, primary_role,
             id_verification_status, verified_full_name, account_status, updated_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::text, $5::text, $6::text, $7, 'active', NOW())
           RETURNING id`,
          [u.first, u.last, u.email, passwordHash, u.role, u.ver, u.ver === "verified" ? `${u.first} ${u.last}` : null]
        );
        ids[u.key] = rows[0].id;
      }
      if (u.role === "landlord") {
        await tx.query(`INSERT INTO landlord_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [ids[u.key]]);
      } else if (u.role === "tenant") {
        await tx.query(`INSERT INTO tenant_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [ids[u.key]]);
      }
    }

    // Properties for Deji & Ngozi
    const props = [
      { key: "palm", owner: "deji", title: "Palm City", city: "Abuja", state: "FCT", addr: "12 Kuje Road", rent: 120000000, status: "approved" },
      { key: "katampe", owner: "deji", title: "Katampe Heights", city: "Abuja", state: "FCT", addr: "8 Katampe Hill", rent: 140000000, status: "approved" },
      { key: "wuse", owner: "ngozi", title: "Wuse II Terrace", city: "Abuja", state: "FCT", addr: "22 Aminu Kano Cres", rent: 550000000, status: "approved" },
    ];
    for (const p of props) {
      const { rows: ex } = await tx.query(`SELECT id FROM properties WHERE landlord_id = $1 AND title = $2 LIMIT 1`, [ids[p.owner], p.title]);
      if (ex.length > 0) {
        ids[p.key] = ex[0].id;
      } else {
        const { rows } = await tx.query(
          `INSERT INTO properties (id, landlord_id, title, address, address_line1, city, state, rent_amount, rent_amount_kobo, status, approval_type, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3::text, $3::text, $4, $5, $6, $7, $8, 'auto', NOW())
           RETURNING id`,
          [ids[p.owner], p.title, p.addr, p.city, p.state, p.rent / 100, p.rent, p.status]
        );
        ids[p.key] = rows[0].id;
      }
    }

    // Manager link: Chinedu manages for Deji & Ngozi
    for (const llKey of ["deji", "ngozi"]) {
      const { rows: exM } = await tx.query(
        `SELECT id FROM manager_access WHERE landlord_id = $1 AND manager_user_id = $2 LIMIT 1`,
        [ids[llKey], ids.chinedu]
      );
      if (exM.length === 0) {
        await tx.query(
          `INSERT INTO manager_access (
             id, landlord_id, manager_user_id, invited_email, invitee_name, status,
             permissions, cost_limit_kobo, updated_at
           )
           VALUES (gen_random_uuid(), $1, $2, 'demo-manager@lodale.demo', 'Chinedu Okeke', 'ACTIVE'::"ManagerAccessStatus", $3, 5000000, NOW())`,
          [ids[llKey], ids.chinedu, JSON.stringify({ edit_properties: true, review_applications: true, manage_repairs: true, manage_invoices: true, view_financials: true })]
        );
      }
    }

    // Active lease for Babajide at Katampe Heights (quarterly 1.4M -> 4 x 350k)
    const { rows: exL } = await tx.query(
      `SELECT * FROM leases WHERE tenant_id = $1 AND property_id = $2 LIMIT 1`,
      [ids.babajide, ids.katampe]
    );
    let lease = exL[0];
    if (!lease) {
      const { rows: lRows } = await tx.query(
        `INSERT INTO leases (
           id, property_id, tenant_id, landlord_id, start_date, end_date,
           rent_kobo, annual_rent_kobo, rent_amount, period, payment_plan,
           periods_upfront, caution_deposit_kobo, service_charge_kobo, late_fee_type, terms_hash, letting_fee_bps, status, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, CURRENT_DATE - INTERVAL '90 days', CURRENT_DATE + INTERVAL '275 days',
           140000000, 140000000, 1400000, 'QUARTERLY'::"RentPeriod", 'quarterly',
           1, 35000000, 15000000, 'NONE'::"LateFeeType", 'demo-katampe-lease', 150, 'active', NOW()
         )
         RETURNING *`,
        [ids.katampe, ids.babajide, ids.deji]
      );
      lease = lRows[0];
      const invs = await generateInvoicesForLease(tx, lease);
      if (invs.length > 0) {
        // Mark first installment paid with sequential receipt
        await tx.query(`UPDATE rent_invoices SET paid_amount_kobo = amount_kobo, status = 'paid', paid_at = NOW() WHERE id = $1`, [invs[0].id]);
        const rNum = await nextReceiptNumber(tx, ids.deji);
        await tx.query(
          `INSERT INTO receipts (id, receipt_number, verification_code, invoice_id, tenant_id, landlord_id, amount_kobo, payment_method, confirmation_status, paid_at, created_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'paystack', 'confirmed', NOW(), NOW())`,
          [rNum, generateVerificationCode(), invs[0].id, ids.babajide, ids.deji, invs[0].amount_kobo]
        );
      }
    }

    // Audit entry
    await audit.record(tx, {
      actorId: ids.admin,
      actorName: "System Admin",
      actorRole: "admin",
      action: "Demo seed initialized",
      target: "lodale_demo",
    });

    // ADDITION 2: Create Paystack TEST subaccounts for Deji & Ngozi when PAYSTACK_SECRET_KEY is present
    if (process.env.PAYSTACK_SECRET_KEY) {
      for (const [llKey, biz] of [["deji", "Deji Adeyemi Properties"], ["ngozi", "Ngozi Eze Estates"]]) {
        const { rows: exPa } = await tx.query(`SELECT id FROM payout_accounts WHERE landlord_id = $1 AND is_active = TRUE`, [ids[llKey]]);
        if (exPa.length === 0) {
          try {
            const sub = await createSubaccount({ businessName: biz, settlementBank: "058", accountNumber: "0123456789", percentageCharge: 1.5 });
            await tx.query(
              `INSERT INTO payout_accounts (id, landlord_id, bank_code, bank_name, account_number, resolved_account_name, account_name, name_match, provider_subaccount_code, paystack_subaccount_code, percentage_charge, is_active, updated_at)
               VALUES (gen_random_uuid(), $1, '058', 'Guaranty Trust Bank', '******6789', $2, $2, TRUE, $3, $3, 1.50, TRUE, NOW())`,
              [ids[llKey], biz, sub.subaccount_code]
            );
          } catch {
            // Skip silently if Paystack test call fails
          }
        }
      }
    }
  });

  return ids;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedDemoData(pool)
    .then((ids) => {
      console.log("[db:seed:demo] Seeded demo users:", Object.keys(ids).join(", "));
      return pool.end();
    })
    .catch((err) => {
      console.error("[db:seed:demo] Failed:", err.message);
      process.exit(1);
    });
}

