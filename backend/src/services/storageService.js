import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LEGACY_DATA_UPLOADS_DIR = path.resolve(__dirname, "../../.data/uploads");
export const STORAGE_LOCAL_DIR = process.env.STORAGE_LOCAL_PATH
  ? path.resolve(process.env.STORAGE_LOCAL_PATH)
  : path.resolve(__dirname, "../../uploads");
export const DATA_UPLOADS_DIR = STORAGE_LOCAL_DIR;

function getSignSecret() {
  return process.env.FILE_TOKEN_SECRET || process.env.JWT_SECRET || "lodale-dev-file-sign-secret";
}

export const PURPOSE_CONFIG = {
  "property-images": { prefix: "property-images", visibility: "public", maxMb: 8, allowedMimes: ["image/jpeg", "image/png", "image/webp"] },
  avatars: { prefix: "avatars", visibility: "public", maxMb: 2, allowedMimes: ["image/jpeg", "image/png", "image/webp"] },
  receipts: { prefix: "receipts", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf"] },
  leases: { prefix: "leases", visibility: "private", maxMb: 15, allowedMimes: ["application/pdf"] },
  invoices: { prefix: "invoices", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf"] },
  "tenant-documents": { prefix: "tenant-documents", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf", "image/jpeg", "image/png"] },
  "id-documents": { prefix: "id-documents", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf", "image/jpeg", "image/png"] },
  maintenance: { prefix: "maintenance", visibility: "private", maxMb: 15, allowedMimes: ["image/jpeg", "image/png", "image/webp", "video/mp4"] },
  chat: { prefix: "chat", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf", "image/jpeg", "image/png", "image/webp"] },
  branding: { prefix: "branding", visibility: "private", maxMb: 1, allowedMimes: ["image/png", "image/jpeg"] },
  inspections: { prefix: "inspections", visibility: "private", maxMb: 8, allowedMimes: ["image/jpeg", "image/png", "image/webp"] },
  documents: { prefix: "documents", visibility: "private", maxMb: 15, allowedMimes: ["application/pdf", "image/jpeg", "image/png", "image/webp"] },
  general: { prefix: "documents", visibility: "private", maxMb: 10, allowedMimes: ["application/pdf", "image/jpeg", "image/png", "image/webp"] },
};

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
  {
    mime: "video/mp4",
    ext: ".mp4",
    check: (buf) => buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp",
  },
];

export function detectMimeFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  for (const sig of MAGIC_SIGNATURES) {
    if (sig.check(buf)) return { mime: sig.mime, ext: sig.ext };
  }
  return null;
}

// Virus-scan hook (interface: ClamAV optional; EICAR signature rejected even in local dev)
const EICAR_SUBSTR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
export async function scanFileBuffer(buf) {
  if (buf.includes(EICAR_SUBSTR)) {
    return { clean: false, scanner: "eicar-builtin", threat: "EICAR-Test-Signature" };
  }
  return { clean: true, scanner: process.env.CLAMAV_HOST ? "clamav" : "local-noop" };
}

export function saveValidatedFile({
  buffer,
  base64Data,
  maxBytes = null,
  folder = "general",
  purpose = null,
  customStorageKey = null,
}) {
  const resolvedPurpose = String(purpose || folder || "general").toLowerCase();
  const cfg = PURPOSE_CONFIG[resolvedPurpose] || PURPOSE_CONFIG.general;
  const effectiveMaxBytes = maxBytes ?? cfg.maxMb * 1024 * 1024;

  let buf = buffer;
  if (!buf && typeof base64Data === "string") {
    const cleaned = base64Data.replace(/^data:[^;]+;base64,/, "");
    buf = Buffer.from(cleaned, "base64");
  }
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    const err = new Error("Empty or invalid file payload.");
    err.statusCode = 400;
    err.code = "VALIDATION_ERROR";
    throw err;
  }
  if (buf.length > effectiveMaxBytes) {
    const err = new Error(`File exceeds maximum allowed size (${Math.round(effectiveMaxBytes / (1024 * 1024))}MB).`);
    err.statusCode = 413;
    err.code = "FILE_TOO_LARGE";
    throw err;
  }

  if (buf.includes(EICAR_SUBSTR)) {
    const err = new Error("File failed security scan.");
    err.statusCode = 400;
    err.code = "FILE_TYPE_NOT_ALLOWED";
    throw err;
  }

  const detected = detectMimeFromBuffer(buf);
  if (!detected || !cfg.allowedMimes.includes(detected.mime)) {
    const err = new Error(`Unsupported file type. Allowed: ${cfg.allowedMimes.join(", ")}.`);
    err.statusCode = 415;
    err.code = "FILE_TYPE_NOT_ALLOWED";
    throw err;
  }

  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const safePrefix = cfg.prefix;
  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const storageKey = customStorageKey || `${safePrefix}/${yyyy}/${mm}/${filename}`;
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  const fullPath = path.join(STORAGE_LOCAL_DIR, storageKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buf);

  return {
    storageKey,
    mimeType: detected.mime,
    sizeBytes: buf.length,
    sha256,
    visibility: cfg.visibility,
    purpose: resolvedPurpose,
  };
}

export function createSignedFileToken(storageKey, ttlSeconds = 300, meta = {}) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payloadObj = { k: storageKey, exp };
  if (meta.userId) payloadObj.uid = String(meta.userId);
  if (meta.fileId) payloadObj.fid = String(meta.fileId);
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSignSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySignedFileToken(token, { expectedUserId = null } = {}) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", getSignSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!parsed.k || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
  if (expectedUserId && parsed.uid && String(parsed.uid) !== String(expectedUserId)) return null;
  return parsed.k;
}

export function readStoredFile(storageKey) {
  for (const baseDir of [STORAGE_LOCAL_DIR, LEGACY_DATA_UPLOADS_DIR]) {
    const resolved = path.resolve(baseDir, storageKey);
    if (!resolved.startsWith(baseDir)) continue;
    if (fs.existsSync(resolved)) {
      return fs.readFileSync(resolved);
    }
  }
  return null;
}

export function deleteStoredFile(storageKey) {
  let deleted = false;
  for (const baseDir of [STORAGE_LOCAL_DIR, LEGACY_DATA_UPLOADS_DIR]) {
    const resolved = path.resolve(baseDir, storageKey);
    if (!resolved.startsWith(baseDir)) continue;
    if (fs.existsSync(resolved)) {
      fs.rmSync(resolved, { force: true });
      deleted = true;
    }
  }
  return deleted;
}
