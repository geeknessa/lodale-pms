import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export async function verifyDatabase(pool) {
  const failures = [];

  // 1. Check all foreign keys in public schema for orphan rows
  const { rows: fks } = await pool.query(`
    SELECT
      tc.constraint_name,
      tc.table_name AS child_table,
      kcu.column_name AS child_col,
      ccu.table_name AS parent_table,
      ccu.column_name AS parent_col
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  `);

  for (const fk of fks) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS orphans
       FROM "${fk.child_table}" c
       LEFT JOIN "${fk.parent_table}" p ON c."${fk.child_col}" = p."${fk.parent_col}"
       WHERE c."${fk.child_col}" IS NOT NULL AND p."${fk.parent_col}" IS NULL`
    );
    if (rows[0].orphans > 0) {
      failures.push(`Orphan FK ${fk.constraint_name}: ${rows[0].orphans} rows in ${fk.child_table}.${fk.child_col} missing in ${fk.parent_table}.${fk.parent_col}`);
    }
  }

  // 2. Duplicate emails (case-insensitive)
  const { rows: dupEmails } = await pool.query(`
    SELECT LOWER(email) AS email, COUNT(*)::int AS n
    FROM users
    WHERE deleted_at IS NULL
    GROUP BY LOWER(email)
    HAVING COUNT(*) > 1
  `);
  if (dupEmails.length > 0) {
    failures.push(`Duplicate active user emails: ${dupEmails.map((r) => r.email).join(", ")}`);
  }

  // 3. Invalid primary_role values
  const { rows: badRoles } = await pool.query(`
    SELECT COUNT(*)::int AS n FROM users
    WHERE primary_role IS NULL OR primary_role NOT IN ('tenant', 'landlord', 'manager', 'admin')
  `);
  if (badRoles[0].n > 0) {
    failures.push(`Invalid primary_role on ${badRoles[0].n} user(s)`);
  }

  // 4. Null required fields on core tables
  const { rows: nullUsers } = await pool.query(`
    SELECT COUNT(*)::int AS n FROM users WHERE email IS NULL OR first_name IS NULL OR last_name IS NULL
  `);
  if (nullUsers[0].n > 0) {
    failures.push(`Null required user fields on ${nullUsers[0].n} row(s)`);
  }

  // 5. Money mismatches between *_kobo and legacy numeric columns (if legacy columns still exist)
  const moneyPairs = [
    ["properties", "rent_amount", "rent_amount_kobo"],
    ["property_units", "rent_amount", "annual_rent_kobo"],
    ["rent_invoices", "amount", "amount_kobo"],
  ];
  for (const [tbl, numCol, koboCol] of moneyPairs) {
    const { rows: cols } = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name = ANY($2)`,
      [tbl, [numCol, koboCol]]
    );
    if (cols.length === 2) {
      const { rows: mismatch } = await pool.query(
        `SELECT COUNT(*)::int AS n FROM "${tbl}" WHERE "${numCol}" IS NOT NULL AND "${koboCol}" IS NOT NULL AND "${koboCol}" <> ROUND("${numCol}" * 100)::bigint`
      );
      if (mismatch[0].n > 0) {
        failures.push(`Money mismatch in ${tbl}: ${mismatch[0].n} row(s) where ${koboCol} != ${numCol} * 100`);
      }
    }
  }

  return { ok: failures.length === 0, fkCount: fks.length, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: dbUrl });
  try {
    const res = await verifyDatabase(pool);
    console.log(`[db:verify] Checked ${res.fkCount} foreign keys + data integrity rules.`);
    if (!res.ok) {
      for (const f of res.failures) console.error("FAIL:", f);
      process.exit(1);
    }
    console.log("[db:verify] ALL CHECKS PASSED.");
  } finally {
    await pool.end();
  }
}

