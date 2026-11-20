import { updateDemoStore } from "../demoStore";
import { broadcastDemoSync, now, nowIso } from "../demoStore/clock";
import { notifyInStore } from "./index";

const HOUR_MS = 3600000;
const DAY_MS = 86400000;

export function scheduleJobInStore(store, { id, eventKey, payload, options = {}, dueAt, cancelOnEntityId = null }) {
  const jobs = Array.isArray(store.scheduledJobs) ? [...store.scheduledJobs] : [];
  const jobId = id || `job-${eventKey}-${cancelOnEntityId || now().toString(36)}`;
  if (!jobs.some((j) => j.id === jobId && j.status === "pending")) {
    jobs.push({
      id: jobId,
      eventKey,
      payload,
      options,
      dueAt,
      cancelOnEntityId,
      status: "pending",
      createdAt: nowIso(),
    });
  }
  return { ...store, scheduledJobs: jobs };
}

export function cancelJobsForEntityInStore(store, entityId) {
  if (!entityId || !Array.isArray(store.scheduledJobs)) return store;
  const target = String(entityId);
  return {
    ...store,
    scheduledJobs: store.scheduledJobs.map((j) =>
      String(j.cancelOnEntityId) === target && j.status === "pending"
        ? { ...j, status: "cancelled", cancelledAt: nowIso() }
        : j
    ),
  };
}

