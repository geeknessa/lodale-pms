import { apiClient } from "../lib/apiClient";
import { IS_LIVE_MODE } from "../lib/mode";
import { mockLookupNin } from "./mock/identityMock";

const ATTEMPTS_KEY = "lodale_nin_attempts_v1";
const DOWN_SIM_KEY = "lodale_identity_service_down_sim";
const MAX_DAILY_ATTEMPTS = 3;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function readAttempts() {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed.date !== todayKey()) return { date: todayKey(), count: 0 };
    return { date: parsed.date, count: Number(parsed.count || 0) };
  } catch {
    return { date: todayKey(), count: 0 };
  }
}

function incrementAttempts() {
  const cur = readAttempts();
  const next = { date: todayKey(), count: cur.count + 1 };
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next.count;
}

export function getRemainingNinLookups() {
  return Math.max(0, MAX_DAILY_ATTEMPTS - readAttempts().count);
}

export function isIdentityServiceDownSimulated() {
  if (!import.meta.env.DEV) return false;
  try {
    return localStorage.getItem(DOWN_SIM_KEY) === "true";
  } catch {
    return false;
  }
}

export function setIdentityServiceDownSimulated(down) {
  try {
    localStorage.setItem(DOWN_SIM_KEY, String(Boolean(down)));
  } catch {
    // ignore
  }
}

export const identityService = {
  async lookupNin(nin) {
    const clean = String(nin || "").replace(/\D/g, "");
    if (!/^\d{11}$/.test(clean)) {
      const err = new Error("Enter a valid 11-digit NIN.");
      err.code = "INVALID_NIN";
      throw err;
    }

    if (isIdentityServiceDownSimulated()) {
      const err = new Error("Verification service is temporarily unavailable on our side.");
      err.code = "SERVICE_UNAVAILABLE";
      throw err;
    }

    const attempts = readAttempts();
    if (attempts.count >= MAX_DAILY_ATTEMPTS) {
      const err = new Error("You have used all 3 NIN lookups allowed today on this device. Try again tomorrow or contact support.");
      err.code = "TOO_MANY_ATTEMPTS";
      throw err;
    }

    incrementAttempts();

    const provider = String(import.meta.env.VITE_IDENTITY_PROVIDER || "mock").toLowerCase();
    if (IS_LIVE_MODE || provider === "real") {
      try {
        const data = await apiClient("/identity/nin-lookup", {
          method: "POST",
          body: { nin: clean },
        });
        if (!data?.fullName) {
          const err = new Error("NIN not found.");
          err.code = "NOT_FOUND";
          throw err;
        }
        return { fullName: data.fullName, identityToken: data.identityToken };
      } catch (e) {
        if (!e.code && (e.status >= 500 || e.message?.includes("fetch"))) {
          e.code = "SERVICE_UNAVAILABLE";
        }
        throw e;
      }
    }

    return mockLookupNin(clean);
  },
};

