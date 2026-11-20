import { STORAGE_SCHEMA_VERSION } from "./mode";
import { triggerToast } from "../context/ToastContext";

const STORAGE_VERSION_KEY = "lodale_storage_version";

function clearAppCookies() {
  if (typeof document === "undefined" || !document.cookie) return;
  const cookies = document.cookie.split(";");
  for (const raw of cookies) {
    const eqPos = raw.indexOf("=");
    const name = (eqPos > -1 ? raw.slice(0, eqPos) : raw).trim();
    if (!name) continue;
    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
  }
}

async function clearIndexedDb() {
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return;
  try {
    const dbs = await indexedDB.databases();
    await Promise.all(
      (dbs || [])
        .map((db) => db?.name)
        .filter(Boolean)
        .map(
          (name) =>
            new Promise((resolve) => {
              try {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              } catch {
                resolve();
              }
            })
        )
    );
  } catch {
    // ignore browser restrictions
  }
}

async function clearCaches() {
  if (typeof caches === "undefined" || typeof caches.keys !== "function") return;
  try {
    const keys = await caches.keys();
    await Promise.all((keys || []).map((k) => caches.delete(k).catch(() => {})));
  } catch {
    // ignore
  }
}

async function unregisterServiceWorkers() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all((regs || []).map((reg) => reg.unregister().catch(() => {})));
  } catch {
    // ignore
  }
}

/**
 * Completely erase browser-local Lodale state and navigate to /login.
 */
export async function resetApp({ redirectTo = "/login" } = {}) {
  try {
    localStorage.clear();
  } catch {
    // ignore
  }
  try {
    sessionStorage.clear();
  } catch {
    // ignore
  }
  clearAppCookies();
  await Promise.all([clearIndexedDb(), clearCaches(), unregisterServiceWorkers()]);
  try {
    localStorage.setItem(STORAGE_VERSION_KEY, STORAGE_SCHEMA_VERSION);
  } catch {
    // ignore
  }
  if (redirectTo && typeof window !== "undefined") {
    window.location.assign(redirectTo);
  }
}

/**
 * Checks localStorage schema version on app boot.
 * If an older version is detected, wipes stale browser storage once and notifies the user.
 */
export function checkStorageVersion() {
  if (typeof window === "undefined") return false;
  try {
    const stored = localStorage.getItem(STORAGE_VERSION_KEY);
    if (stored === STORAGE_SCHEMA_VERSION) return false;
    const hadPriorData = localStorage.length > 0 || sessionStorage.length > 0;
    if (stored && stored !== STORAGE_SCHEMA_VERSION) {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem(STORAGE_VERSION_KEY, STORAGE_SCHEMA_VERSION);
      triggerToast("Local cache was cleared after an update.", "info");
      return true;
    }
    if (!stored && hadPriorData) {
      // First run after introducing schema versioning: stamp without breaking active session
      localStorage.setItem(STORAGE_VERSION_KEY, STORAGE_SCHEMA_VERSION);
      return false;
    }
    localStorage.setItem(STORAGE_VERSION_KEY, STORAGE_SCHEMA_VERSION);
    return false;
  } catch {
    return false;
  }
}
