import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, "../..");
dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  console.error("[it-env] DATABASE_URL must be defined in backend/.env");
  process.exit(1);
}

const itDbName = process.env.IT_DB_NAME || "lodale_it";
const parsed = new URL(rawUrl);
parsed.pathname = `/${itDbName}`;
const itDatabaseUrl = parsed.toString();

async function ensureItDatabaseExists(recreate = false) {
  if (itDbName !== "lodale_it") {
    throw new Error(`[it-env] Refusing to manage non-scratch database "${itDbName}". Only "lodale_it" is allowed.`);
  }
  const adminUrl = new URL(rawUrl);
  adminUrl.pathname = "/postgres";
  const pool = new pg.Pool({ connectionString: adminUrl.toString() });
  try {
    if (recreate) {
      await pool.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [itDbName]
      );
      await pool.query(`DROP DATABASE IF EXISTS "${itDbName.replace(/"/g, '""')}"`);
    }
    const { rows } = await pool.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [itDbName]);
    if (rows.length === 0) {
      await pool.query(`CREATE DATABASE "${itDbName.replace(/"/g, '""')}"`);
      console.log(`[it-env] Created integration database "${itDbName}".`);
    }
  } finally {
    await pool.end();
  }
}

const mode = process.argv[2] || "server";

await ensureItDatabaseExists(mode === "setup");

const existingOrigins = process.env.CORS_ORIGINS || process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const mergedOrigins = Array.from(
  new Set([...existingOrigins.split(",").map((s) => s.trim()).filter(Boolean), "http://localhost:5174", "http://localhost:5173"])
).join(",");

const childEnv = {
  ...process.env,
  DATABASE_URL: itDatabaseUrl,
  DB_NAME: itDbName,
  PORT: process.env.IT_PORT || "5051",
  CORS_ORIGINS: mergedOrigins,
  FRONTEND_ORIGIN: mergedOrigins,
};

const scriptMap = {
  server: ["src/server.js"],
  migrate: ["src/db/migrate.js", "migrate"],
  status: ["src/db/migrate.js", "status"],
  verify: ["src/db/verify.js"],
  seed: ["src/db/seedDemo.js"],
  setup: null,
};

async function runNodeScript(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: BACKEND_ROOT,
      env: childEnv,
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command node ${args.join(" ")} exited with code ${code}`));
    });
  });
}

if (mode === "setup") {
  await runNodeScript(scriptMap.migrate);
  await runNodeScript(scriptMap.seed);
  await runNodeScript(scriptMap.verify);
  console.log(`[it-env] Integration database "${itDbName}" is migrated, seeded, and verified.`);
} else {
  const args = scriptMap[mode] || process.argv.slice(2);
  await runNodeScript(args);
}
