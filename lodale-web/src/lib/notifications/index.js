import { now } from "../time.js";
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
