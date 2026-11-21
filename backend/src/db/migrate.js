import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const MIGRATIONS_DIR = path.join(__dirname, "migrations");
export const CHECKSUM_LOCKFILE = path.resolve(__dirname, "../../../docs/backend/migration-checksums.json");

const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

function stripPsqlMetaCommands(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !/^\\(restrict|unrestrict|connect|set)\b/i.test(line.trim()))
    .join("\n");
}

export function sha256(text) {
  return crypto.createHash("sha256").update(String(text).replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

export function listMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.*\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function verifyLockfileDrift() {
  if (!fs.existsSync(CHECKSUM_LOCKFILE)) return { ok: true, drifted: [] };
  const raw = JSON.parse(fs.readFileSync(CHECKSUM_LOCKFILE, "utf8"));
  const locked = raw?.migrations || {};
  const files = listMigrationFiles();
  const drifted = [];

  for (const [fname, expectedHash] of Object.entries(locked)) {
    const fpath = path.join(MIGRATIONS_DIR, fname);
    if (!fs.existsSync(fpath)) {
      drifted.push({ filename: fname, reason: "missing_file", expectedChecksum: expectedHash, currentChecksum: null });
      continue;
    }
    const currentHash = sha256(fs.readFileSync(fpath, "utf8"));
    if (currentHash !== expectedHash) {
      drifted.push({
        filename: fname,
        reason: "lockfile_mismatch",
        expectedChecksum: expectedHash,
        currentChecksum: currentHash,
      });
    }
  }

  for (const f of files) {
    if (!locked[f]) {
      drifted.push({
        filename: f,
        reason: "unregistered_in_lockfile",
        expectedChecksum: null,
        currentChecksum: sha256(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8")),
      });
    }
  }

  return { ok: drifted.length === 0, drifted };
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
        recordedChecksum: rec?.checksum || null,
        currentChecksum: hash,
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
    const { rows } = await client.query("SELECT filename, checksum FROM schema_migrations ORDER BY filename");
    const appliedMap = new Map(rows.map((r) => [r.filename, r.checksum]));

    // Pre-flight check: refuse to run any migrations if ANY already-applied migration has drifted
    const drifted = [];
    for (const f of files) {
      if (!appliedMap.has(f)) continue;
      const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
      const hash = sha256(raw);
      const recorded = appliedMap.get(f);
      if (recorded !== hash) {
        drifted.push({ filename: f, recordedChecksum: recorded, currentChecksum: hash });
      }
    }

    if (drifted.length > 0) {
      const lines = drifted
        .map(
          (d) =>
            `  - ${d.filename}\n      recorded in DB: ${d.recordedChecksum}\n      current file:   ${d.currentChecksum}`
        )
        .join("\n");
      throw new Error(
        `Refusing to run migrations: ${drifted.length} already-applied migration(s) have checksum drift:\n${lines}\n` +
          `Remediation: An applied migration file must NEVER be edited. Restore the drifted file(s) from git to match the recorded checksum, or move new changes into a new numbered migration.`
      );
    }

    let ran = 0;
    for (const f of files) {
      if (appliedMap.has(f)) continue;

      const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
      const hash = sha256(raw);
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
  const args = process.argv.slice(2);
  const failOnDrift = args.includes("--fail-on-drift");
  const cmd = args.find((a) => !a.startsWith("--")) || (failOnDrift ? "status" : "migrate");

  // Always check lockfile drift when --fail-on-drift is passed
  if (failOnDrift) {
    const lockCheck = verifyLockfileDrift();
    if (!lockCheck.ok) {
      console.error(`${RED}[migrate] DRIFT DETECTED against docs/backend/migration-checksums.json:${RESET}`);
      for (const d of lockCheck.drifted) {
        console.error(
          `${RED}  - ${d.filename} (${d.reason}): expected=${d.expectedChecksum || "N/A"}, current=${d.currentChecksum || "N/A"}${RESET}`
        );
      }
      process.exit(1);
    }
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: dbUrl });
  try {
    if (cmd === "status") {
      const list = await getMigrationStatus(pool);
      const mismatched = list.filter((x) => x.checksumMatch === false);
      for (const item of list) {
        if (!item.applied) {
          console.log(`${YELLOW}[PENDING]${RESET} ${item.filename} (sha256: ${item.currentChecksum.slice(0, 12)}...)`);
        } else if (item.checksumMatch) {
          console.log(`${GREEN}[APPLIED]${RESET} ${item.filename} (checksum: OK · ${item.currentChecksum.slice(0, 12)}...)`);
        } else {
          console.error(
            `${RED}[APPLIED] ${item.filename} (CHECKSUM MISMATCH: recorded=${item.recordedChecksum.slice(0, 12)}... vs file=${item.currentChecksum.slice(0, 12)}...)${RESET}`
          );
        }
      }
      const pending = list.filter((x) => !x.applied).length;
      console.log(`Total: ${list.length}, Pending: ${pending}, Checksum mismatches: ${mismatched.length}`);
      if (mismatched.length > 0) {
        console.error(
          `${RED}[db:status] ERROR: ${mismatched.length} applied migration(s) failed checksum verification: ${mismatched
            .map((m) => m.filename)
            .join(", ")}. Applied migrations are immutable — restore the original file(s) from git.${RESET}`
        );
        process.exit(1);
      }
    } else if (cmd === "reset-test") {
      const parsed = new URL(dbUrl);
      const dbName = parsed.pathname.replace(/^\//, "");
      if (!dbName.endsWith("_test") && process.env.NODE_ENV !== "test") {
        throw new Error(`Refusing db:reset:test on non-test database "${dbName}"`);
      }
      await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log(`[reset-test] Reset public schema on ${dbName}`);
      const res = await runMigrations(pool);
      console.log(`[reset-test] Migrated ${res.ran} files (total ${res.total})`);
    } else {
      const res = await runMigrations(pool);
      console.log(`[migrate] Done. Applied ${res.ran} new migration(s). Total files: ${res.total}`);
    }
  } catch (err) {
    console.error(`${RED}[migrate] ${err.message}${RESET}`);
    process.exit(1);
  } finally {
    await pool.end();
  }
}
