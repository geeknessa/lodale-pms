import { NOTIFICATION_CATALOG } from "./catalog.js";
import { renderTemplate } from "./renderer.js";

const HOUR_MS = 3600000;
const DIGEST_WINDOW_MS = 15 * 60000;
const RATE_LIMIT_PER_HOUR = 20;

export const LOCKED_IN_APP_CATEGORIES = new Set(["payments", "security", "receipts"]);

export const NOTIFICATION_CATEGORIES = [
  "applications",
  "leases",
  "receipts",
  "payments",
  "maintenance",
  "chat",
  "managers",
  "properties",
  "reviews",
  "security",
  "system",
  "users",
  "listings",
  "support",
];

function uid(prefix = "notif", currentMs = Date.now()) {
  return `${prefix}-${currentMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getUserRole(store, userId) {
  const user = (store?.users || []).find((u) => String(u.id) === String(userId));
  return String(user?.primary_role || user?.role || "tenant").toLowerCase();
}

function isUserActive(user) {
  if (!user) return false;
  if (user.deleted || user.deleted_at || user.is_suspended) return false;
  const st = String(user.status || "active").toLowerCase();
  return st !== "suspended" && st !== "deleted";
}

function hasManagerPermission(perms, requiredPermission) {
  if (!requiredPermission) return true;
  if (!perms) return true;
  if (Array.isArray(perms)) return perms.length === 0 || perms.includes(requiredPermission);
  if (typeof perms === "object") {
    if (requiredPermission in perms) return Boolean(perms[requiredPermission]);
    if (requiredPermission === "view_applications" && "review_applications" in perms) {
      return Boolean(perms.review_applications);
    }
    if (requiredPermission === "approve_applications" && "decide_applications" in perms) {
      return Boolean(perms.decide_applications);
    }
    return true;
  }
  return true;
}

export function getDefaultPreferences() {
  const matrix = {};
  for (const cat of NOTIFICATION_CATEGORIES) {
    matrix[cat] = {
      in_app: true,
      email: true,
      sms: cat === "security" || cat === "payments" || cat === "receipts",
      whatsapp: false,
    };
  }
  return {
    in_app: true,
    email: true,
    sms: false,
    whatsapp: false,
    quietHoursEnabled: true,
    quietStartHour: 21,
    quietEndHour: 7,
    chatDigest: true,
    snoozedCategories: [],
    matrix,
  };
}

export function getUserNotificationPreferences(store, userId) {
  const defaults = getDefaultPreferences();
  const saved = store?.notificationPreferences?.[userId] || {};
  const mergedMatrix = { ...defaults.matrix, ...(saved.matrix || {}) };
  for (const lockedCat of LOCKED_IN_APP_CATEGORIES) {
    mergedMatrix[lockedCat] = { ...(mergedMatrix[lockedCat] || {}), in_app: true };
  }
  return {
    ...defaults,
    ...saved,
    matrix: mergedMatrix,
    snoozedCategories: Array.isArray(saved.snoozedCategories) ? saved.snoozedCategories : [],
  };
}

export function isQuietHours(prefs, currentMs = Date.now()) {
  if (!prefs?.quietHoursEnabled) return false;
  const hr = new Date(currentMs).getHours();
  const start = Number(prefs.quietStartHour ?? 21);
  const end = Number(prefs.quietEndHour ?? 7);
  if (start > end) {
    return hr >= start || hr < end;
  }
  return hr >= start && hr < end;
}

export function resolveRecipients(
  store,
  {
    recipientIds = [],
    propertyId = null,
    landlordId = null,
    actingUserId = null,
    requiredPermission = null,
    includeManagers = true,
    adminOnly = false,
    excludeLandlord = false,
  }
) {
  const usersById = new Map((store?.users || []).map((u) => [String(u.id), u]));
  const targets = new Set();

  if (adminOnly) {
    for (const u of store?.users || []) {
      const role = String(u.primary_role || u.role || "").toLowerCase();
      if (role === "admin" && isUserActive(u)) targets.add(String(u.id));
    }
  } else {
    for (const id of recipientIds || []) {
      if (!id) continue;
      const u = usersById.get(String(id));
      if (u && !isUserActive(u)) continue;
      targets.add(String(id));
    }
  }

  let resolvedLandlordId = landlordId;
  if (!resolvedLandlordId && propertyId) {
    const prop = (store?.properties || []).find((p) => String(p.id) === String(propertyId));
    if (prop?.landlord_id) resolvedLandlordId = prop.landlord_id;
  }

  if (!adminOnly && !excludeLandlord && resolvedLandlordId) {
    const lu = usersById.get(String(resolvedLandlordId));
    if (!lu || isUserActive(lu)) {
      if (propertyId && recipientIds.includes(resolvedLandlordId)) {
        targets.add(String(resolvedLandlordId));
      }
    }
  }

  if (excludeLandlord && resolvedLandlordId) {
    targets.delete(String(resolvedLandlordId));
  }

  if (!adminOnly && includeManagers && propertyId) {
    for (const m of store?.managers || []) {
      const mUserId = m.userId || m.user_id;
      const mLandlordId = m.landlordId || m.landlord_id;
      const propIds = Array.isArray(m.propertyIds) ? m.propertyIds : [];
      if (!mUserId) continue;
      if (String(m.status || "active").toLowerCase() === "suspended") continue;
      const mu = usersById.get(String(mUserId));
      if (mu && !isUserActive(mu)) continue;
      if (resolvedLandlordId && mLandlordId && String(mLandlordId) !== String(resolvedLandlordId)) continue;
      if (!propIds.map(String).includes(String(propertyId))) continue;
      if (!hasManagerPermission(m.permissions, requiredPermission)) continue;
      targets.add(String(mUserId));
    }
  }

  if (actingUserId) {
    targets.delete(String(actingUserId));
  }
  return Array.from(targets);
}

function getMultiLandlordPrefix(store, userId, landlordId) {
  if (!landlordId) return "";
  const links = (store?.managers || []).filter(
    (m) => String(m.userId || m.user_id) === String(userId) && String(m.status || "active").toLowerCase() !== "suspended"
  );
  if (links.length <= 1) return "";
  const match = links.find((m) => String(m.landlordId || m.landlord_id) === String(landlordId));
  const name = match?.landlordName || (store?.users || []).find((u) => String(u.id) === String(landlordId))?.full_name;
  return name ? `${name}: ` : "";
}

export function notifyInStoreWithClock(store, eventKey, payload = {}, options = {}, currentMs = Date.now()) {
  const def = NOTIFICATION_CATALOG[eventKey];
  if (!def) return { store, createdIds: [], outboxIds: [] };

  const ts = new Date(currentMs).toISOString();
  const {
    recipientIds = [],
    externalRecipients = [],
    propertyId = payload.propertyId || null,
    landlordId = payload.landlordId || null,
    actingUserId = null,
    includeManagers = !def.adminOnly && !def.internalOnly ? true : def.internalOnly,
    requiredPermission = def.requiredPermission || null,
    dedupeKey = null,
    allowDuplicate = false,
    strictTemplates = false,
    excludeLandlord = false,
  } = options;

  let resolvedLandlordId = landlordId;
  if (!resolvedLandlordId && propertyId) {
    const prop = (store?.properties || []).find((p) => String(p.id) === String(propertyId));
    if (prop?.landlord_id) resolvedLandlordId = prop.landlord_id;
  }

  const notifications = Array.isArray(store.notifications) ? [...store.notifications] : [];
  const outbox = Array.isArray(store.outbox) ? [...store.outbox] : [];
  const createdIds = [];
  const outboxIds = [];

  const templateVars = {
    propertyName: "Property",
    unitName: "Unit",
    tenantName: "Applicant",
    actorName: "Team",
    senderName: "Contact",
    landlordName: "Landlord",
    managerName: "Manager",
    guarantorName: "Guarantor",
    userName: "User",
    amountLabel: "₦0",
    invoiceNumber: "INV",
    receiptNumber: "RCP",
    slotLabel: "scheduled time",
    versionLabel: "v1",
    clauseTitle: "Terms",
    title: "Request",
    status: "updated",
    reason: "",
    note: "",
    preview: "New message",
    ...payload,
    eventKey,
  };

  if (def.externalOnly || (externalRecipients && externalRecipients.length > 0)) {
    const baseTitle = renderTemplate(def.title, templateVars, { strict: strictTemplates, maxLen: 60 });
    const baseBody = renderTemplate(def.body, templateVars, { strict: strictTemplates, maxLen: 140 });
    for (const ext of externalRecipients || []) {
      for (const ch of def.channels) {
        if (ch === "in_app") continue;
        const contact = ch === "email" ? ext.email : ext.phone;
        if (!contact) continue;
        const oid = uid("out", currentMs);
        outbox.unshift({
          id: oid,
          notificationId: null,
          channel: ch,
          recipient_id: null,
          recipient_name: ext.name || "Guest",
          recipient_contact: contact,
          event_key: eventKey,
          category: def.category,
          subject: baseTitle,
          body: baseBody,
          link: ext.link || def.deepLink("guest", templateVars).route,
          status: "sent",
          sentAt: ts,
          created_at: ts,
        });
        outboxIds.push(oid);
      }
    }
    if (def.externalOnly) {
      return { store: { ...store, outbox }, createdIds, outboxIds };
    }
  }

  let finalExcludeLandlord = excludeLandlord;
  if (eventKey === "message_received" || eventKey === "chat_message") {
    const actorRole = actingUserId ? getUserRole(store, actingUserId) : "";
    const targetRoles = (recipientIds || []).map((id) => getUserRole(store, id));
    if (
      (actorRole === "manager" && targetRoles.includes("tenant")) ||
      (actorRole === "tenant" && targetRoles.includes("manager"))
    ) {
      finalExcludeLandlord = true;
    }
  }

  const recipients = resolveRecipients(store, {
    recipientIds,
    propertyId,
    landlordId: resolvedLandlordId,
    actingUserId,
    requiredPermission,
    includeManagers,
    adminOnly: def.adminOnly,
    excludeLandlord: finalExcludeLandlord,
  });

  if (recipients.length === 0) {
    return { store: { ...store, outbox }, createdIds, outboxIds };
  }

  for (const userId of recipients) {
    const dKey = dedupeKey
      ? `${eventKey}:${userId}:${dedupeKey}`
      : `${eventKey}:${userId}:${payload.applicationId || payload.leaseId || payload.invoiceId || payload.ticketId || ""}`;
    if (!allowDuplicate && def.dedupeWindowMs > 0) {
      const duplicate = notifications.find(
        (n) =>
          (n.dedupeKey === dKey || n.dedupe_key === dKey) &&
          currentMs - new Date(n.createdAt || n.created_at || 0).getTime() < def.dedupeWindowMs
      );
      if (duplicate) continue;
    }

    const prefs = getUserNotificationPreferences(store, userId);
    if (prefs.snoozedCategories.includes(def.category)) continue;

    const user = (store.users || []).find((u) => String(u.id) === String(userId));
    const role = getUserRole(store, userId);
    const prefix = role === "manager" ? getMultiLandlordPrefix(store, userId, resolvedLandlordId) : "";
    const rawTitle = renderTemplate(def.title, templateVars, { strict: strictTemplates, maxLen: 60 });
    const title = prefix ? `${prefix}${rawTitle}`.slice(0, 60) : rawTitle;
    const bodyText = renderTemplate(def.body, templateVars, { strict: strictTemplates, maxLen: 140 });
    const linkData =
      typeof def.deepLink === "function" ? def.deepLink(role, templateVars) : { route: `/${role}`, openId: null };
    const linkString = linkData.openId
      ? `${linkData.route}${linkData.route.includes("?") ? "&" : "?"}open=${encodeURIComponent(linkData.openId)}`
      : linkData.route;

    const entityRefs = {
      applicationId: payload.applicationId || null,
      leaseId: payload.leaseId || null,
      invoiceId: payload.invoiceId || null,
      receiptId: payload.receiptId || null,
      ticketId: payload.ticketId || null,
      propertyId: propertyId || null,
      threadId: payload.threadId || null,
    };

    let notifId = null;
    const catMatrix = prefs.matrix?.[def.category] || {};
    const allowInApp =
      LOCKED_IN_APP_CATEGORIES.has(def.category) || (prefs.in_app !== false && catMatrix.in_app !== false);

    if (allowInApp && def.channels.includes("in_app")) {
      notifId = uid("notif", currentMs);
      notifications.unshift({
        id: notifId,
        recipientId: userId,
        user_id: userId,
        type: def.category,
        category: def.category,
        eventKey,
        event_key: eventKey,
        title,
        body: bodyText,
        message: bodyText,
        link: linkString,
        linkObj: linkData,
        entityRefs,
        entity_id: linkData.openId,
        property_id: propertyId,
        priority: def.priority,
        dedupeKey: dKey,
        dedupe_key: dKey,
        is_read: false,
        readAt: null,
        deletedAt: null,
        snoozedUntil: null,
        createdAt: ts,
        created_at: ts,
      });
      createdIds.push(notifId);
    }

    const sentLastHour = outbox.filter(
      (o) =>
        String(o.recipient_id) === String(userId) &&
        o.status === "sent" &&
        currentMs - new Date(o.created_at || o.sentAt || 0).getTime() < HOUR_MS
    ).length;

    for (const ch of ["email", "sms", "whatsapp"]) {
      if (!def.channels.includes(ch)) continue;
      const channelEnabled = catMatrix[ch] !== undefined ? Boolean(catMatrix[ch]) : Boolean(prefs[ch]);

      let deliveryStatus = "sent";
      if (!channelEnabled) {
        deliveryStatus = "skipped_by_preference";
      } else if (sentLastHour >= RATE_LIMIT_PER_HOUR) {
        deliveryStatus = "rate_limited";
      } else if ((ch === "sms" || ch === "whatsapp") && def.priority !== "urgent" && isQuietHours(prefs, currentMs)) {
        deliveryStatus = "skipped_quiet_hours";
      } else if (
        (eventKey === "message_received" || eventKey === "chat_message") &&
        prefs.chatDigest &&
        payload.threadId
      ) {
        const recentDigest = outbox.find(
          (o) =>
            String(o.recipient_id) === String(userId) &&
            o.channel === ch &&
            o.thread_id === payload.threadId &&
            o.status === "sent" &&
            currentMs - new Date(o.created_at || 0).getTime() < DIGEST_WINDOW_MS
        );
        if (recentDigest) deliveryStatus = "batched_digest";
      }

      const oid = uid("out", currentMs);
      outbox.unshift({
        id: oid,
        notificationId: notifId,
        channel: ch,
        recipient_id: userId,
        recipient_name: user?.full_name || user?.name || userId,
        recipient_contact: ch === "email" ? user?.email || "demo@lodale.ng" : user?.phone || "+2348000000000",
        event_key: eventKey,
        category: def.category,
        thread_id: payload.threadId || null,
        subject: title,
        body: bodyText,
        link: linkString,
        status: deliveryStatus,
        sentAt: deliveryStatus === "sent" ? ts : null,
        created_at: ts,
      });
      outboxIds.push(oid);
    }
  }

  return {
    store: {
      ...store,
      notifications,
      outbox,
    },
    createdIds,
    outboxIds,
  };
}

