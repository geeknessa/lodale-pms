const SOUND_PREF_PREFIX = "lodale_notif_sound_";
const MIN_INTERVAL_MS = 10_000;

let hasUserGesture = false;
let gestureListenerAttached = false;
let lastPlayedAt = 0;

function markGesture() {
  hasUserGesture = true;
}

export function registerSoundGestureListener() {
  if (typeof window === "undefined" || gestureListenerAttached) return;
  gestureListenerAttached = true;
  window.addEventListener("pointerdown", markGesture, { passive: true });
  window.addEventListener("keydown", markGesture, { passive: true });
}

export function isSoundEnabled(userId) {
  if (typeof window === "undefined") return false;
  try {
    const key = `${SOUND_PREF_PREFIX}${userId || "default"}`;
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export function setSoundEnabled(userId, enabled) {
  if (typeof window === "undefined") return;
  try {
    const key = `${SOUND_PREF_PREFIX}${userId || "default"}`;
    window.localStorage.setItem(key, enabled ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

export function resetSoundThrottleForTests() {
  lastPlayedAt = 0;
}

function playTone(ctx, startOffsetSec, freqHz, durationSec, peakGain = 0.08) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, ctx.currentTime + startOffsetSec);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffsetSec);
  gain.gain.exponentialRampToValueAtTime(peakGain, ctx.currentTime + startOffsetSec + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffsetSec + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffsetSec);
  osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.02);
}

/**
 * Play a short, soft Web Audio notification beep.
 * - OFF by default (must be enabled via setSoundEnabled)
 * - Rate-limited to at most once every 10 seconds
 * - Requires prior user gesture
 * - Never plays for own actions (actorId === userId)
 */
export function playNotificationSound({ urgent = false, userId, actorId } = {}) {
  if (typeof window === "undefined") return false;
  if (!isSoundEnabled(userId)) return false;
  if (actorId && userId && String(actorId) === String(userId)) return false;
  if (!hasUserGesture) return false;

  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < MIN_INTERVAL_MS) return false;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
    if (urgent) {
      playTone(ctx, 0, 880, 0.11, 0.09);
      playTone(ctx, 0.15, 1046.5, 0.14, 0.09);
    } else {
      playTone(ctx, 0, 740, 0.13, 0.07);
    }
    lastPlayedAt = nowMs;
    setTimeout(() => {
      if (typeof ctx.close === "function") ctx.close().catch(() => {});
    }, 600);
    return true;
  } catch {
    return false;
  }
}
