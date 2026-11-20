import test from "node:test";
import assert from "node:assert/strict";
import { renderTemplate, formatRelativeTime } from "./renderer.js";
import { NOTIFICATION_CATALOG } from "./catalog.js";
import { resolveRecipients, notifyInStoreWithClock } from "./engine.js";

test("renderTemplate throws in strict mode on missing variable and falls back safely in production mode", () => {
  assert.throws(() => renderTemplate("Hello {{missingVar}}", {}, { strict: true }), /Missing template variable/);
  const prod = renderTemplate("Hello {{missingVar}}", {}, { strict: false, fallback: "Safe fallback" });
  assert.equal(prod.includes("{{"), false);
  assert.equal(prod.includes("undefined"), false);
});

test("Every event in NOTIFICATION_CATALOG renders with no leftover variables and enforces 60/140 char limits", () => {
  const sampleVars = {
    propertyName: "Palm City",
    unitName: "Unit 2",
    tenantName: "Tunde Alabi",
    actorName: "Chinedu Okeke",
    senderName: "Deji Adeyemi",
    landlordName: "Deji Adeyemi",
    managerName: "Chinedu Okeke",
    guarantorName: "Mrs. Shade Alabi",
    userName: "Babajide Adeyemi",
    amountLabel: "₦350,000",
    invoiceNumber: "INV-2026-1001",
    receiptNumber: "RCP-2026-0001",
    slotLabel: "22 Nov 2026, 10:00 AM",
    versionLabel: "v2",
    clauseTitle: "Rent Clause",
    title: "Generator Fault",
    status: "in progress",
    reason: "Incomplete documents",
    note: "Please upload bank statement",
    preview: "Checking on the plumber",
    startDate: "1 Dec 2026",
    searchName: "Abuja 2BR",
    device: "Chrome on Windows",
    target: "Approve maintenance cost",
    assigneeName: "Abuja Rapid Plumbers",
    serviceName: "Paystack",
    threadId: "thr-1",
  };

  for (const [key, def] of Object.entries(NOTIFICATION_CATALOG)) {
    const title = renderTemplate(def.title, sampleVars, { strict: true, maxLen: 60 });
    const body = renderTemplate(def.body, sampleVars, { strict: true, maxLen: 140 });
    assert.ok(title.length > 0 && title.length <= 60, `${key} title invalid length: ${title}`);
    assert.ok(body.length > 0 && body.length <= 140, `${key} body invalid length: ${body}`);
    assert.equal(title.includes("{{"), false, `${key} title has raw variable`);
    assert.equal(body.includes("{{"), false, `${key} body has raw variable`);
    assert.equal(title.includes("undefined"), false, `${key} title has undefined`);
    assert.equal(body.includes("undefined"), false, `${key} body has undefined`);
  }
});

test("Recipient resolver enforces actor exclusion, manager scope & permissions, suspended users, and manager-tenant chat privacy", () => {
  const store = {
    users: [
      { id: "usr-landlord", role: "landlord", full_name: "Deji Adeyemi", email: "deji@lodale.ng", status: "active" },
      { id: "usr-mgr-ok", role: "manager", full_name: "Chinedu Okeke", email: "chinedu@lodale.ng", status: "active" },
      { id: "usr-mgr-no-perm", role: "manager", full_name: "Ngozi Mgr", email: "ngozi@lodale.ng", status: "active" },
      { id: "usr-mgr-susp", role: "manager", full_name: "Suspended Mgr", email: "susp@lodale.ng", status: "suspended" },
      { id: "usr-tenant", role: "tenant", full_name: "Tunde Alabi", email: "tunde@lodale.ng", status: "active" },
      { id: "usr-admin", role: "admin", full_name: "Admin", email: "admin@lodale.ng", status: "active" },
    ],
    properties: [{ id: "prop-1", landlord_id: "usr-landlord", name: "Palm City" }],
    managers: [
      { userId: "usr-mgr-ok", landlordId: "usr-landlord", landlordName: "Deji Adeyemi", propertyIds: ["prop-1"], permissions: { view_applications: true, handle_maintenance: true }, status: "Active" },
      { userId: "usr-mgr-ok", landlordId: "usr-landlord-2", landlordName: "Ngozi Eze", propertyIds: ["prop-2"], permissions: { view_applications: true }, status: "Active" },
      { userId: "usr-mgr-no-perm", landlordId: "usr-landlord", propertyIds: ["prop-1"], permissions: { view_applications: false }, status: "Active" },
      { userId: "usr-mgr-susp", landlordId: "usr-landlord", propertyIds: ["prop-1"], permissions: { view_applications: true }, status: "Active" },
    ],
    notifications: [],
    outbox: [],
    notificationPreferences: {},
  };

  const recips = resolveRecipients(store, {
    recipientIds: ["usr-landlord", "usr-tenant"],
    propertyId: "prop-1",
    actingUserId: "usr-tenant",
    requiredPermission: "view_applications",
    includeManagers: true,
  });
  assert.deepEqual(recips.sort(), ["usr-landlord", "usr-mgr-ok"]);

  const resApp = notifyInStoreWithClock(
    store,
    "application_submitted",
    { applicationId: "app-1", propertyId: "prop-1", propertyName: "Palm City", unitName: "Unit 2", tenantName: "Tunde Alabi" },
    { recipientIds: ["usr-landlord"], propertyId: "prop-1", actingUserId: "usr-tenant" }
  );
  const mgrNotif = resApp.store.notifications.find((n) => n.recipientId === "usr-mgr-ok");
  assert.ok(mgrNotif.title.startsWith("Deji Adeyemi: "));

  const resChat = notifyInStoreWithClock(
    store,
    "message_received",
    { threadId: "thr-1", propertyId: "prop-1", senderName: "Chinedu Okeke", preview: "Gate code is 1234" },
    { recipientIds: ["usr-tenant", "usr-landlord"], propertyId: "prop-1", actingUserId: "usr-mgr-ok" }
  );
  assert.equal(resChat.store.notifications.some((n) => n.recipientId === "usr-landlord"), false);
  assert.equal(resChat.store.notifications.some((n) => n.recipientId === "usr-tenant"), true);

  const resExt = notifyInStoreWithClock(
    store,
    "guarantor_invited",
    { tenantName: "Tunde Alabi", propertyName: "Palm City" },
    { externalRecipients: [{ name: "Shade Alabi", email: "shade@example.com", phone: "+2348054445566" }] }
  );
  assert.equal(resExt.createdIds.length, 0);
  assert.equal(resExt.outboxIds.length, 2);
});