export function runDueJobs() {
  const currentMs = now();
  const currentIso = nowIso();
  const jobsTriggered = [];

  updateDemoStore((prevStore) => {
    let store = {
      ...prevStore,
      applications: Array.isArray(prevStore.applications) ? [...prevStore.applications] : [],
      viewings: Array.isArray(prevStore.viewings) ? [...prevStore.viewings] : [],
      guarantors: Array.isArray(prevStore.guarantors) ? [...prevStore.guarantors] : [],
      invoices: Array.isArray(prevStore.invoices) ? [...prevStore.invoices] : [],
      leases: Array.isArray(prevStore.leases) ? [...prevStore.leases] : [],
      properties: Array.isArray(prevStore.properties) ? [...prevStore.properties] : [],
      scheduledJobs: Array.isArray(prevStore.scheduledJobs) ? [...prevStore.scheduledJobs] : [],
    };

    const emit = (eventKey, payload, options) => {
      const res = notifyInStore(store, eventKey, payload, options);
      store = res.store;
      if (res.createdIds.length > 0) jobsTriggered.push(`${eventKey}:${options.dedupeKey || ""}`);
    };

    // 0. Process explicit scheduledJobs table
    for (let i = 0; i < store.scheduledJobs.length; i += 1) {
      const job = store.scheduledJobs[i];
      if (job.status !== "pending" || !job.dueAt) continue;
      if (new Date(job.dueAt).getTime() <= currentMs) {
        emit(job.eventKey, job.payload, { ...(job.options || {}), dedupeKey: job.id });
        store.scheduledJobs[i] = { ...job, status: "completed", completedAt: currentIso };
      }
    }

    // 1. Viewing reminders (24h & 2h before confirmed slot)
    for (const v of store.viewings) {
      if (v.status !== "confirmed" || !v.confirmed_slot) continue;
      const slotMs = new Date(v.confirmed_slot).getTime();
      if (Number.isNaN(slotMs)) continue;
      const diff = slotMs - currentMs;
      if (diff > 0 && diff <= 24 * HOUR_MS) {
        emit(
          "viewing_reminder_24h",
          { viewingId: v.id, applicationId: v.application_id, propertyId: v.property_id, propertyName: v.property_name, slotLabel: v.confirmed_slot },
          { recipientIds: [v.tenant_id, v.landlord_id], propertyId: v.property_id, dedupeKey: `viewing-24h-${v.id}` }
        );
      }
      if (diff > 0 && diff <= 2 * HOUR_MS) {
        emit(
          "viewing_reminder_2h",
          { viewingId: v.id, applicationId: v.application_id, propertyId: v.property_id, propertyName: v.property_name, slotLabel: v.confirmed_slot },
          { recipientIds: [v.tenant_id], includeManagers: false, dedupeKey: `viewing-2h-${v.id}` }
        );
      }
    }

    // 2. Guarantor reminders (48h) & expiry (5 days)
    for (let i = 0; i < store.guarantors.length; i += 1) {
      const g = store.guarantors[i];
      if (g.status !== "pending" || !g.created_at) continue;
      const age = currentMs - new Date(g.created_at).getTime();
      if (age >= 5 * DAY_MS) {
        store.guarantors[i] = { ...g, status: "expired", expired_at: currentIso };
        emit(
          "guarantor_expired",
          { applicationId: g.application_id, propertyId: g.property_id, propertyName: g.property_name, guarantorName: g.name },
          { recipientIds: [g.tenant_id], includeManagers: false, dedupeKey: `guarantor-exp-${g.id}` }
        );
      } else if (age >= 48 * HOUR_MS) {
        emit(
          "guarantor_reminder_48h",
          { applicationId: g.application_id, propertyId: g.property_id, propertyName: g.property_name, guarantorName: g.name },
          { recipientIds: [g.tenant_id], includeManagers: false, dedupeKey: `guarantor-48h-${g.id}` }
        );
      }
    }

    // 3. Offer reminders (48h / 12h remaining) & expiry (72h)
    for (let i = 0; i < store.applications.length; i += 1) {
      const app = store.applications[i];
      const st = String(app.status || "").toLowerCase();
      if (!["approved", "offer_sent"].includes(st) || !app.offer_expires_at) continue;
      const expMs = new Date(app.offer_expires_at).getTime();
      if (Number.isNaN(expMs)) continue;
      const remaining = expMs - currentMs;

      if (remaining <= 0) {
        store.applications[i] = { ...app, status: "offer_expired", offer_expired_at: currentIso, updated_at: currentIso };
        emit(
          "offer_expired",
          { applicationId: app.id, propertyId: app.property_id, propertyName: app.property_name || "Property" },
          { recipientIds: [app.tenant_id, app.landlord_id], propertyId: app.property_id, dedupeKey: `offer-exp-${app.id}` }
        );
      } else if (remaining <= 12 * HOUR_MS) {
        emit(
          "offer_reminder_12h",
          { applicationId: app.id, propertyId: app.property_id, propertyName: app.property_name || "Property" },
          { recipientIds: [app.tenant_id], includeManagers: false, dedupeKey: `offer-12h-${app.id}` }
        );
      } else if (remaining <= 48 * HOUR_MS) {
        emit(
          "offer_reminder_48h",
          { applicationId: app.id, propertyId: app.property_id, propertyName: app.property_name || "Property" },
          { recipientIds: [app.tenant_id], includeManagers: false, dedupeKey: `offer-48h-${app.id}` }
        );
      }
    }

    // 4. Invoices due 7d, 1d, today, overdue (+3d/+7d repeats)
    for (let i = 0; i < store.invoices.length; i += 1) {
      const inv = store.invoices[i];
      const st = String(inv.status || "").toLowerCase();
      if (["paid", "void"].includes(st) || !(inv.due_date || inv.dueDate)) continue;
      const dueMs = new Date(inv.due_date || inv.dueDate).getTime();
      if (Number.isNaN(dueMs)) continue;
      const diff = dueMs - currentMs;
      const payload = {
        invoiceId: inv.id,
        invoiceNumber: inv.invoice_number || inv.invoiceNumber || inv.id,
        propertyId: inv.property_id,
        propertyName: inv.property_name || "Property",
        amountLabel: inv.amount ? `₦${Number(inv.amount).toLocaleString("en-NG")}` : "₦0",
      };

      if (currentMs - dueMs > DAY_MS) {
        if (st === "pending") {
          store.invoices[i] = { ...inv, status: "overdue", updated_at: currentIso };
        }
        const daysOver = Math.floor((currentMs - dueMs) / DAY_MS);
        const bucket = daysOver >= 7 ? "7d" : daysOver >= 3 ? "3d" : "1d";
        emit("invoice_overdue", payload, {
          recipientIds: [inv.tenant_id, inv.landlord_id],
          propertyId: inv.property_id,
          dedupeKey: `inv-overdue-${inv.id}-${bucket}`,
        });
      } else if (diff >= 0 && diff <= DAY_MS) {
        emit("invoice_due_today", payload, { recipientIds: [inv.tenant_id], includeManagers: false, dedupeKey: `inv-due-today-${inv.id}` });
      } else if (diff > DAY_MS && diff <= 2 * DAY_MS) {
        emit("invoice_due_1d", payload, { recipientIds: [inv.tenant_id], includeManagers: false, dedupeKey: `inv-due-1d-${inv.id}` });
      } else if (diff > 2 * DAY_MS && diff <= 7 * DAY_MS) {
        emit("invoice_due_7d", payload, { recipientIds: [inv.tenant_id], includeManagers: false, dedupeKey: `inv-due-7d-${inv.id}` });
      }
    }

    // 5. Lease expiring 90d / 30d & start activation
    for (let i = 0; i < store.leases.length; i += 1) {
      const lease = store.leases[i];
      if (lease.end_date && String(lease.status).toLowerCase() === "active") {
        const daysLeft = Math.ceil((new Date(lease.end_date).getTime() - currentMs) / DAY_MS);
        if (daysLeft > 0 && daysLeft <= 30) {
          emit(
            "lease_expiring_30d",
            { leaseId: lease.id, propertyId: lease.property_id, propertyName: lease.property_name || "Property" },
            { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id, dedupeKey: `lease-exp-30-${lease.id}` }
          );
        } else if (daysLeft > 30 && daysLeft <= 90) {
          emit(
            "lease_expiring_90d",
            { leaseId: lease.id, propertyId: lease.property_id, propertyName: lease.property_name || "Property" },
            { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id, dedupeKey: `lease-exp-90-${lease.id}` }
          );
        }
      }

      if (String(lease.status || "").toLowerCase() !== "ready_for_move_in" || !lease.start_date) continue;
      const startMs = new Date(lease.start_date).getTime();
      if (Number.isNaN(startMs) || startMs > currentMs) continue;

      store.leases[i] = { ...lease, status: "active", activated_at: currentIso };

      const appIdx = store.applications.findIndex(
        (a) =>
          String(a.id) === String(lease.application_id) ||
          (String(a.tenant_id) === String(lease.tenant_id) &&
            String(a.property_id) === String(lease.property_id) &&
            String(a.status).toLowerCase() === "ready_for_move_in")
      );
      if (appIdx >= 0) {
        const activeApp = store.applications[appIdx];
        store.applications[appIdx] = { ...activeApp, status: "active", updated_at: currentIso };

        for (let j = 0; j < store.applications.length; j += 1) {
          if (j === appIdx) continue;
          const other = store.applications[j];
          if (
            String(other.property_id) === String(activeApp.property_id) &&
            (!activeApp.unit_id || String(other.unit_id) === String(activeApp.unit_id)) &&
            ["submitted", "under_review", "info_requested", "shortlisted"].includes(String(other.status).toLowerCase())
          ) {
            store.applications[j] = { ...other, status: "closed_unit_let", updated_at: currentIso };
          }
        }
      }

      const pIdx = store.properties.findIndex((p) => String(p.id) === String(lease.property_id));
      if (pIdx >= 0 && Array.isArray(store.properties[pIdx].units)) {
        const units = store.properties[pIdx].units.map((u) =>
          !lease.unit_id || String(u.id) === String(lease.unit_id) ? { ...u, status: "occupied" } : u
        );
        store.properties[pIdx] = { ...store.properties[pIdx], units };
      }

      emit(
        "tenancy_started",
        { leaseId: lease.id, propertyId: lease.property_id, propertyName: lease.property_name || "Property", unitName: lease.unit_name || "Unit" },
        { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id, dedupeKey: `tenancy-start-${lease.id}` }
      );
    }

    return store;
  });

  if (jobsTriggered.length > 0) {
    broadcastDemoSync("scheduler");
  }

  return { ranAt: currentIso, jobsTriggered };
}

export const runScheduledJobs = runDueJobs;
