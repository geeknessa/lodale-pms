import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const BACKEND_ENV_PATH = path.resolve(__dirname, "../../.env");

dotenv.config({ path: BACKEND_ENV_PATH });

function maskKey(val) {
  if (!val) return "missing";
  const prefixMatch = String(val).match(/^(sk_test_|pk_test_|sk_live_|pk_live_)/);
  const prefix = prefixMatch ? prefixMatch[1] : "set_";
  return `defined (${prefix}...${String(val).slice(-4)})`;
}

function getPaystackMode(secretKey) {
  if (!secretKey) return "none";
  if (String(secretKey).startsWith("sk_live_")) return "live";
  if (String(secretKey).startsWith("sk_test_")) return "test";
  return "none";
}

function parseDbName(urlStr) {
  if (!urlStr) return "missing";
  try {
    return new URL(urlStr).pathname.replace(/^\//, "") || "unknown";
  } catch {
    return "invalid_url";
  }
}

export function getMaskedHealthConfig() {
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY || "";
  const mode = getPaystackMode(paystackSecret);
  const paymentsProvider = (process.env.PAYMENTS_PROVIDER || (paystackSecret ? "paystack" : "fake")).toLowerCase();
  const identityProvider = (process.env.IDENTITY_PROVIDER || "mock").toLowerCase();
  return {
    paystack: {
      configured: Boolean(paystackSecret),
      mode,
    },
    identity: identityProvider,
    payments: paymentsProvider,
    nodeEnv: process.env.NODE_ENV || "development",
    database: parseDbName(process.env.DATABASE_URL),
  };
}

export function validateAndReportEnv() {
  const missing = [];
  const forbidden = [];
  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
  if (process.env.NODE_ENV === "production") {
    if (!process.env.JWT_SECRET) missing.push("JWT_SECRET");
    const payProv = (process.env.PAYMENTS_PROVIDER || "paystack").toLowerCase();
    if (payProv === "fake" || payProv === "mock") {
      forbidden.push(`PAYMENTS_PROVIDER=${payProv} is forbidden in production (use paystack)`);
    }
    if (!process.env.PAYSTACK_SECRET_KEY) {
      missing.push("PAYSTACK_SECRET_KEY");
    }
    const idProv = (process.env.IDENTITY_PROVIDER || "real").toLowerCase();
    if (idProv !== "real") {
      forbidden.push(`IDENTITY_PROVIDER=${idProv} is forbidden in production (use real)`);
    }
    if (!process.env.IDENTITY_API_URL) missing.push("IDENTITY_API_URL");
    if (!process.env.IDENTITY_API_KEY) missing.push("IDENTITY_API_KEY");
  }
  if (missing.length > 0) {
    console.error(`[ENV ERROR] Missing required backend environment variables (loaded from ${BACKEND_ENV_PATH}): ${missing.join(", ")}`);
    process.exit(1);
  }
  if (forbidden.length > 0) {
    console.error(`[ENV ERROR] Forbidden production configuration: ${forbidden.join("; ")}`);
    process.exit(1);
  }

  const cfg = getMaskedHealthConfig();
  if (process.env.NODE_ENV !== "test") {
    console.log(
      "[Lodale Backend Config]",
      JSON.stringify({
        envFile: BACKEND_ENV_PATH,
        nodeEnv: cfg.nodeEnv,
        database: cfg.database,
        paymentsProvider: cfg.payments,
        identityProvider: cfg.identity,
        PAYSTACK_SECRET_KEY: maskKey(process.env.PAYSTACK_SECRET_KEY),
        PAYSTACK_PUBLIC_KEY: maskKey(process.env.PAYSTACK_PUBLIC_KEY),
        JWT_SECRET: process.env.JWT_SECRET ? "defined" : "missing",
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ? "defined" : "missing",
        NIN_HASH_SECRET: process.env.NIN_HASH_SECRET ? "defined" : "missing",
      })
    );
    if (process.env.PAYSTACK_SECRET_KEY && cfg.payments === "fake") {
      console.warn(
        "[WARN] PAYSTACK_SECRET_KEY is configured, but PAYMENTS_PROVIDER=fake! Set PAYMENTS_PROVIDER=paystack in backend/.env to use Paystack."
      );
    }
  }
}

validateAndReportEnv();