test("Quiet hours hold non-urgent SMS/WhatsApp while urgent bypasses, and chat digest batches per thread", () => {
  const nightMs = new Date(2026, 10, 20, 23, 30, 0).getTime(); // 23:30 local time (quiet hours)
  const store = {
    users: [{ id: "usr-1", role: "landlord", full_name: "Deji", email: "deji@lodale.ng", phone: "+234800", status: "active" }],
    properties: [{ id: "prop-1", landlord_id: "usr-1", name: "Palm City" }],
    managers: [],
    notifications: [],
    outbox: [],
    notificationPreferences: {
      "usr-1": {
        quietHoursEnabled: true,
        quietStartHour: 21,
        quietEndHour: 7,
        chatDigest: true,
        matrix: {
          applications: { in_app: true, email: true, sms: true, whatsapp: false },
          maintenance: { in_app: true, email: true, sms: true, whatsapp: false },
          chat: { in_app: true, email: true, sms: true, whatsapp: false },
        },
      },
    },
  };

  // Non-urgent SMS during quiet hours -> skipped_quiet_hours
  const r1 = notifyInStoreWithClock(
    store,
    "application_submitted",
    { applicationId: "app-1", propertyId: "prop-1", propertyName: "Palm City", unitName: "Unit 1", tenantName: "Tunde" },
    { recipientIds: ["usr-1"], includeManagers: false },
    nightMs
  );
  const smsApp = r1.store.outbox.find((o) => o.channel === "sms" && o.event_key === "application_submitted");
  assert.equal(smsApp.status, "skipped_quiet_hours");

  // Urgent maintenance during quiet hours -> sent!
  const r2 = notifyInStoreWithClock(
    r1.store,
    "request_created",
    { ticketId: "t-1", propertyId: "prop-1", propertyName: "Palm City", tenantName: "Tunde", title: "Burst Pipe" },
    { recipientIds: ["usr-1"], includeManagers: false },
    nightMs
  );
  const smsUrgent = r2.store.outbox.find((o) => o.channel === "sms" && o.event_key === "request_created");
  assert.equal(smsUrgent.status, "sent");

  // Dedupe prevents duplicate notification within dedupe window
  const rDedupe = notifyInStoreWithClock(
    r2.store,
    "request_created",
    { ticketId: "t-1", propertyId: "prop-1", propertyName: "Palm City", tenantName: "Tunde", title: "Burst Pipe" },
    { recipientIds: ["usr-1"], includeManagers: false },
    nightMs + 1000
  );
  assert.equal(rDedupe.createdIds.length, 0);

  // Chat digest batching (daytime): 1st email sent, 2nd within 15 min batched_digest
  const dayMs = new Date(2026, 10, 20, 14, 0, 0).getTime();
  const c1 = notifyInStoreWithClock(
    r2.store,
    "message_received",
    { threadId: "thr-99", senderName: "Tunde", preview: "Hi 1" },
    { recipientIds: ["usr-1"], includeManagers: false, dedupeKey: "m1" },
    dayMs
  );
  const c2 = notifyInStoreWithClock(
    c1.store,
    "message_received",
    { threadId: "thr-99", senderName: "Tunde", preview: "Hi 2" },
    { recipientIds: ["usr-1"], includeManagers: false, dedupeKey: "m2" },
    dayMs + 60000
  );
  const chatEmails = c2.store.outbox.filter((o) => o.channel === "email" && o.thread_id === "thr-99");
  assert.equal(chatEmails.some((o) => o.status === "sent"), true);
  assert.equal(chatEmails.some((o) => o.status === "batched_digest"), true);
});

test("formatRelativeTime returns human relative strings", () => {
  const base = Date.UTC(2026, 10, 20, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(base - 20000).toISOString(), base), "Just now");
  assert.equal(formatRelativeTime(new Date(base - 5 * 60000).toISOString(), base), "5 min ago");
  assert.equal(formatRelativeTime(new Date(base - 2 * 3600000).toISOString(), base), "2 hr ago");
});
