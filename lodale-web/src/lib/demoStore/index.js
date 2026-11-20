import { DEMO_STORE_VERSION, DEMO_ACCOUNTS, seedDemoData } from "./seed.js";

export const DEMO_STORE_KEY = "lodale_demo_v1";
export { DEMO_STORE_VERSION, DEMO_ACCOUNTS };

export function isMockMode() {
  return import.meta.env.VITE_DATA_MODE === "mock";
}

let memoryCache = null;

function readStorage() {
  try {
    const raw = window.localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== DEMO_STORE_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStorage(data) {
  memoryCache = data;
  try {
    window.localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors; memoryCache remains active for the session
  }
}

export function getDemoStore() {
  if (memoryCache && memoryCache.version === DEMO_STORE_VERSION) {
    const fromStorage = readStorage();
    if (fromStorage) {
      memoryCache = fromStorage;
      return memoryCache;
    }
    return memoryCache;
  }
  const existing = readStorage();
  if (existing) {
    memoryCache = existing;
    return memoryCache;
  }
  const fresh = seedDemoData();
  writeStorage(fresh);
  return fresh;
}

export function saveDemoStore(store) {
  writeStorage(store);
  return store;
}

export function updateDemoStore(updater) {
  const current = getDemoStore();
  const next = updater(current) || current;
  writeStorage(next);
  return next;
}

export function resetDemoData() {
  const fresh = seedDemoData();
  writeStorage(fresh);
  return fresh;
}

