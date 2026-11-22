import "../config/env.js";
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { pool } from "../db/db.js";

function promptLine(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptHidden(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      resolve("");
      return;
    }
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    let value = "";
    const onData = (buf) => {
      const ch = buf.toString("utf8");
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(Boolean(wasRaw));
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        stdin.setRawMode(Boolean(wasRaw));
        process.stdout.write("\n");
        process.exit(1);
      } else if (ch === "\u007f" || ch === "\b") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const email = (process.env.ADMIN_EMAIL || (await promptLine("Admin email: "))).trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("[admin:create] A valid email address is required (set ADMIN_EMAIL or enter interactively).");
    process.exit(1);
  }

  let password = process.env.ADMIN_PASSWORD || "";
  if (!password) {
    password = await promptHidden("Admin password (min 8 chars): ");
  }
  if (!password || password.length < 8) {
    console.error("[admin:create] Password must be at least 8 characters (set ADMIN_PASSWORD or enter interactively).");
    process.exit(1);
  }

  const firstName = (process.env.ADMIN_FIRST_NAME || "System").trim();
  const lastName = (process.env.ADMIN_LAST_NAME || "Admin").trim();

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const { rows: existing } = await pool.query(
      `SELECT id, email FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (existing.length > 0) {
      await pool.query(
        `UPDATE users
            SET first_name = $1,
                last_name = $2,
                password_hash = $3,
                role = 'admin',
                primary_role = 'admin',
                id_verification_status = 'verified',
                verified_full_name = $4,
                account_status = 'active',
                updated_at = NOW()
          WHERE id = $5`,
        [firstName, lastName, passwordHash, `${firstName} ${lastName}`, existing[0].id]
      );
      await pool.query(
        `INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, 'senior')
         ON CONFLICT (user_id) DO UPDATE SET admin_role = 'senior', updated_at = NOW()`,
        [existing[0].id]
      ).catch(() => { });
      console.log(`[admin:create] Updated existing admin user: ${email} (id: ${existing[0].id})`);
    } else {
      const { rows } = await pool.query(
        `INSERT INTO users (
           id, first_name, last_name, email, password_hash, role, primary_role,
           id_verification_status, verified_full_name, account_status, admin_role_level, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'admin', 'admin', 'verified', $5, 'active', 'senior', NOW())
         RETURNING id`,
        [firstName, lastName, email, passwordHash, `${firstName} ${lastName}`]
      );
      await pool.query(
        `INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, 'senior') ON CONFLICT DO NOTHING`,
        [rows[0].id]
      ).catch(() => { });
      console.log(`[admin:create] Created admin user: ${email} (id: ${rows[0].id})`);
    }
  } catch (err) {
    console.error("[admin:create] Failed:", err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
