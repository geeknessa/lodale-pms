import crypto from "node:crypto";

const SENSITIVE_KEYS = new Set([
  "password",
  "currentpassword",
  "newpassword",
  "password_hash",
  "token",
  "refreshtoken",
  "accesstoken",
  "identitytoken",
  "nin",
  "nin_ciphertext",
  "nin_hash",
  "secret",
  "authorization",
  "x-paystack-signature",
  "bank_account_number",
  "bankaccountnumber",
  "tax_id",
  "taxid",
  "card",
  "cvv",
  "otp",
  "code",
  "democode",
  "defaultpassword",
  "two_factor_secret_enc",
]);

export function redactSensitive(value, depth = 0) {
  if (depth > 5 || value == null) return value;
  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}...[truncated]` : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((v) => redactSensitive(v, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function requestIdMiddleware(req, res, next) {
  const incoming = req.headers["x-request-id"];
  req.requestId = typeof incoming === "string" && incoming.trim() ? incoming.trim() : crypto.randomUUID();
  res.setHeader("x-request-id", req.requestId);
  next();
}

export function logInfo(event, meta = {}) {
  if (process.env.NODE_ENV === "test") return;
  console.log(JSON.stringify({ level: "info", ts: new Date().toISOString(), event, ...redactSensitive(meta) }));
}

export function logWarn(event, meta = {}) {
  if (process.env.NODE_ENV === "test") return;
  console.warn(JSON.stringify({ level: "warn", ts: new Date().toISOString(), event, ...redactSensitive(meta) }));
}

export function logError(event, meta = {}) {
  console.error(JSON.stringify({ level: "error", ts: new Date().toISOString(), event, ...redactSensitive(meta) }));
}

