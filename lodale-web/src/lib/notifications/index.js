import { getDemoStore, updateDemoStore } from "../demoStore/index.js";
import { broadcastDemoSync, now } from "../demoStore/clock.js";
import {
  LOCKED_IN_APP_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  getDefaultPreferences,
  getUserNotificationPreferences,
  isQuietHours,
  notifyInStoreWithClock,
  resolveRecipients,
} from "./engine.js";

export {
  LOCKED_IN_APP_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  getDefaultPreferences,
  getUserNotificationPreferences,
  isQuietHours,
  resolveRecipients,
};

export function notifyInStore(store, eventKey, payload = {}, options = {}) {
  return notifyInStoreWithClock(store, eventKey, payload, options, now());
}

export function notify(eventKey, payload = {}, options = {}) {
  let result = { createdIds: [], outboxIds: [] };
  updateDemoStore((store) => {
    const res = notifyInStore(store, eventKey, payload, options);
    result = { createdIds: res.createdIds, outboxIds: res.outboxIds };
    return res.store;
  });
  if (result.createdIds.length > 0 || result.outboxIds.length > 0) {
    broadcastDemoSync("notification");
  }
  return result.createdIds;
}

export function getOutboxMessages() {
  const store = getDemoStore();
  return Array.isArray(store?.outbox) ? store.outbox : [];
}

export function clearOutboxMessages() {
  updateDemoStore((store) => ({ ...store, outbox: [] }));
  broadcastDemoSync("outbox");
}

export function saveUserNotificationPreferences(userId, prefs) {
  updateDemoStore((store) => ({
    ...store,
    notificationPreferences: {
      ...(store.notificationPreferences || {}),
      [userId]: prefs,
    },
  }));
  broadcastDemoSync("preferences");
}

export function snoozeNotification(userId, notifId, untilIso) {
  updateDemoStore((store) => ({
    ...store,
    notifications: (store.notifications || []).map((n) =>
      String(n.id) === String(notifId) && String(n.user_id || n.recipientId) === String(userId)
        ? { ...n, snoozedUntil: untilIso }
        : n
    ),
  }));
  broadcastDemoSync("notification");
}
