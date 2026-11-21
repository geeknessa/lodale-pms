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
    }

    const existingInvs = await generateInvoicesForLease(tx, lease);
    const { rows: allLeaseInvs } = await tx.query(
      `SELECT * FROM rent_invoices WHERE lease_id = $1 ORDER BY due_date ASC`,
      [lease.id]
    );
    const invs = allLeaseInvs.length > 0 ? allLeaseInvs : existingInvs;
    if (invs.length > 0) {
      // Ensure first installment is marked paid with sequential receipt, payment_transaction, and platform_fee_ledger row (3% fee = 300 bps)
      const paidInv = invs[0];
      const amtKobo = Number(paidInv.amount_kobo);
      const feeBps = 300;
      const feeKobo = Math.floor((amtKobo * feeBps + 5000) / 10000);
      const netKobo = amtKobo - feeKobo;

      await tx.query(
        `UPDATE rent_invoices SET paid_amount_kobo = amount_kobo, lodale_fee_kobo = $1, lodale_fee = $2, status = 'paid', paid_at = COALESCE(paid_at, NOW()) WHERE id = $3`,
        [feeKobo, feeKobo / 100, paidInv.id]
      );

      const seedRef = `LDL-SEED-${String(paidInv.id).slice(0, 8).toUpperCase()}`;
      const { rows: ptRows } = await tx.query(
        `INSERT INTO payment_transactions (
           id, reference, tenant_id, landlord_id, invoice_ids, amount_kobo,
           platform_fee_bps, fee_basis_kobo, platform_fee_kobo, landlord_net_kobo,
           fee_settings_version, paystack_fee_bearer, channel, provider, provider_ref,
           split_skipped, status, verified_at, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, ARRAY[$4::uuid], $5,
           $6, $5, $7, $8,
           1, 'account', 'paystack', 'paystack', $1,
           FALSE, 'success', NOW(), NOW(), NOW()
         )
         ON CONFLICT (reference) DO UPDATE
           SET platform_fee_bps = EXCLUDED.platform_fee_bps,
               fee_basis_kobo = EXCLUDED.fee_basis_kobo,
               platform_fee_kobo = EXCLUDED.platform_fee_kobo,
               landlord_net_kobo = EXCLUDED.landlord_net_kobo,
               status = 'success'
         RETURNING id`,
        [seedRef, ids.babajide, ids.deji, paidInv.id, amtKobo, feeBps, feeKobo, netKobo]
      );
      const txnId = ptRows[0].id;

      const { rows: existingLedger } = await tx.query(
        `SELECT id FROM platform_fee_ledger WHERE payment_id = $1 AND status = 'earned' LIMIT 1`,
        [txnId]
      );
      if (existingLedger.length === 0) {
        await tx.query(
          `INSERT INTO platform_fee_ledger (id, payment_id, landlord_id, fee_kobo, status, created_at)
           VALUES (gen_random_uuid(), $1, $2, $3, 'earned', NOW())`,
          [txnId, ids.deji, feeKobo]
        );
      }

      const { rows: exRcp } = await tx.query(
        `SELECT id FROM receipts WHERE invoice_id = $1 LIMIT 1`,
        [paidInv.id]
      );
      if (exRcp.length > 0) {
        await tx.query(
          `UPDATE receipts
              SET transaction_id = $1,
                  platform_fee_bps = $2,
                  fee_basis_kobo = $3,
                  platform_fee_kobo = $4,
                  landlord_net_kobo = $5,
                  fee_settings_version = 1,
                  payment_method = 'paystack',
                  confirmation_status = 'confirmed'
            WHERE id = $6`,
          [txnId, feeBps, amtKobo, feeKobo, netKobo, exRcp[0].id]
        );
      } else {
        const rNum = await nextReceiptNumber(tx, ids.deji);
        await tx.query(
          `INSERT INTO receipts (
             id, receipt_number, verification_code, invoice_id, transaction_id,
             tenant_id, landlord_id, amount_kobo, platform_fee_bps, fee_basis_kobo,
             platform_fee_kobo, landlord_net_kobo, fee_settings_version,
             payment_method, confirmation_status, paid_at, created_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4,
             $5, $6, $7, $8, $7,
             $9, $10, 1,
             'paystack', 'confirmed', NOW(), NOW()
           )`,
          [rNum, generateVerificationCode(), paidInv.id, txnId, ids.babajide, ids.deji, amtKobo, feeBps, feeKobo, netKobo]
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

