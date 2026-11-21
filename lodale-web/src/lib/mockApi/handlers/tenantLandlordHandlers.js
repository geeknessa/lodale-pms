import { saveDemoStore } from "../../demoStore";
import { broadcastDemoSync, now, nowIso } from "../../demoStore/clock";
import { getUnreadNotificationCountsByCategory } from "../../demoStore/selectors";
import { notifyInStore } from "../../notifications";
import { cancelJobsForEntityInStore } from "../../notifications/scheduler";
import { canTransitionApplication, normalizeAppStatus } from "../../applications/stateMachine";
import {
  MockHttpError,
  nextId,
  parseRequestBody,
  requireAuth,
  requireRole,
  resolveManagerOrLandlordScope,
} from "../helpers";

function filterByScope(items, user, options, store, propField = "property_id", landlordField = "landlord_id") {
  if (user.role === "admin") return items;
  if (user.role === "landlord") {
    return items.filter((item) => String(item[landlordField] || item.landlordId) === String(user.id));
  }
  if (user.role === "manager") {
    const scope = resolveManagerOrLandlordScope(user, options, store);
    if (!scope.landlordId) return [];
    return items.filter((item) => {
      const matchesLandlord = String(item[landlordField] || item.landlordId) === String(scope.landlordId);
      const pid = item[propField] || item.propertyId;
      const matchesProp = !scope.propertyIds || !pid || scope.propertyIds.includes(pid);
      return matchesLandlord && matchesProp;
    });
  }
  return items;
}

