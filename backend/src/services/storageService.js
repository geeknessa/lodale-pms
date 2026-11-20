import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_UPLOADS_DIR = path.resolve(__dirname, "../../.data/uploads");
const SIGN_SECRET = process.env.JWT_SECRET || "lodale-dev-file-sign-secret";

const MAGIC_SIGNATURES = [
  { mime: "application/pdf", ext: ".pdf", check: (buf) => buf.subarray(0, 4).toString("ascii") === "%PDF" },
  {
    mime: "image/png",
    ext: ".png",
    check: (buf) => buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
  },
  {
    mime: "image/jpeg",
    ext: ".jpg",
    check: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: "image/webp",
    ext: ".webp",
    check: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

export function detectMimeFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  for (const sig of MAGIC_SIGNATURES) {
    if (sig.check(buf)) return { mime: sig.mime, ext: sig.ext };
  }
  return null;
}

export function saveValidatedFile({ buffer, base64Data, maxBytes = 10 * 1024 * 1024, folder = "general" }) {
  let buf = buffer;
  if (!buf && typeof base64Data === "string") {
    const cleaned = base64Data.replace(/^data:[^;]+;base64,/, "");
    buf = Buffer.from(cleaned, "base64");
  }
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    const err = new Error("Empty or invalid file payload.");
    err.statusCode = 400;
    throw err;
  }
  if (buf.length > maxBytes) {
    const err = new Error(`File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB).`);
    err.statusCode = 413;
    throw err;
  }

  const detected = detectMimeFromBuffer(buf);
  if (!detected) {
    const err = new Error("Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP.");
    err.statusCode = 400;
    throw err;
  }

  const safeFolder = String(folder).replace(/[^a-z0-9_-]/gi, "") || "general";
  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const storageKey = `${safeFolder}/${filename}`;
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  const fullPath = path.join(DATA_UPLOADS_DIR, storageKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buf);

  return {
    storageKey,
    mimeType: detected.mime,
    sizeBytes: buf.length,
    sha256,
  };
}

export function createSignedFileToken(storageKey, ttlSeconds = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ k: storageKey, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", SIGN_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySignedFileToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", SIGN_SECRET).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (!parsed.k || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed.k;
}

export function readStoredFile(storageKey) {
  const resolved = path.resolve(DATA_UPLOADS_DIR, storageKey);
  if (!resolved.startsWith(DATA_UPLOADS_DIR)) return null;
  if (!fs.existsSync(resolved)) return null;
  return fs.readFileSync(resolved);
}

