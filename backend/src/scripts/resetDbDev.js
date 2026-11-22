import "../config/env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { pool } from "../db/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, "../..");
const BACKUPS_DIR = path.join(BACKEND_ROOT, "backups");
const UPLOADS_DIR = path.join(BACKEND_ROOT, "uploads");

function getDatabaseName() {
  if (process.env.DATABASE_URL) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      return parsed.pathname.replace(/^\//, "");
    } catch {
      return "";
    }
  }
  return process.env.DB_NAME || "";
}

function parseConfirmArg() {
  const arg = process.argv.find((a) => a.startsWith("--confirm="));
  if (!arg) return "";
  return arg.slice("--confirm=".length).trim();
}

async function main() {
  const nodeEnv = String(process.env.NODE_ENV || "development").toLowerCase();
  if (nodeEnv === "production") {
    console.error("[db:reset:dev] REFUSED: NODE_ENV is production.");
    process.exit(1);
  }

  const dbName = getDatabaseName();
  if (!/^lodale_(dev|it)$/.test(dbName)) {
    console.error(
      `[db:reset:dev] REFUSED: database "${dbName || "(unset)"}" is not allowed. Only "lodale_dev" or "lodale_it" may be reset.`
    );
    process.exit(1);
  }

  const confirm = parseConfirmArg();
  if (confirm !== dbName) {
    console.error(
      `[db:reset:dev] REFUSED: missing or mismatched confirmation.\n` +
        `Run with: npm run db:reset:dev -- --confirm=${dbName}`
    );
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFolder = path.join(BACKUPS_DIR, `reset-${dbName}-${stamp}`);
  fs.mkdirSync(backupFolder, { recursive: true });
  const dumpFile = path.join(backupFolder, `${dbName}.sql`);

  console.log(`[db:reset:dev] Creating pg_dump backup at ${path.relative(BACKEND_ROOT, dumpFile)}...`);
  const dumpArgs = process.env.DATABASE_URL
    ? ["--dbname", process.env.DATABASE_URL, "--file", dumpFile, "--no-owner", "--no-privileges"]
    : [
        "-h",
        process.env.DB_HOST || "localhost",
        "-p",
        String(process.env.DB_PORT || 5432),
        "-U",
        process.env.DB_USER || "postgres",
        "-d",
        dbName,
        "--file",
        dumpFile,
        "--no-owner",
        "--no-privileges",
      ];

  const dumpEnv = { ...process.env };
  if (!process.env.DATABASE_URL && process.env.DB_PASSWORD) {
    dumpEnv.PGPASSWORD = process.env.DB_PASSWORD;
  }

  const dumpRes = spawnSync("pg_dump", dumpArgs, {
    env: dumpEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (dumpRes.error) {
    console.error(`[db:reset:dev] pg_dump failed to start: ${dumpRes.error.message}`);
    process.exit(1);
  }
  if (dumpRes.status !== 0) {
    console.error(`[db:reset:dev] pg_dump exited with code ${dumpRes.status}: ${String(dumpRes.stderr || "").trim()}`);
    process.exit(1);
  }

  const stat = fs.existsSync(dumpFile) ? fs.statSync(dumpFile) : null;
  if (!stat || stat.size === 0) {
    console.error("[db:reset:dev] Backup file is missing or empty. Aborting truncate.");
    process.exit(1);
  }
  console.log(`[db:reset:dev] Backup verified (${stat.size} bytes).`);

  // Move uploads into backup folder if present
  if (fs.existsSync(UPLOADS_DIR)) {
    const entries = fs.readdirSync(UPLOADS_DIR);
    if (entries.length > 0) {
      const uploadsBackup = path.join(backupFolder, "uploads");
      fs.mkdirSync(uploadsBackup, { recursive: true });
      for (const entry of entries) {
        fs.renameSync(path.join(UPLOADS_DIR, entry), path.join(uploadsBackup, entry));
      }
      console.log(`[db:reset:dev] Moved ${entries.length} upload item(s) into backup folder.`);
    }
  }

  const client = await pool.connect();
  try {
    const { rows: tableRows } = await client.query(
      `SELECT tablename
         FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> 'schema_migrations'
        ORDER BY tablename`
    );
    const tables = tableRows.map((r) => r.tablename);

    await client.query("BEGIN");
    if (tables.length > 0) {
      const quoted = tables.map((t) => `"public"."${t.replace(/"/g, '""')}"`).join(", ");
      await client.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
    }
    await client.query("COMMIT");

    console.log(`[db:reset:dev] Truncated ${tables.length} table(s). Verifying row counts:`);
    let nonZero = 0;
    for (const t of tables) {
      const { rows } = await client.query(`SELECT COUNT(*)::int AS c FROM "public"."${t.replace(/"/g, '""')}"`);
      const count = rows[0]?.c ?? 0;
      if (count !== 0) nonZero += 1;
      console.log(`  - ${t}: ${count}`);
    }
    const { rows: migRows } = await client.query(`SELECT COUNT(*)::int AS c FROM "public"."schema_migrations"`);
    console.log(`  - schema_migrations (preserved): ${migRows[0]?.c ?? 0}`);

    if (nonZero > 0) {
      console.error(`[db:reset:dev] WARNING: ${nonZero} table(s) still have non-zero rows.`);
      process.exitCode = 1;
    } else {
      console.log("[db:reset:dev] Reset complete. All data tables have 0 rows.");
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[db:reset:dev] Truncate failed, rolled back:", err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
