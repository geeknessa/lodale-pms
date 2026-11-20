import { getDemoStore, updateDemoStore } from "../demoStore";
import { broadcastDemoSync, nowIso } from "../demoStore/clock";
import { NOTIFICATION_CATALOG } from "./catalog";

function uid(prefix = "notif") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getUserRole(store, userId) {
  const user = (store?.users || []).find((u) => String(u.id) === String(userId));
  return String(user?.primary_role || user?.role || "tenant").toLowerCase();
}

function getUserPrefs(store, userId) {
  const prefs = store?.notificationPreferences?.[userId] || {};
  return {
    in_app: prefs.in_app !== false,
    email: prefs.email !== false,
    sms: prefs.sms === true,
    snoozedCategories: Array.isArray(prefs.snoozedCategories) ? prefs.snoozedCategories : [],
  };
}

export function resolveRecipients(
  store,
  { recipientIds = [], propertyId = null, landlordId = null, actingUserId = null, requiredPermission = null, includeManagers = true }
) {
  const targets = new Set();
  for (const id of recipientIds || []) {
    if (id) targets.add(String(id));
  }

  let resolvedLandlordId = landlordId;
  if (!resolvedLandlordId && propertyId) {
    const prop = (store?.properties || []).find((p) => String(p.id) === String(propertyId));
    if (prop?.landlord_id) resolvedLandlordId = prop.landlord_id;
  }

  if (includeManagers && propertyId) {
    for (const m of store?.managers || []) {
      const mUserId = m.userId || m.user_id;
      const mLandlordId = m.landlordId || m.landlord_id;
      const propIds = Array.isArray(m.propertyIds) ? m.propertyIds : [];
      if (!mUserId) continue;
      if (resolvedLandlordId && mLandlordId && String(mLandlordId) !== String(resolvedLandlordId)) continue;
      if (!propIds.map(String).includes(String(propertyId))) continue;
      if (requiredPermission && Array.isArray(m.permissions) && m.permissions.length > 0) {
        if (!m.permissions.includes(requiredPermission)) continue;
      }
      targets.add(String(mUserId));
    }
  }

  if (actingUserId) {
    targets.delete(String(actingUserId));
  }
  return Array.from(targets);
}

export function notifyInStore(store, eventKey, payload = {}, options = {}) {
  const def = NOTIFICATION_CATALOG[eventKey];
  if (!def) return { store, createdIds: [] };

  const {
    recipientIds = [],
    propertyId = payload.propertyId || null,
    landlordId = payload.landlordId || null,
    actingUserId = null,
    includeManagers = true,
    requiredPermission = def.requiredPermission || null,
    dedupeKey = null,
    allowDuplicate = false,
  } = options;

  const recipients = resolveRecipients(store, {
    recipientIds,
    propertyId,
    landlordId,
    actingUserId,
    requiredPermission,
    includeManagers,
  });

  if (recipients.length === 0) return { store, createdIds: [] };

  const notifications = Array.isArray(store.notifications) ? [...store.notifications] : [];
  const outbox = Array.isArray(store.outbox) ? [...store.outbox] : [];
  const createdIds = [];
  const ts = nowIso();

  for (const userId of recipients) {
    const key = dedupeKey ? `${eventKey}:${userId}:${dedupeKey}` : null;
    if (key && !allowDuplicate) {
      const exists = notifications.some((n) => n.dedupe_key === key);
      if (exists) continue;
    }

    const prefs = getUserPrefs(store, userId);
    if (prefs.snoozedCategories.includes(def.category)) continue;

    const user = (store.users || []).find((u) => String(u.id) === String(userId));
    const role = getUserRole(store, userId);
    const title = typeof def.title === "function" ? def.title(payload) : String(def.title || "Update");
    const message = typeof def.message === "function" ? def.message(payload) : String(def.message || "");
    const link = typeof def.deepLink === "function" ? def.deepLink(role, payload) : null;

    if (prefs.in_app && def.channels.includes("in_app")) {
      const id = uid("notif");
      notifications.unshift({
        id,
        user_id: userId,
        type: def.category,
        category: def.category,
        event_key: eventKey,
        title,
        message,
        link,
        entity_id: payload.applicationId || payload.leaseId || payload.ticketId || payload.invoiceId || payload.receiptId || null,
        property_id: propertyId,
        dedupe_key: key,
        is_read: false,
        created_at: ts,
      });
      createdIds.push(id);
    }

    for (const ch of ["email", "sms"]) {
      if (!def.channels.includes(ch) || !prefs[ch]) continue;
      outbox.unshift({
        id: uid("out"),
        channel: ch,
        recipient_id: userId,
        recipient_name: user?.name || user?.full_name || userId,
        recipient_contact: ch === "email" ? user?.email || "demo@lodale.ng" : user?.phone || "+2348000000000",
        event_key: eventKey,
        category: def.category,
        subject: title,
        body: message,
        link,
        status: "simulated_sent",
        created_at: ts,
      });
    }
  }

  return {
    store: {
      ...store,
      notifications,
      outbox,
    },
    createdIds,
  };
}

export function notify(eventKey, payload = {}, options = {}) {
  let createdIds = [];
  updateDemoStore((store) => {
    const res = notifyInStore(store, eventKey, payload, options);
    createdIds = res.createdIds;
    return res.store;
  });
  if (createdIds.length > 0) {
    broadcastDemoSync("notification");
  }
  return createdIds;
}

export function getOutboxMessages() {
  const store = getDemoStore();
  return Array.isArray(store?.outbox) ? store.outbox : [];
}

