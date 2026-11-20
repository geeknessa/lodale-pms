import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const MIGRATIONS_DIR = path.join(__dirname, "migrations");

function stripPsqlMetaCommands(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !/^\\(restrict|unrestrict|connect|set)\b/i.test(line.trim()))
    .join("\n");
}

function sha256(text) {
  return crypto.createHash("sha256").update(String(text).replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

export function listMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.*\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function seedBaselineIfPrepopulated(client, files) {
  const { rows: applied } = await client.query("SELECT COUNT(*)::int AS n FROM schema_migrations");
  if (applied[0].n > 0) return;

  const { rows: existing } = await client.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS has_users, to_regclass('public.property_units') IS NOT NULL AS has_units"
  );
  if (existing[0]?.has_users) {
    const baselineFiles = ["000_baseline.sql", "001_reconcile_js_backend_schema.sql"].filter((f) =>
      files.includes(f)
    );
    for (const f of baselineFiles) {
      if (f === "001_reconcile_js_backend_schema.sql" && !existing[0].has_units) continue;
      const content = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
      await client.query(
        "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2) ON CONFLICT (filename) DO NOTHING",
        [f, sha256(content)]
      );
      console.log(`[migrate] Recorded pre-existing baseline: ${f}`);
    }
  }
}

export async function getMigrationStatus(pool) {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const files = listMigrationFiles();
    await seedBaselineIfPrepopulated(client, files);
    const { rows } = await client.query("SELECT filename, checksum, applied_at FROM schema_migrations ORDER BY filename");
    const appliedMap = new Map(rows.map((r) => [r.filename, r]));
    return files.map((f) => {
      const content = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
      const hash = sha256(content);
      const rec = appliedMap.get(f);
      return {
        filename: f,
        applied: Boolean(rec),
        appliedAt: rec?.applied_at || null,
        checksumMatch: rec ? rec.checksum === hash : null,
      };
    });
  } finally {
    client.release();
  }
}

export async function runMigrations(pool) {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const files = listMigrationFiles();
    await seedBaselineIfPrepopulated(client, files);
    const { rows } = await client.query("SELECT filename, checksum FROM schema_migrations");
    const appliedMap = new Map(rows.map((r) => [r.filename, r.checksum]));

    let ran = 0;
    for (const f of files) {
      const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
      const hash = sha256(raw);
      if (appliedMap.has(f)) {
        if (appliedMap.get(f) !== hash) {
          throw new Error(`Checksum mismatch on already-applied migration ${f}`);
        }
        continue;
      }

      const sql = stripPsqlMetaCommands(raw);
      console.log(`[migrate] Applying ${f}...`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("SET search_path TO public");
        await client.query("INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)", [f, hash]);
        await client.query("COMMIT");
        ran++;
        console.log(`[migrate] Applied ${f}`);
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`Migration ${f} failed: ${err.message}`, { cause: err });
      }
    }
    return { ran, total: files.length };
  } finally {
    client.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2] || "migrate";
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: dbUrl });
  try {
    if (cmd === "status") {
      const list = await getMigrationStatus(pool);
      for (const item of list) {
        console.log(`${item.applied ? "[APPLIED]" : "[PENDING]"} ${item.filename}${item.checksumMatch === false ? " (CHECKSUM MISMATCH!)" : ""}`);
      }
      const pending = list.filter((x) => !x.applied).length;
      console.log(`Total: ${list.length}, Pending: ${pending}`);
    } else if (cmd === "reset-test") {
      const parsed = new URL(dbUrl);
      const dbName = parsed.pathname.replace(/^\//, "");
      if (!dbName.endsWith("_test") && process.env.NODE_ENV !== "test") {
        throw new Error(`Refusing db:reset:test on non-test database "${dbName}"`);
      }
      await pool.query("DROP SCHEMA IF EXISTS spanr CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log(`[reset-test] Reset schema on ${dbName}`);
      const res = await runMigrations(pool);
      console.log(`[reset-test] Migrated ${res.ran} files (total ${res.total})`);
    } else {
      const res = await runMigrations(pool);
      console.log(`[migrate] Done. Applied ${res.ran} new migration(s). Total files: ${res.total}`);
    }
  } finally {
    await pool.end();
  }
}

