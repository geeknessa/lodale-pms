import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { pool } from "../db/db.js";

const NIN_SECRET = process.env.NIN_HASH_SECRET || process.env.SERVER_NIN_PEPPER || "lodale-dev-nin-pepper-change-in-prod";
const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;

const MOCK_NINS = {
  "12345678901": { fullName: "Babajide Adeyemi", age: 31 },
  "22222222222": { fullName: "Amina Bello", age: 27 },
  "33333333333": { fullName: "Deji Adeyemi", age: 42 },
  "44444444444": { fullName: "Chinedu Okeke", age: 35 },
  "55555555555": { fullName: "Ngozi Eze", age: 39 },
  "66666666666": { fullName: "Tunde Alabi", age: 29 },
  "77777777777": { fullName: "Kemi Ogunleye", age: 33 },
  "99999999999": { fullName: "Underage Applicant", age: 16 },
};

export function hashNin(nin) {
  return crypto.createHmac("sha256", NIN_SECRET).update(String(nin)).digest("hex");
}

export function hashIdentifier(val) {
  return crypto.createHmac("sha256", NIN_SECRET).update(String(val || "unknown")).digest("hex");
}

export async function lookupNin(nin) {
  const clean = String(nin || "").trim();
  if (!/^\d{11}$/.test(clean)) {
    const err = new Error("NIN must be exactly 11 digits.");
    err.statusCode = 400;
    throw err;
  }

  const isProd = process.env.NODE_ENV === "production";
  const provider = (process.env.IDENTITY_PROVIDER || (isProd ? "real" : "mock")).toLowerCase();
  if (isProd && provider !== "real") {
    const err = new Error("Mock identity verification is disabled in production. Configure a real NIMC/Dojah identity provider.");
    err.statusCode = 503;
    throw err;
  }
  if (provider === "real") {
    if (!process.env.IDENTITY_API_URL || !process.env.IDENTITY_API_KEY) {
      const err = new Error("Identity verification provider credentials are not configured.");
      err.statusCode = 503;
      throw err;
    }
    const resp = await fetch(process.env.IDENTITY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.IDENTITY_API_KEY}`,
      },
      body: JSON.stringify({ nin: clean }),
    });
    if (!resp.ok) {
      const err = new Error(resp.status === 404 ? "NIN not found" : "Verification service unavailable");
      err.statusCode = resp.status === 404 ? 404 : 503;
      throw err;
    }
    const data = await resp.json();
    return { fullName: data.fullName || data.full_name, age: Number(data.age || 25) };
  }

  // Non-production sandbox lookup (strictly blocked in production above)
  if (clean === "00000000000") {
    const err = new Error("NIN not found");
    err.statusCode = 404;
    throw err;
  }
  const found = MOCK_NINS[clean];
  if (found) return found;

  // Deterministic realistic Nigerian name fallback for any other 11-digit test NIN
  const firsts = ["Chukwuma", "Amina", "Oluwaseun", "Chioma", "Ibrahim", "Yetunde", "Kelechi", "Zainab", "Emeka", "Funke"];
  const lasts = ["Nwosu", "Bello", "Adebayo", "Okonkwo", "Musa", "Bakare", "Iheanacho", "Mohammed", "Okafor", "Ojo"];
  let h = 0;
  for (let i = 0; i < clean.length; i++) h = (h * 31 + clean.charCodeAt(i)) >>> 0;
  return { fullName: `${firsts[h % firsts.length]} ${lasts[(h >> 5) % lasts.length]}`, age: 28 };
}

export async function assertNinRateLimit({ ip, deviceId, ninHash }) {
  const ipHash = hashIdentifier(ip);
  const deviceHash = deviceId ? hashIdentifier(deviceId) : null;
  const maxPerIp = process.env.NODE_ENV === "production" ? 3 : 50;

  const { rows: ipRows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM nin_lookup_logs
     WHERE ip_hash = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
    [ipHash]
  );
  if (ipRows[0].n >= maxPerIp) {
    const err = new Error("Daily NIN lookup limit reached for this network.");
    err.statusCode = 429;
    throw err;
  }

  if (deviceHash) {
    const { rows: devRows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM nin_lookup_logs
       WHERE device_hash = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
      [deviceHash]
    );
    if (devRows[0].n >= 3) {
      const err = new Error("Daily NIN lookup limit (3 per day) reached for this device.");
      err.statusCode = 429;
      throw err;
    }
  }

  const { rows: ninRows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM nin_lookup_logs
     WHERE nin_hash = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
    [ninHash]
  );
  if (ninRows[0].n >= 3) {
    const err = new Error("Daily NIN lookup limit (3 per day) reached for this NIN.");
    err.statusCode = 429;
    throw err;
  }
}

export async function logNinLookup({ ip, deviceId, ninHash, outcome }) {
  const ipHash = hashIdentifier(ip);
  const deviceHash = deviceId ? hashIdentifier(deviceId) : null;
  await pool.query(
    `INSERT INTO nin_lookup_logs (ip_hash, device_hash, nin_hash, outcome, cost_kobo)
     VALUES ($1, $2, $3, $4, 5000)`,
    [ipHash, deviceHash, ninHash, outcome]
  );
}

export async function checkAndLogNinLookup({ ip, deviceId, ninHash, outcome }) {
  await assertNinRateLimit({ ip, deviceId, ninHash });
  await logNinLookup({ ip, deviceId, ninHash, outcome });
}

export function issueIdentityToken({ fullName, ninHash, ninLast4 }) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    { typ: "nin_identity", jti, fullName, ninHash, ninLast4 },
    JWT_SECRET,
    { expiresIn: "15m" }
  );
}

export async function verifyAndConsumeIdentityToken(token, dbClient = pool) {
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    const err = new Error("Identity token is invalid or expired. Please re-verify your NIN.");
    err.statusCode = 400;
    err.code = "VALIDATION_ERROR";
    throw err;
  }
  if (decoded.typ !== "nin_identity" || !decoded.jti || !decoded.fullName || !decoded.ninHash) {
    const err = new Error("Invalid identity token.");
    err.statusCode = 400;
    err.code = "VALIDATION_ERROR";
    throw err;
  }
  // Atomic single-use consumption persisted in PostgreSQL (used_identity_tokens)
  const { rowCount } = await dbClient.query(
    `INSERT INTO used_identity_tokens (jti, used_at) VALUES ($1, NOW()) ON CONFLICT (jti) DO NOTHING`,
    [decoded.jti]
  );
  if (rowCount === 0) {
    const err = new Error("Identity token has already been used.");
    err.statusCode = 409;
    err.code = "CONFLICT";
    throw err;
  }
  return decoded;
}

