import pg from "pg";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getMigrationStatus } from "./migrate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const { Pool } = pg;
pg.types.setTypeParser(1082, (str) => str);

if (!process.env.DATABASE_URL) {
  console.error("[FATAL] DATABASE_URL environment variable is required. Set it in backend/.env");
  process.exit(1);
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on("error", (err) => {
  console.error("[PostgreSQL Pool Error]", err.message || err);
});

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function initDb() {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
  } finally {
    client.release();
  }

  const statuses = await getMigrationStatus(pool);
  const pending = statuses.filter((s) => !s.applied);
  const mismatched = statuses.filter((s) => s.checksumMatch === false);

  if (mismatched.length > 0) {
    const msg = `Migration checksum mismatch: ${mismatched.map((m) => m.filename).join(", ")}`;
    if (process.env.NODE_ENV === "production") {
      throw new Error(msg);
    }
    console.warn(`[PostgreSQL Warning] ${msg}`);
  }

  if (pending.length > 0) {
    const msg = `${pending.length} pending database migration(s): ${pending.map((p) => p.filename).join(", ")}. Run "npm run db:migrate".`;
    if (process.env.NODE_ENV === "production") {
      console.error(`[FATAL] ${msg}`);
      process.exit(1);
    }
    console.warn(`[PostgreSQL Warning] ${msg}`);
  } else {
    console.log(`[PostgreSQL] Connected and schema up to date (${statuses.length} migrations).`);
  }
}
