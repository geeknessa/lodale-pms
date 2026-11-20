import { getDemoStore, updateDemoStore } from "./index.js";

const SYNC_CHANNEL = "lodale_demo_sync";

export function broadcastDemoSync(reason = "update") {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.postMessage({ reason, at: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted environments
  }
}

export function getDemoClockOffsetMs() {
  const store = getDemoStore();
  return Number(store?.demoClockOffsetMs || 0);
}

export function now() {
  return Date.now() + getDemoClockOffsetMs();
}

export function nowDate() {
  return new Date(now());
}

export function nowIso() {
  return new Date(now()).toISOString();
}

export function advanceDemoTime(ms) {
  const delta = Number(ms || 0);
  updateDemoStore((store) => ({
    ...store,
    demoClockOffsetMs: Number(store.demoClockOffsetMs || 0) + delta,
  }));
  broadcastDemoSync("clock");
  return nowIso();
}

export function jumpToDate(isoString) {
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return nowIso();
  const offset = targetMs - Date.now();
  updateDemoStore((store) => ({
    ...store,
    demoClockOffsetMs: offset,
  }));
  broadcastDemoSync("clock");
  return nowIso();
}

export function resetDemoTime() {
  updateDemoStore((store) => ({
    ...store,
    demoClockOffsetMs: 0,
  }));
  broadcastDemoSync("clock");
  return nowIso();
}