export function handleTenantLandlordRoute(method, path, query, options, store) {
  const body = parseRequestBody(options);

  // ---------------- USERS ----------------
  if (method === "GET" && path === "/users/me") {
    const user = requireAuth(options, store);
    const safeUser = { ...user };
    delete safeUser.password;
    return safeUser;
  }

  if (method === "PUT" && path === "/users/me") {
    const user = requireAuth(options, store);
    Object.assign(user, body);
    user.full_name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.full_name;
    saveDemoStore(store);
    const safeUser = { ...user };
    delete safeUser.password;
    return safeUser;
  }

  if (method === "GET" && path === "/users/tenants") {
    const user = requireAuth(options, store);
    const scoped = filterByScope(store.landlordTenants, user, options, store, "property_id", "landlord_id");
    return { success: true, tenants: scoped };
  }

  if (method === "POST" && path === "/users/me/deactivate") {
    const user = requireAuth(options, store);
    user.status = "deactivated";
    saveDemoStore(store);
    return { success: true, message: "Account deactivated.", user };
  }

  if (method === "POST" && path === "/users/me/pay-restoration-fee") {
    requireAuth(options, store);
    return { success: true, message: "Restoration fee recorded in demo mode." };
  }

  if (method === "PUT" && path === "/users/me/change-password") {
    const user = requireAuth(options, store);
    user.password = body.newPassword || user.password || "Demo@1234";
    saveDemoStore(store);
    return { success: true, message: "Password updated successfully." };
  }

  if (method === "POST" && path === "/users/me/request-email-change") {
    requireAuth(options, store);
    return { success: true, message: "Verification code sent to your new email.", demoCode: "123456" };
  }

  if (method === "POST" && path === "/users/me/verify-email-change") {
    const user = requireAuth(options, store);
    if (body.newEmail) user.email = body.newEmail;
    saveDemoStore(store);
    return { success: true, message: "Email updated.", user };
  }

  if (method === "POST" && path === "/users/invite-tenant") {
    requireAuth(options, store);
    return {
      success: true,
      message: "Tenant invitation created.",
      user: { email: body.email, first_name: body.first_name, last_name: body.last_name },
      defaultPassword: "Demo@1234",
    };
  }

  // ---------------- PROFILE ----------------
  if (method === "GET" && path === "/profile") {
    const user = requireAuth(options, store);
    if (user.role === "admin") {
      return { profile: { ...user }, message: "Admin profile" };
    }
    return { profile: { ...user } };
  }

  if (method === "PUT" && path === "/profile") {
    const user = requireAuth(options, store);
    Object.assign(user, body);
    user.full_name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.full_name;
    saveDemoStore(store);
    return { profile: { ...user } };
  }

  if (method === "POST" && path === "/profile/avatar") {
    const user = requireAuth(options, store);
    user.avatar_url = body.image || user.avatar_url || "";
    saveDemoStore(store);
    return { message: "Avatar updated", avatar_url: user.avatar_url };
  }

  const profRoleMatch = path.match(/^\/profile\/(landlord|tenant)\/([^/]+)$/);
  if (method === "GET" && profRoleMatch) {
    const user = requireAuth(options, store);
    requireRole(user, ["admin", "landlord", "manager"]);
    const targetId = decodeURIComponent(profRoleMatch[2]);
    const found = store.users.find((u) => u.id === targetId);
    if (!found) throw new MockHttpError(404, "Profile not found.");
    return { profile: found };
  }

  // ---------------- APPLICATIONS ----------------
  if (method === "POST" && path === "/applications") {
    const user = requireAuth(options, store);
    const prop = store.properties.find((p) => p.id === body.propertyId);
    if (!prop) throw new MockHttpError(404, "Property not found.");
    const unit = (prop.units || []).find(
      (u) =>
        (body.unitId && String(u.id) === String(body.unitId)) ||
        (body.unitName && String(u.name || u.label) === String(body.unitName))
    ) || (prop.units || [])[0] || null;
    const ts = nowIso();
    const gToken = body.guarantorName ? `gtok-${Math.random().toString(36).slice(2, 10)}` : null;
    const newApp = {
      id: nextId("app"),
      property_id: prop.id,
      propertyId: prop.id,
      property_name: prop.name || prop.title,
      property_location: prop.location || `${prop.city}, ${prop.state}`,
      unit_id: unit?.id || null,
      unit_name: unit?.name || unit?.label || body.unitName || "",
      landlord_id: prop.landlord_id,
      tenant_id: user.id,
      tenant_name: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
      tenant_email: user.email,
      tenant_phone: user.phone || "",
      nin_verified: Boolean(user.nin_verified),
      status: "submitted",
      rent_amount: Number(unit?.annualRent || prop.rent || prop.price || 1200000),
      payment_plan: unit?.paymentPlan || "annual",
      service_charge: Number(unit?.serviceCharge || 0),
      caution_deposit: Number(unit?.cautionDeposit || 0),
      notes: body.notes || "",
      move_in_date: body.moveInDate || body.move_in_date || "",
      occupation: body.occupation || user.occupation || "",
      monthly_income: body.monthlyIncome || user.monthly_income || 0,
      guarantor_name: body.guarantorName || "",
      guarantor_phone: body.guarantorPhone || "",
      guarantor_email: body.guarantorEmail || "",
      guarantor_relationship: body.guarantorRelationship || "",
      guarantor_token: gToken,
      guarantor_status: gToken ? "pending" : "not_required",
      internal_notes: [],
      timeline: [{ status: "submitted", at: ts, by: user.id, label: "Application submitted" }],
      created_at: ts,
      updated_at: ts,
    };
    store.applications.unshift(newApp);
    if (gToken) {
      store.guarantors = Array.isArray(store.guarantors) ? store.guarantors : [];
      store.guarantors.unshift({
        id: nextId("guar"),
        token: gToken,
        application_id: newApp.id,
        property_id: prop.id,
        property_name: newApp.property_name,
        landlord_id: prop.landlord_id,
        tenant_id: user.id,
        tenant_name: newApp.tenant_name,
        name: body.guarantorName,
        phone: body.guarantorPhone || "",
        email: body.guarantorEmail || "",
        relationship: body.guarantorRelationship || "Sponsor",
        status: "pending",
        created_at: ts,
      });
    }
    let nextStore = store;
    const notifRes = notifyInStore(
      nextStore,
      "application_submitted",
      {
        applicationId: newApp.id,
        propertyId: prop.id,
        propertyName: newApp.property_name,
        unitName: newApp.unit_name,
        tenantName: newApp.tenant_name,
      },
      {
        recipientIds: [prop.landlord_id],
        propertyId: prop.id,
        actingUserId: user.id,
      }
    );
    nextStore = notifRes.store;
    if (gToken) {
      nextStore = notifyInStore(
        nextStore,
        "guarantor_requested",
        {
          applicationId: newApp.id,
          propertyId: prop.id,
          propertyName: newApp.property_name,
          tenantName: newApp.tenant_name,
          guarantorName: body.guarantorName,
        },
        {
          recipientIds: [user.id],
          includeManagers: false,
        }
      ).store;
    }
    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return { success: true, application: newApp };
  }

  if (method === "GET" && path === "/applications/me") {
    const user = requireAuth(options, store);
    const apps = store.applications
      .filter((a) => a.tenant_id === user.id)
      .map(({ internal_notes: _in, ...rest }) => rest);
    return { success: true, applications: apps };
  }

  if (method === "GET" && path === "/applications/landlord") {
    const user = requireAuth(options, store);
    const apps = filterByScope(store.applications, user, options, store, "property_id", "landlord_id");
    return { success: true, applications: apps };
  }

  const appDetailMatch = path.match(/^\/applications\/([^/]+)$/);
  if (method === "GET" && appDetailMatch) {
    const user = requireAuth(options, store);
    const appId = decodeURIComponent(appDetailMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");
    if (user.role === "tenant") {
      if (String(app.tenant_id) !== String(user.id)) throw new MockHttpError(403, "Forbidden.");
      const { internal_notes: _in, ...safeApp } = app;
      return { success: true, application: safeApp };
    }
    return { success: true, application: app };
  }

  const appNotesMatch = path.match(/^\/applications\/([^/]+)\/notes$/);
  if (method === "POST" && appNotesMatch) {
    const user = requireAuth(options, store);
    requireRole(user, ["landlord", "manager", "admin"]);
    const appId = decodeURIComponent(appNotesMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");
    app.internal_notes = Array.isArray(app.internal_notes) ? app.internal_notes : [];
    const entry = {
      id: nextId("note"),
      author_id: user.id,
      author_name: user.full_name || `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Team Member",
      author_role: user.role,
      text: body.text || body.note || "",
      created_at: nowIso(),
    };
    app.internal_notes.unshift(entry);
    saveDemoStore(store);
    return { success: true, note: entry, application: app };
  }

  const appRecommendMatch = path.match(/^\/applications\/([^/]+)\/recommend$/);
  if (method === "POST" && appRecommendMatch) {
    const user = requireAuth(options, store);
    requireRole(user, ["manager", "landlord", "admin"]);
    const appId = decodeURIComponent(appRecommendMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");
    const ts = nowIso();
    app.recommended_by = user.id;
    app.recommended_at = ts;
    app.recommendation_note = body.note || "Recommended for approval";
    app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
    app.timeline.push({ status: app.status, at: ts, by: user.id, label: `Recommended by ${user.full_name || "Manager"}` });
    const res = notifyInStore(
      store,
      "application_recommended",
      {
        applicationId: app.id,
        propertyId: app.property_id,
        propertyName: app.property_name,
        tenantName: app.tenant_name,
        actorName: user.full_name || "Manager",
      },
      { recipientIds: [app.landlord_id], propertyId: app.property_id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, application: app };
  }

  const appRespondInfoMatch = path.match(/^\/applications\/([^/]+)\/respond-info$/);
  if (method === "POST" && appRespondInfoMatch) {
    const user = requireAuth(options, store);
    const appId = decodeURIComponent(appRespondInfoMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");
    const ts = nowIso();
    app.info_response = { note: body.note || "", items: body.items || [], submitted_at: ts };
    app.status = "under_review";
    app.updated_at = ts;
    app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
    app.timeline.push({ status: "under_review", at: ts, by: user.id, label: "Applicant provided requested info" });
    const res = notifyInStore(
      store,
      "application_info_updated",
      {
        applicationId: app.id,
        propertyId: app.property_id,
        propertyName: app.property_name,
        tenantName: app.tenant_name,
      },
      { recipientIds: [app.landlord_id], propertyId: app.property_id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, application: app };
  }

  const appStatusMatch = path.match(/^\/applications\/([^/]+)\/status$/);
  if (method === "PATCH" && appStatusMatch) {
    const user = requireAuth(options, store);
    const appId = decodeURIComponent(appStatusMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");

    const requestedStatus = normalizeAppStatus(body.status || app.status);
    if (!canTransitionApplication(app.status, requestedStatus)) {
      throw new MockHttpError(400, `Cannot move application from ${app.status} to ${requestedStatus}.`);
    }

    if (user.role === "manager" && ["approved", "offer_sent", "declined"].includes(requestedStatus)) {
      const scope = resolveManagerOrLandlordScope(user, options, store);
      const perms = scope.permissions || [];
      if (!perms.includes("approve_applications")) {
        throw new MockHttpError(403, "Manager lacks approve_applications permission. Use Recommend instead.");
      }
    }

    const ts = nowIso();
    app.status = requestedStatus;
    app.updated_at = ts;
    app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
    app.timeline.push({
      status: requestedStatus,
      at: ts,
      by: user.id,
      label: body.timelineLabel || `Status updated to ${requestedStatus.replace(/_/g, " ")}`,
    });

    if (body.rejectionReason) app.rejection_reason = body.rejectionReason;
    if (requestedStatus === "info_requested") {
      app.info_request = {
        items: Array.isArray(body.items) ? body.items : ["Updated bank statement / ID"],
        note: body.note || "Please provide additional verification details.",
        requested_at: ts,
        requested_by: user.id,
      };
    }

    let nextStore = store;
    if (requestedStatus === "approved" || requestedStatus === "offer_sent") {
      app.status = "offer_sent";
      app.approved_at = ts;
      app.offer_sent_at = ts;
      app.offer_expires_at = new Date(now() + 72 * 3600000).toISOString();
      nextStore = notifyInStore(
        nextStore,
        "application_approved_offer",
        {
          applicationId: app.id,
          propertyId: app.property_id,
          propertyName: app.property_name,
        },
        { recipientIds: [app.tenant_id], includeManagers: false, actingUserId: user.id }
      ).store;
    } else if (requestedStatus === "offer_accepted") {
      app.offer_accepted_at = ts;
      app.status = "lease_in_progress";
      app.timeline.push({ status: "lease_in_progress", at: ts, by: user.id, label: "Lease drafted & sent" });
      const existingLease = nextStore.leases.find((l) => l.application_id === app.id);
      const landlordUser = (nextStore.users || []).find((u) => String(u.id) === String(app.landlord_id));
      let leaseRecord = existingLease;
      if (!leaseRecord) {
        const startMs = now() + 7 * 86400000;
        const start = new Date(startMs);
        const end = new Date(startMs + 365 * 86400000);
        const rentAmt = Number(app.rent_amount || 1200000);
        const clauses = [
          { id: "cl-1", title: "Rent & Payment Schedule", text: `Annual rent of ₦${rentAmt.toLocaleString("en-NG")} payable on ${app.payment_plan || "annual"} schedule.` },
          { id: "cl-2", title: "Service Charge & Caution Deposit", text: `Service charge ₦${Number(app.service_charge || 0).toLocaleString("en-NG")}; refundable caution deposit ₦${Number(app.caution_deposit || 0).toLocaleString("en-NG")}.` },
          { id: "cl-3", title: "Use of Premises & House Rules", text: "Premises shall be used strictly for residential purposes with quiet hours after 10:00 PM." },
        ];
        leaseRecord = {
          id: nextId("lease"),
          property_id: app.property_id,
          propertyId: app.property_id,
          property_name: app.property_name,
          propertyName: app.property_name,
          unit_id: app.unit_id || null,
          unit_name: app.unit_name || "",
          landlord_id: app.landlord_id,
          landlordId: app.landlord_id,
          landlord_name: landlordUser?.full_name || "Deji Adeyemi",
          tenant_id: app.tenant_id,
          tenantId: app.tenant_id,
          tenant_name: app.tenant_name,
          tenant_email: app.tenant_email,
          application_id: app.id,
          start_date: start.toISOString().slice(0, 10),
          end_date: end.toISOString().slice(0, 10),
          rent_amount: rentAmt,
          rent_period: app.payment_plan || "annual",
          service_charge: Number(app.service_charge || 0),
          caution_deposit: Number(app.caution_deposit || 0),
          status: "sent",
          version: 1,
          versions: [{ version: 1, created_at: ts, note: "Initial draft", clauses }],
          clauses,
          change_requests: [],
          tenant_signed: false,
          landlord_signed: false,
          created_at: ts,
        };
        nextStore.leases.unshift(leaseRecord);
      }
      nextStore = notifyInStore(
        nextStore,
        "offer_accepted",
        {
          applicationId: app.id,
          propertyId: app.property_id,
          propertyName: app.property_name,
          tenantName: app.tenant_name,
        },
        { recipientIds: [app.landlord_id], propertyId: app.property_id, actingUserId: user.id }
      ).store;
      nextStore = notifyInStore(
        nextStore,
        "lease_sent",
        {
          leaseId: leaseRecord.id,
          applicationId: app.id,
          propertyId: app.property_id,
          propertyName: app.property_name,
          versionLabel: "v1",
        },
        { recipientIds: [app.tenant_id], includeManagers: false, actingUserId: user.id }
      ).store;
    } else {
      const eventMap = {
        info_requested: "application_info_requested",
        shortlisted: "application_shortlisted",
        declined: "application_declined",
        withdrawn: "application_withdrawn",
      };
      const ev = eventMap[requestedStatus];
      if (ev) {
        const isTenantActor = user.role === "tenant";
        nextStore = notifyInStore(
          nextStore,
          ev,
          {
            applicationId: app.id,
            propertyId: app.property_id,
            propertyName: app.property_name,
            unitName: app.unit_name,
            tenantName: app.tenant_name,
            note: body.note,
            reason: body.rejectionReason,
          },
          {
            recipientIds: isTenantActor ? [app.landlord_id] : [app.tenant_id],
            propertyId: app.property_id,
            includeManagers: isTenantActor,
            actingUserId: user.id,
          }
        ).store;
      }
    }

    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return { success: true, application: app };
  }

  // ---------------- VIEWINGS ----------------
  if (method === "GET" && path === "/viewings") {
    const user = requireAuth(options, store);
    const list = Array.isArray(store.viewings) ? store.viewings : [];
    const filtered =
      user.role === "tenant"
        ? list.filter((v) => String(v.tenant_id) === String(user.id))
        : filterByScope(list, user, options, store, "property_id", "landlord_id");
    return { success: true, viewings: filtered };
  }

  if (method === "POST" && path === "/viewings") {
    const user = requireAuth(options, store);
    const prop = store.properties.find((p) => p.id === body.propertyId);
    if (!prop) throw new MockHttpError(404, "Property not found.");
    const slots = Array.isArray(body.slots) ? body.slots.slice(0, 3) : [];
    if (slots.length === 0) throw new MockHttpError(400, "Please propose at least one viewing slot.");
    const ts = nowIso();
    const viewing = {
      id: nextId("view"),
      application_id: body.applicationId || null,
      property_id: prop.id,
      property_name: prop.name || prop.title,
      unit_name: body.unitName || "",
      landlord_id: prop.landlord_id,
      tenant_id: user.id,
      tenant_name: user.full_name || "Tenant",
      slots,
      confirmed_slot: null,
      status: "requested",
      notes: body.notes || "",
      created_at: ts,
    };
    store.viewings = Array.isArray(store.viewings) ? store.viewings : [];
    store.viewings.unshift(viewing);
    const res = notifyInStore(
      store,
      "viewing_requested",
      {
        viewingId: viewing.id,
        applicationId: viewing.application_id,
        propertyId: prop.id,
        propertyName: viewing.property_name,
        unitName: viewing.unit_name,
        tenantName: viewing.tenant_name,
      },
      { recipientIds: [prop.landlord_id], propertyId: prop.id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, viewing };
  }

  const viewingMatch = path.match(/^\/viewings\/([^/]+)$/);
  if (method === "PATCH" && viewingMatch) {
    const user = requireAuth(options, store);
    const id = decodeURIComponent(viewingMatch[1]);
    store.viewings = Array.isArray(store.viewings) ? store.viewings : [];
    const viewing = store.viewings.find((v) => v.id === id);
    if (!viewing) throw new MockHttpError(404, "Viewing request not found.");
    if (body.status === "confirmed") {
      viewing.status = "confirmed";
      viewing.confirmed_slot = body.confirmedSlot || viewing.slots[0];
    } else if (body.status === "declined") {
      viewing.status = "declined";
      viewing.decline_reason = body.reason || "Proposed times unavailable.";
    }
    const ev = viewing.status === "confirmed" ? "viewing_confirmed" : "viewing_declined";
    const res = notifyInStore(
      store,
      ev,
      {
        viewingId: viewing.id,
        applicationId: viewing.application_id,
        propertyId: viewing.property_id,
        propertyName: viewing.property_name,
        slotLabel: viewing.confirmed_slot || "",
        reason: viewing.decline_reason,
      },
      { recipientIds: [viewing.tenant_id], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, viewing };
  }

  // ---------------- GUARANTORS ----------------
  const guarantorGetMatch = path.match(/^\/guarantors\/([^/]+)$/);
  if (method === "GET" && guarantorGetMatch) {
    const token = decodeURIComponent(guarantorGetMatch[1]);
    const g = (store.guarantors || []).find((item) => item.token === token);
    if (!g) throw new MockHttpError(404, "Guarantor request not found.");
    return { success: true, guarantor: g };
  }

  const guarantorSubmitMatch = path.match(/^\/guarantors\/([^/]+)\/submit$/);
  if (method === "POST" && guarantorSubmitMatch) {
    const token = decodeURIComponent(guarantorSubmitMatch[1]);
    store.guarantors = Array.isArray(store.guarantors) ? store.guarantors : [];
    const g = store.guarantors.find((item) => item.token === token);
    if (!g) throw new MockHttpError(404, "Guarantor request not found.");
    if (g.status === "expired") throw new MockHttpError(400, "This guarantor link has expired.");
    const ts = nowIso();
    g.status = "verified";
    g.nin = body.nin || "";
    g.nin_verified_name = body.verifiedName || g.name;
    g.signature = body.signature || g.name;
    g.signed_at = ts;
    const app = store.applications.find((a) => a.id === g.application_id);
    if (app) {
      app.guarantor_status = "verified";
      app.guarantor_signed_at = ts;
      app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
      app.timeline.push({ status: app.status, at: ts, by: "guarantor", label: `Guarantor (${g.name}) verified & signed` });
    }
    const res = notifyInStore(
      store,
      "guarantor_signed",
      {
        applicationId: g.application_id,
        propertyId: g.property_id,
        propertyName: g.property_name,
        tenantName: g.tenant_name,
        guarantorName: g.name,
      },
      { recipientIds: [g.landlord_id, g.tenant_id], propertyId: g.property_id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, guarantor: g };
  }

  const appLandlordDel = path.match(/^\/applications\/landlord\/([^/]+)$/);
  if (method === "DELETE" && appLandlordDel) {
    requireAuth(options, store);
    const appId = decodeURIComponent(appLandlordDel[1]);
    store.applications = store.applications.filter((a) => a.id !== appId);
    saveDemoStore(store);
    return { success: true, message: "Application removed." };
  }

  const appDel = path.match(/^\/applications\/([^/]+)$/);
  if (method === "DELETE" && appDel) {
    requireAuth(options, store);
    const appId = decodeURIComponent(appDel[1]);
    store.applications = store.applications.filter((a) => a.id !== appId);
    saveDemoStore(store);
    return { success: true, message: "Application withdrawn." };
  }

  // ---------------- LEASES ----------------
  if (method === "POST" && path === "/leases/generate") {
    const user = requireAuth(options, store);
    const prop = store.properties.find((p) => p.id === body.propertyId);
    const tenant = store.users.find((u) => u.id === body.tenantId);
    const lease = {
      id: nextId("lease"),
      property_id: body.propertyId,
      propertyId: body.propertyId,
      property_name: prop?.name || prop?.title || "Property",
      propertyName: prop?.name || prop?.title || "Property",
      landlord_id: prop?.landlord_id || user.id,
      landlordId: prop?.landlord_id || user.id,
      landlord_name: prop?.landlordName || user.full_name,
      tenant_id: body.tenantId,
      tenantId: body.tenantId,
      tenant_name: tenant?.full_name || "Tenant",
      tenant_email: tenant?.email || "",
      application_id: body.applicationId || null,
      start_date: body.startDate,
      end_date: body.endDate,
      rent_amount: Number(body.rentAmount || prop?.rent || 0),
      rent_period: body.rentPeriod || "annual",
      security_deposit: Number(body.securityDeposit || 0),
      custom_clauses: body.customClauses || "",
      status: "sent",
      tenant_signed: false,
      landlord_signed: true,
      created_at: new Date().toISOString(),
    };
    store.leases.unshift(lease);
    saveDemoStore(store);
    return { message: "Lease generated and sent.", lease };
  }

  if (method === "GET" && path === "/leases/me") {
    const user = requireAuth(options, store);
    if (user.role === "tenant") {
      return { leases: store.leases.filter((l) => l.tenant_id === user.id) };
    }
    const scoped = filterByScope(store.leases, user, options, store, "property_id", "landlord_id");
    return { leases: scoped };
  }

  const leaseSignMatch = path.match(/^\/leases\/([^/]+)\/sign$/);
  if (method === "PATCH" && leaseSignMatch) {
    const user = requireAuth(options, store);
    const lease = store.leases.find((l) => l.id === decodeURIComponent(leaseSignMatch[1]));
    if (!lease) throw new MockHttpError(404, "Lease not found.");
    if (user.role === "manager") {
      const scope = resolveManagerOrLandlordScope(user, options, store);
      if (!(scope.permissions || []).includes("sign_leases")) {
        throw new MockHttpError(403, "Manager lacks sign_leases permission.");
      }
    }
    const ts = nowIso();
    lease.signature_trail = Array.isArray(lease.signature_trail) ? lease.signature_trail : [];
    const sigEntry = {
      role: user.role,
      signer_id: user.id,
      signer_name: user.full_name || `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Signer",
      signed_at: ts,
      device_id: `DEV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      ip_masked: "102.89.xx.xx",
    };
    if (user.role === "tenant") {
      lease.tenant_signed = true;
      lease.tenant_signed_at = ts;
    } else {
      lease.landlord_signed = true;
      lease.landlord_signed_at = ts;
    }
    lease.signature_trail.push(sigEntry);

    let nextStore = store;
    if (lease.tenant_signed && lease.landlord_signed) {
      lease.status = "executed";
      lease.signed_at = ts;
      lease.verification_code = lease.verification_code || `AGR-2026-${String(store.leases.length + 100)}`;
      lease.hash = lease.hash || `LD-${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

      // Advance matching application to awaiting_move_in_payment
      const app = store.applications.find((a) => String(a.id) === String(lease.application_id));
      if (app) {
        app.status = "awaiting_move_in_payment";
        app.updated_at = ts;
        app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
        app.timeline.push({ status: "awaiting_move_in_payment", at: ts, by: user.id, label: "Lease executed; move-in invoice issued" });
      }

      // Issue move-in invoice if not yet created
      const existingInv = store.invoices.find(
        (i) => (lease.application_id && String(i.application_id) === String(lease.application_id)) || String(i.lease_id) === String(lease.id)
      );
      let invId = existingInv?.id;
      let invTotal = existingInv?.amount;
      if (!existingInv) {
        const plan = String(lease.rent_period || "annual").toLowerCase();
        const divisor = plan === "monthly" ? 12 : plan === "quarterly" ? 4 : plan === "bi-annual" ? 2 : 1;
        const rentPart = Math.round(Number(lease.rent_amount || 0) / divisor);
        const sc = Number(lease.service_charge || 0);
        const cd = Number(lease.caution_deposit || 0);
        invTotal = rentPart + sc + cd;
        const seq = store.invoices.length + 1001;
        const invNumber = `INV-2026-${seq}`;
        const newInv = {
          id: nextId("inv"),
          invoiceNumber: invNumber,
          invoice_number: invNumber,
          tenant_id: lease.tenant_id,
          tenantId: lease.tenant_id,
          tenant_name: lease.tenant_name,
          landlord_id: lease.landlord_id,
          landlordId: lease.landlord_id,
          property_id: lease.property_id,
          propertyId: lease.property_id,
          property_name: lease.property_name,
          propertyName: lease.property_name,
          application_id: lease.application_id || null,
          lease_id: lease.id,
          amount: invTotal,
          subtotal: invTotal,
          lodaleFee: Math.round((rentPart * 300) / 10000),
          platform_fee_bps: 300,
          grandTotal: invTotal,
          paid_amount: 0,
          paidAmount: 0,
          balance: invTotal,
          status: "pending",
          dueDate: new Date(now() + 7 * 86400000).toISOString().slice(0, 10),
          due_date: new Date(now() + 7 * 86400000).toISOString().slice(0, 10),
          issueDate: ts.slice(0, 10),
          issue_date: ts.slice(0, 10),
          description: `Move-in invoice (${plan} rent + service charge + caution deposit)`,
          created_at: ts,
        };
        store.invoices.unshift(newInv);
        invId = newInv.id;
      }

      nextStore = notifyInStore(
        nextStore,
        "lease_executed",
        { leaseId: lease.id, applicationId: lease.application_id, propertyId: lease.property_id, propertyName: lease.property_name },
        { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id, actingUserId: user.id }
      ).store;
      nextStore = notifyInStore(
        nextStore,
        "move_in_invoice_issued",
        { invoiceId: invId, propertyId: lease.property_id, propertyName: lease.property_name, amountLabel: `₦${Number(invTotal || 0).toLocaleString("en-NG")}` },
        { recipientIds: [lease.tenant_id], includeManagers: false }
      ).store;
    } else if (user.role === "tenant") {
      nextStore = notifyInStore(
        nextStore,
        "lease_signed_by_tenant",
        { leaseId: lease.id, applicationId: lease.application_id, propertyId: lease.property_id, propertyName: lease.property_name, tenantName: lease.tenant_name },
        { recipientIds: [lease.landlord_id], propertyId: lease.property_id, actingUserId: user.id }
      ).store;
    }

    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return { message: "Lease signed.", lease };
  }

  const leaseChangeReqMatch = path.match(/^\/leases\/([^/]+)\/request-changes$/);
  if (method === "POST" && leaseChangeReqMatch) {
    const user = requireAuth(options, store);
    const lease = store.leases.find((l) => l.id === decodeURIComponent(leaseChangeReqMatch[1]));
    if (!lease) throw new MockHttpError(404, "Lease not found.");
    if (["signed", "executed", "active"].includes(String(lease.status).toLowerCase())) {
      throw new MockHttpError(400, "Executed leases cannot be edited; request an addendum instead.");
    }
    const ts = nowIso();
    lease.change_requests = Array.isArray(lease.change_requests) ? lease.change_requests : [];
    const reqItem = {
      id: nextId("chg"),
      clause_id: body.clauseId || "general",
      clause_title: body.clauseTitle || "General Terms",
      comment: body.comment || "",
      requested_by: user.id,
      created_at: ts,
    };
    lease.change_requests.unshift(reqItem);
    lease.status = "changes_requested";
    const res = notifyInStore(
      store,
      "lease_changes_requested",
      { leaseId: lease.id, applicationId: lease.application_id, propertyId: lease.property_id, propertyName: lease.property_name, tenantName: lease.tenant_name, clauseTitle: reqItem.clause_title },
      { recipientIds: [lease.landlord_id], propertyId: lease.property_id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, lease };
  }

  const leaseReviseMatch = path.match(/^\/leases\/([^/]+)\/revise$/);
  if (method === "POST" && leaseReviseMatch) {
    const user = requireAuth(options, store);
    const lease = store.leases.find((l) => l.id === decodeURIComponent(leaseReviseMatch[1]));
    if (!lease) throw new MockHttpError(404, "Lease not found.");
    const ts = nowIso();
    const nextVer = Number(lease.version || 1) + 1;
    lease.version = nextVer;
    if (Array.isArray(body.clauses)) lease.clauses = body.clauses;
    if (body.rent_amount) lease.rent_amount = Number(body.rent_amount);
    if (body.start_date) lease.start_date = body.start_date;
    if (body.end_date) lease.end_date = body.end_date;
    lease.versions = Array.isArray(lease.versions) ? lease.versions : [];
    lease.versions.push({ version: nextVer, created_at: ts, note: body.note || `Revision v${nextVer}`, clauses: lease.clauses || [] });
    lease.tenant_signed = false;
    lease.landlord_signed = false;
    lease.status = "revised";
    const res = notifyInStore(
      store,
      "lease_revised",
      { leaseId: lease.id, applicationId: lease.application_id, propertyId: lease.property_id, propertyName: lease.property_name, versionLabel: `v${nextVer}` },
      { recipientIds: [lease.tenant_id], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, lease };
  }

  const leaseHandoverMatch = path.match(/^\/leases\/([^/]+)\/handover$/);
  if (method === "POST" && leaseHandoverMatch) {
    const user = requireAuth(options, store);
    const lease = store.leases.find((l) => l.id === decodeURIComponent(leaseHandoverMatch[1]));
    if (!lease) throw new MockHttpError(404, "Lease not found.");
    const ts = nowIso();
    lease.handover_checklist = {
      keys_handed_over: Boolean(body.keysHandedOver),
      meter_reading: body.meterReading || "",
      inspection_notes: body.inspectionNotes || "",
      updated_at: ts,
    };
    let nextStore = store;
    if (body.activateNow) {
      lease.status = "active";
      lease.activated_at = ts;
      const app = store.applications.find((a) => String(a.id) === String(lease.application_id));
      if (app) {
        app.status = "active";
        app.updated_at = ts;
        app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
        app.timeline.push({ status: "active", at: ts, by: user.id, label: "Tenancy activated" });
        // Close competing apps on same unit
        for (const other of store.applications) {
          if (other.id !== app.id && String(other.property_id) === String(app.property_id) && (!app.unit_id || String(other.unit_id) === String(app.unit_id)) && ["submitted", "under_review", "info_requested", "shortlisted"].includes(String(other.status).toLowerCase())) {
            other.status = "closed_unit_let";
            other.updated_at = ts;
          }
        }
      }
      const prop = store.properties.find((p) => String(p.id) === String(lease.property_id));
      if (prop && Array.isArray(prop.units)) {
        prop.units = prop.units.map((u) => (!lease.unit_id || String(u.id) === String(lease.unit_id) ? { ...u, status: "occupied" } : u));
      }
      nextStore = notifyInStore(
        nextStore,
        "tenancy_started",
        { leaseId: lease.id, propertyId: lease.property_id, propertyName: lease.property_name, unitName: lease.unit_name },
        { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id }
      ).store;
    }
    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return { success: true, lease };
  }

  const leaseIdMatch = path.match(/^\/leases\/([^/]+)$/);
  if (leaseIdMatch) {
    requireAuth(options, store);
    const lease = store.leases.find((l) => l.id === decodeURIComponent(leaseIdMatch[1]));
    if (!lease) throw new MockHttpError(404, "Lease not found.");
    if (method === "GET") return { lease };
    if (method === "PATCH") {
      Object.assign(lease, body);
      saveDemoStore(store);
      return { message: "Lease updated.", lease };
    }
  }

  // ---------------- RENT & INVOICES ----------------
  if (method === "GET" && path === "/rent/invoices") {
    const user = requireAuth(options, store);
    if (user.role === "tenant") {
      return store.invoices.filter((i) => i.tenant_id === user.id);
    }
    return filterByScope(store.invoices, user, options, store, "property_id", "landlord_id");
  }

  const invByAppMatch = path.match(/^\/rent\/invoice\/application\/([^/]+)$/);
  if (method === "GET" && invByAppMatch) {
    requireAuth(options, store);
    const appId = decodeURIComponent(invByAppMatch[1]);
    const inv = store.invoices.find((i) => String(i.application_id) === appId);
    if (!inv) throw new MockHttpError(404, "Invoice not found for this application.");
    return inv;
  }

  if (method === "POST" && path === "/rent/invoice") {
    const user = requireAuth(options, store);
    const scope = resolveManagerOrLandlordScope(user, options, store);
    const prop = store.properties.find((p) => p.id === body.propertyId);
    const tenant = store.users.find((u) => u.id === body.tenantId);
    const amount = Number(body.grandTotal || body.amount || 0);
    const nextNum = store.invoices.length + 1001;
    const invNumber = body.invoiceNumber || `INV-2026-${nextNum}`;
    const newInv = {
      id: nextId("inv"),
      invoiceNumber: invNumber,
      invoice_number: invNumber,
      tenant_id: body.tenantId,
      tenantId: body.tenantId,
      tenant_name: tenant?.full_name || body.tenantName || "Tenant",
      landlord_id: body.landlordId || scope.landlordId || prop?.landlord_id || user.id,
      landlordId: body.landlordId || scope.landlordId || prop?.landlord_id || user.id,
      property_id: body.propertyId,
      propertyId: body.propertyId,
      property_name: prop?.name || prop?.title || body.propertyName || "Property",
      propertyName: prop?.name || prop?.title || body.propertyName || "Property",
      application_id: body.applicationId || null,
      lease_id: body.leaseId || null,
      amount,
      subtotal: Number(body.subtotal || amount),
      lodaleFee: Number(body.lodaleFee || Math.round((amount * 300) / 10000)),
      platform_fee_bps: 300,
      grandTotal: amount,
      paid_amount: 0,
      paidAmount: 0,
      balance: amount,
      status: "pending",
      dueDate: body.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      due_date: body.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      issueDate: body.issueDate || new Date().toISOString().slice(0, 10),
      issue_date: body.issueDate || new Date().toISOString().slice(0, 10),
      description: body.description || body.notes || "Rent / Service Charge Invoice",
      notes: body.notes || "",
      created_at: nowIso(),
    };
    store.invoices.unshift(newInv);
    let nextStore = store;
    if (newInv.tenant_id) {
      nextStore = notifyInStore(
        nextStore,
        "invoice_issued",
        {
          invoiceId: newInv.id,
          invoiceNumber: newInv.invoiceNumber,
          propertyId: newInv.property_id,
          propertyName: newInv.property_name,
          amountLabel: `₦${Number(newInv.amount || 0).toLocaleString("en-NG")}`,
        },
        { recipientIds: [newInv.tenant_id], includeManagers: false, actingUserId: user.id }
      ).store;
    }
    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return newInv;
  }

  if (
    method === "POST" &&
    (path.match(/^\/rent\/invoices\/([^/]+)\/offline-payment$/) ||
      path.match(/^\/rent\/receipts\/([^/]+)\/confirm$/))
  ) {
    throw new MockHttpError(
      410,
      "All rent and tenancy fees must be paid through Lodale. Offline or cash payment recording is disabled.",
      { code: "OFFLINE_PAYMENTS_DISABLED" }
    );
  }

  const payMatch = path.match(/^\/rent\/pay\/([^/]+)$/);
  if (method === "POST" && payMatch) {
    requireAuth(options, store);
    const invId = decodeURIComponent(payMatch[1]);
    const inv = store.invoices.find((i) => i.id === invId);
    if (!inv) throw new MockHttpError(404, "Invoice not found.");

    const amountPaid = Number(body.amount || inv.balance || inv.amount);
    const isRent = String(inv.line_type || inv.invoice_type || "rent").toLowerCase() === "rent";
    const feeNaira = isRent ? Math.round((amountPaid * 300) / 10000) : 0;
    const netNaira = amountPaid - feeNaira;
    inv.paid_amount = Number(inv.paid_amount || 0) + amountPaid;
    inv.paidAmount = inv.paid_amount;
    inv.balance = Math.max(0, Number(inv.amount) - inv.paid_amount);
    inv.status = inv.balance === 0 ? "paid" : "partial";
    const ts = nowIso();
    inv.paid_at = ts;
    inv.payment_method = body.paymentMethod || "Paystack";
    inv.payment_reference = body.paymentReference || `PAY-${now().toString(36).toUpperCase()}`;
    inv.platform_fee_bps = 300;
    inv.platform_fee_kobo = feeNaira * 100;
    inv.landlord_net_kobo = netNaira * 100;
    inv.lodale_fee = feeNaira;

    const seq = store.receipts.length + 1;
    const receipt = {
      id: nextId("rcp"),
      receiptNumber: `RCP-2026-${String(seq).padStart(4, "0")}`,
      code: `LD-${String(100000 + seq)}`,
      invoice_id: inv.id,
      tenant_id: inv.tenant_id,
      tenantName: inv.tenant_name,
      landlord_id: inv.landlord_id,
      property_id: inv.property_id,
      propertyName: inv.property_name,
      line_type: inv.line_type || "rent",
      amount: amountPaid,
      fee: feeNaira,
      net: netNaira,
      platform_fee_bps: 300,
      platform_fee_kobo: feeNaira * 100,
      landlord_net_kobo: netNaira * 100,
      date: inv.paid_at,
      method: inv.payment_method,
      payment_method: inv.payment_method,
      reference: inv.payment_reference,
    };
    store.receipts.unshift(receipt);
    const txnId = nextId("txn");
    store.transactions.unshift({
      id: txnId,
      reference: inv.payment_reference,
      payerName: inv.tenant_name,
      recipientName: "Deji Adeyemi",
      landlord_id: inv.landlord_id,
      propertyName: inv.property_name,
      amount: amountPaid,
      fee: feeNaira,
      net: netNaira,
      platform_fee_bps: 300,
      platform_fee_kobo: feeNaira * 100,
      landlord_net_kobo: netNaira * 100,
      method: inv.payment_method,
      status: "completed",
      refundApprovals: [],
      createdAt: inv.paid_at,
    });
    if (feeNaira > 0) {
      if (!Array.isArray(store.platformFeeLedger)) store.platformFeeLedger = [];
      store.platformFeeLedger.unshift({
        id: nextId("pfl"),
        payment_id: txnId,
        receipt_id: receipt.id,
        invoice_id: inv.id,
        landlord_id: inv.landlord_id,
        fee_kobo: feeNaira * 100,
        fee: feeNaira,
        status: "earned",
        created_at: inv.paid_at,
        reversed_at: null,
        reason: "Platform fee earned on settled rent payment",
      });
    }

    let nextStore = cancelJobsForEntityInStore(store, inv.id);
    nextStore = notifyInStore(
      nextStore,
      "move_in_payment_received",
      {
        receiptId: receipt.id,
        invoiceId: inv.id,
        propertyId: inv.property_id,
        propertyName: inv.property_name,
        tenantName: inv.tenant_name,
        amountLabel: `₦${Number(amountPaid).toLocaleString("en-NG")}`,
      },
      { recipientIds: [inv.landlord_id, inv.tenant_id], propertyId: inv.property_id }
    ).store;
    nextStore = notifyInStore(
      nextStore,
      "receipt_issued",
      {
        receiptId: receipt.id,
        receiptNumber: receipt.receiptNumber,
        propertyId: inv.property_id,
        propertyName: inv.property_name,
        amountLabel: `₦${Number(amountPaid).toLocaleString("en-NG")}`,
      },
      { recipientIds: [inv.tenant_id], includeManagers: false }
    ).store;

    if (inv.balance === 0 && (inv.lease_id || inv.application_id)) {
      const lease = store.leases.find(
        (l) => (inv.lease_id && String(l.id) === String(inv.lease_id)) || (inv.application_id && String(l.application_id) === String(inv.application_id))
      );
      if (lease && ["signed", "executed"].includes(String(lease.status).toLowerCase())) {
        lease.status = "ready_for_move_in";
        lease.handover_checklist = lease.handover_checklist || { keys_handed_over: false, meter_reading: "", inspection_notes: "" };
        const app = store.applications.find((a) => String(a.id) === String(lease.application_id));
        if (app) {
          app.status = "ready_for_move_in";
          app.updated_at = ts;
          app.timeline = Array.isArray(app.timeline) ? app.timeline : [];
          app.timeline.push({ status: "ready_for_move_in", at: ts, by: inv.tenant_id, label: "Move-in payment confirmed" });
        }
        nextStore = notifyInStore(
          nextStore,
          "move_in_checklist_ready",
          { applicationId: lease.application_id, propertyId: lease.property_id, propertyName: lease.property_name },
          { recipientIds: [lease.tenant_id, lease.landlord_id], propertyId: lease.property_id }
        ).store;
      }
    }

    saveDemoStore(nextStore);
    broadcastDemoSync("notification");
    return { message: "Payment recorded.", invoice: inv, payment: receipt };
  }

  // ---------------- MAINTENANCE ----------------
  if (method === "GET" && path === "/maintenance") {
    const user = requireAuth(options, store);
    if (user.role === "tenant") {
      return store.maintenance.filter((m) => m.tenant_id === user.id);
    }
    return filterByScope(store.maintenance, user, options, store, "property_id", "landlord_id");
  }

  if (method === "POST" && path === "/maintenance") {
    const user = requireAuth(options, store);
    const prop = store.properties.find((p) => p.id === (body.property_id || body.propertyId));
    const ticket = {
      id: nextId("maint"),
      property_id: prop?.id || body.property_id || body.propertyId || "prop-katampe-heights",
      property_name: prop?.name || body.property_name || "Katampe Heights",
      unit_name: body.unit_name || "Unit 1",
      landlord_id: prop?.landlord_id || "usr-landlord-deji",
      tenant_id: user.id,
      tenant_name: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
      title: body.title || "Maintenance Issue",
      description: body.description || "",
      category: body.category || "General",
      priority: body.priority || "medium",
      status: "open",
      estimated_cost: Number(body.estimated_cost || 0),
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.maintenance.unshift(ticket);
    const res = notifyInStore(
      store,
      "request_created",
      {
        ticketId: ticket.id,
        propertyId: ticket.property_id,
        propertyName: ticket.property_name,
        tenantName: ticket.tenant_name,
        title: ticket.title,
      },
      { recipientIds: [ticket.landlord_id], propertyId: ticket.property_id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return ticket;
  }

  const maintMatch = path.match(/^\/maintenance\/([^/]+)$/);
  if (method === "PATCH" && maintMatch) {
    const user = requireAuth(options, store);
    const ticket = store.maintenance.find((m) => m.id === decodeURIComponent(maintMatch[1]));
    if (!ticket) throw new MockHttpError(404, "Maintenance ticket not found.");
    Object.assign(ticket, body, { updated_at: nowIso() });
    const evKey = String(ticket.status).toLowerCase() === "resolved" ? "request_resolved" : "request_status_changed";
    const res = notifyInStore(
      store,
      evKey,
      {
        ticketId: ticket.id,
        propertyId: ticket.property_id,
        propertyName: ticket.property_name,
        title: ticket.title,
        status: ticket.status,
      },
      { recipientIds: [ticket.tenant_id, ticket.landlord_id], propertyId: ticket.property_id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return ticket;
  }

  // ---------------- INSPECTIONS ----------------
  if (method === "GET" && path === "/inspections") {
    const user = requireAuth(options, store);
    if (user.role === "tenant") {
      return store.inspections.filter((i) => i.tenant_id === user.id);
    }
    return filterByScope(store.inspections, user, options, store, "property_id", "landlord_id");
  }

  if (method === "POST" && path === "/inspections") {
    const user = requireAuth(options, store);
    const prop = store.properties.find((p) => p.id === body.propertyId);
    const insp = {
      id: nextId("insp"),
      application_id: body.applicationId,
      applicationId: body.applicationId,
      property_id: body.propertyId,
      property_name: prop?.name || "Property",
      landlord_id: prop?.landlord_id || user.id,
      tenant_id: body.tenantId,
      date: body.date,
      time: body.time,
      location: body.location,
      notes: body.notes || "",
      status: body.status || "scheduled",
      created_at: new Date().toISOString(),
    };
    store.inspections.unshift(insp);
    saveDemoStore(store);
    return { success: true, inspection: insp };
  }

  const inspMatch = path.match(/^\/inspections\/([^/]+)$/);
  if (method === "PATCH" && inspMatch) {
    requireAuth(options, store);
    const insp = store.inspections.find((i) => i.id === decodeURIComponent(inspMatch[1]));
    if (!insp) throw new MockHttpError(404, "Inspection not found.");
    Object.assign(insp, body);
    saveDemoStore(store);
    return { success: true, inspection: insp };
  }

  // ---------------- CHAT ----------------
  if (method === "GET" && path === "/chat/conversations") {
    const user = requireAuth(options, store);
    const partnerMap = new Map();
    for (const msg of store.messages) {
      if (msg.sender_id !== user.id && msg.receiver_id !== user.id) continue;
      const partnerId = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
      const existing = partnerMap.get(partnerId);
      if (!existing || new Date(msg.created_at) > new Date(existing.last_message_time)) {
        const partner = store.users.find((u) => u.id === partnerId);
        partnerMap.set(partnerId, {
          partner_id: partnerId,
          partnerId,
          id: partnerId,
          name: partner?.full_name || "Lodale User",
          email: partner?.email || "",
          role: partner?.role || "tenant",
          avatar_url: partner?.avatar_url || "",
          last_message: msg.message,
          last_message_time: msg.created_at,
          unread_count: msg.receiver_id === user.id && !msg.is_read ? 1 : 0,
          property_id: msg.property_id,
        });
      }
    }
    return { success: true, conversations: Array.from(partnerMap.values()) };
  }

  if (method === "POST" && path === "/chat") {
    const user = requireAuth(options, store);
    const newMsg = {
      id: nextId("msg"),
      sender_id: user.id,
      receiver_id: body.receiverId,
      property_id: body.propertyId || null,
      message: body.message || "",
      is_read: false,
      created_at: new Date().toISOString(),
    };
    store.messages.push(newMsg);
    const res = notifyInStore(
      store,
      "message_received",
      {
        threadId: newMsg.receiver_id,
        senderName: user.full_name || `${user.first_name || ""} ${user.last_name || ""}`.trim() || "User",
        preview: String(newMsg.message || "").slice(0, 100),
      },
      { recipientIds: [newMsg.receiver_id], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, message: newMsg };
  }

  const chatPartnerMatch = path.match(/^\/chat\/([^/]+)$/);
  if (chatPartnerMatch) {
    const user = requireAuth(options, store);
    const partnerId = decodeURIComponent(chatPartnerMatch[1]);
    if (method === "GET") {
      const msgs = store.messages.filter(
        (m) =>
          (m.sender_id === user.id && m.receiver_id === partnerId) ||
          (m.sender_id === partnerId && m.receiver_id === user.id)
      );
      return { success: true, messages: msgs };
    }
    if (method === "DELETE") {
      store.messages = store.messages.filter(
        (m) =>
          !(
            (m.sender_id === user.id && m.receiver_id === partnerId) ||
            (m.sender_id === partnerId && m.receiver_id === user.id)
          )
      );
      saveDemoStore(store);
      return { success: true, message: "Conversation deleted." };
    }
  }

  // ---------------- NOTIFICATIONS ----------------
  if (method === "GET" && path === "/notifications") {
    const user = requireAuth(options, store);
    const list = store.notifications.filter((n) => n.user_id === user.id);
    return {
      success: true,
      notifications: list,
      counts: getUnreadNotificationCountsByCategory(store, user.id),
    };
  }

  if (method === "POST" && path === "/notifications") {
    requireAuth(options, store);
    const notif = {
      id: nextId("notif"),
      user_id: body.userId,
      title: body.title || "Notification",
      message: body.message || "",
      type: body.type || "info",
      category: body.category || body.type || "system",
      link: body.link || null,
      is_read: false,
      created_at: nowIso(),
    };
    store.notifications.unshift(notif);
    saveDemoStore(store);
    broadcastDemoSync("notification");
    return { success: true, notification: notif };
  }

  const notifReadMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
  if (method === "PATCH" && notifReadMatch) {
    const user = requireAuth(options, store);
    const id = decodeURIComponent(notifReadMatch[1]);
    store.notifications.forEach((n) => {
      if (n.user_id === user.id && (id === "all" || n.id === id)) {
        n.is_read = true;
      }
    });
    saveDemoStore(store);
    broadcastDemoSync("notification");
    return { success: true, message: "Marked as read." };
  }

  const notifDelMatch = path.match(/^\/notifications\/([^/]+)$/);
  if (method === "DELETE" && notifDelMatch) {
    const user = requireAuth(options, store);
    const id = decodeURIComponent(notifDelMatch[1]);
    store.notifications = store.notifications.filter(
      (n) => !(n.user_id === user.id && (id === "all" || n.id === id))
    );
    saveDemoStore(store);
    broadcastDemoSync("notification");
    return { success: true, message: "Notification removed." };
  }

  // ---------------- RATINGS ----------------
  const ratingUserMatch = path.match(/^\/ratings\/user\/([^/]+)$/);
  if (method === "GET" && ratingUserMatch) {
    const userId = decodeURIComponent(ratingUserMatch[1]);
    const type = query.get("type");
    const matches = store.ratings.filter(
      (r) =>
        (r.ratee_id === userId || r.ratee_email === userId) &&
        (!type || r.rating_type === type)
    );
    if (matches.length === 0) {
      return { hasReviews: false, rating: "New", count: 0, reviews: [] };
    }
    const avg = (matches.reduce((s, r) => s + Number(r.rating || 5), 0) / matches.length).toFixed(1);
    return { hasReviews: true, rating: Number(avg), count: matches.length, reviews: matches };
  }

  if (method === "POST" && path === "/ratings") {
    const user = requireAuth(options, store);
    const newRating = {
      id: nextId("rat"),
      ratee_id: body.ratee_id || body.landlordId || body.tenantId,
      rater_id: user.id,
      rater_name: user.full_name,
      rating_type: body.rating_type,
      property_id: body.property_id,
      lease_id: body.lease_id,
      rating: Number(body.rating || 5),
      comment: body.comment || "",
      would_recommend: Boolean(body.would_recommend),
      created_at: nowIso(),
    };
    store.ratings.unshift(newRating);
    const res = notifyInStore(
      store,
      "review_received",
      { propertyId: newRating.property_id, propertyName: body.propertyName || "Property" },
      { recipientIds: [newRating.ratee_id], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { success: true, message: "Rating submitted.", rating: newRating };
  }

  // ---------------- SUPPORT ----------------
  if (method === "GET" && path === "/support") {
    const user = requireAuth(options, store);
    const thread = store.supportThreads.find((t) => t.user_id === user.id);
    return thread?.messages || [];
  }

  if (method === "POST" && path === "/support") {
    const user = requireAuth(options, store);
    let thread = store.supportThreads.find((t) => t.user_id === user.id);
    const msg = {
      id: nextId("sup"),
      user_id: user.id,
      sender_role: "user",
      message: body.message || "",
      is_read: false,
      created_at: nowIso(),
    };
    if (!thread) {
      thread = {
        user_id: user.id,
        userId: user.id,
        user_name: user.full_name,
        user_email: user.email,
        user_role: user.role,
        priority: "normal",
        status: "open",
        last_message: msg.message,
        last_message_time: msg.created_at,
        messages: [msg],
      };
      store.supportThreads.unshift(thread);
    } else {
      thread.messages.push(msg);
      thread.last_message = msg.message;
      thread.last_message_time = msg.created_at;
    }
    const evKey = String(body.priority || thread.priority).toLowerCase() === "urgent" ? "support_ticket_urgent" : "support_ticket_new";
    const res = notifyInStore(
      store,
      evKey,
      { threadId: user.id, userName: user.full_name || "User", preview: String(msg.message || "").slice(0, 100) },
      { actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return msg;
  }

  if (method === "GET" && path === "/support/admin/threads") {
    const user = requireAuth(options, store);
    requireRole(user, ["admin"]);
    return store.supportThreads;
  }

  if (method === "POST" && path === "/support/admin/reply") {
    const user = requireAuth(options, store);
    requireRole(user, ["admin"]);
    const thread = store.supportThreads.find((t) => t.user_id === body.userId);
    if (!thread) throw new MockHttpError(404, "Support thread not found.");
    const reply = {
      id: nextId("sup"),
      user_id: body.userId,
      sender_role: "admin",
      message: body.message || "",
      is_read: true,
      created_at: nowIso(),
    };
    thread.messages.push(reply);
    thread.last_message = reply.message;
    thread.last_message_time = reply.created_at;
    const res = notifyInStore(
      store,
      "support_reply",
      { threadId: body.userId, preview: String(reply.message || "").slice(0, 100) },
      { recipientIds: [body.userId], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return reply;
  }

  return null;
}

