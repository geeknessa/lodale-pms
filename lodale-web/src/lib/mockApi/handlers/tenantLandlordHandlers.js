import { saveDemoStore } from "../../demoStore";
import { broadcastDemoSync, nowIso } from "../../demoStore/clock";
import { getUnreadNotificationCountsByCategory } from "../../demoStore/selectors";
import { notifyInStore } from "../../notifications";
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
    const newApp = {
      id: nextId("app"),
      property_id: prop.id,
      propertyId: prop.id,
      property_name: prop.name || prop.title,
      property_location: prop.location || `${prop.city}, ${prop.state}`,
      landlord_id: prop.landlord_id,
      tenant_id: user.id,
      tenant_name: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
      tenant_email: user.email,
      tenant_phone: user.phone || "",
      nin_verified: Boolean(user.nin_verified),
      status: "pending",
      rent_amount: prop.rent || prop.price,
      notes: body.notes || "",
      move_in_date: body.moveInDate || body.move_in_date || "",
      occupation: body.occupation || user.occupation || "",
      monthly_income: body.monthlyIncome || user.monthly_income || 0,
      created_at: nowIso(),
    };
    store.applications.unshift(newApp);
    const notifRes = notifyInStore(
      store,
      "application_submitted",
      {
        applicationId: newApp.id,
        propertyId: prop.id,
        propertyName: newApp.property_name,
        tenantName: newApp.tenant_name,
      },
      {
        recipientIds: [prop.landlord_id],
        propertyId: prop.id,
        actingUserId: user.id,
      }
    );
    saveDemoStore(notifRes.store);
    broadcastDemoSync("notification");
    return { success: true, application: newApp };
  }

  if (method === "GET" && path === "/applications/me") {
    const user = requireAuth(options, store);
    const apps = store.applications.filter((a) => a.tenant_id === user.id);
    return { success: true, applications: apps };
  }

  if (method === "GET" && path === "/applications/landlord") {
    const user = requireAuth(options, store);
    const apps = filterByScope(store.applications, user, options, store, "property_id", "landlord_id");
    return { success: true, applications: apps };
  }

  const appStatusMatch = path.match(/^\/applications\/([^/]+)\/status$/);
  if (method === "PATCH" && appStatusMatch) {
    const user = requireAuth(options, store);
    const appId = decodeURIComponent(appStatusMatch[1]);
    const app = store.applications.find((a) => a.id === appId);
    if (!app) throw new MockHttpError(404, "Application not found.");
    app.status = body.status || app.status;
    if (body.rejectionReason) app.rejection_reason = body.rejectionReason;
    if (app.status === "approved") {
      app.approved_at = new Date().toISOString();
      app.offer_expires_at = new Date(Date.now() + 72 * 3600000).toISOString();
      const existingLease = store.leases.find((l) => l.application_id === app.id);
      if (!existingLease) {
        const start = new Date();
        const end = new Date(start.getTime() + 365 * 86400000);
        store.leases.unshift({
          id: nextId("lease"),
          property_id: app.property_id,
          propertyId: app.property_id,
          property_name: app.property_name,
          propertyName: app.property_name,
          landlord_id: app.landlord_id,
          landlordId: app.landlord_id,
          landlord_name: user.full_name || "Deji Adeyemi",
          tenant_id: app.tenant_id,
          tenantId: app.tenant_id,
          tenant_name: app.tenant_name,
          tenant_email: app.tenant_email,
          application_id: app.id,
          start_date: start.toISOString().slice(0, 10),
          end_date: end.toISOString().slice(0, 10),
          rent_amount: app.rent_amount || 1200000,
          rent_period: "annual",
          status: "draft",
          tenant_signed: false,
          landlord_signed: false,
          created_at: new Date().toISOString(),
        });
      }
    }
    saveDemoStore(store);
    return { success: true, application: app };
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
    if (user.role === "tenant") lease.tenant_signed = true;
    else lease.landlord_signed = true;
    if (lease.tenant_signed && lease.landlord_signed) {
      lease.status = "signed";
      lease.signed_at = new Date().toISOString();
    }
    saveDemoStore(store);
    return { message: "Lease signed.", lease };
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
      lodaleFee: Number(body.lodaleFee || Math.round(amount * 0.015)),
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
      created_at: new Date().toISOString(),
    };
    store.invoices.unshift(newInv);
    if (newInv.tenant_id) {
      store.notifications.unshift({
        id: nextId("notif"),
        user_id: newInv.tenant_id,
        title: "New Invoice Issued",
        message: `${newInv.invoiceNumber} for ${newInv.property_name} is ready.`,
        type: "invoice",
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
    saveDemoStore(store);
    return newInv;
  }

  const payMatch = path.match(/^\/rent\/pay\/([^/]+)$/);
  if (method === "POST" && payMatch) {
    requireAuth(options, store);
    const invId = decodeURIComponent(payMatch[1]);
    const inv = store.invoices.find((i) => i.id === invId);
    if (!inv) throw new MockHttpError(404, "Invoice not found.");

    const amountPaid = Number(body.amount || inv.balance || inv.amount);
    inv.paid_amount = Number(inv.paid_amount || 0) + amountPaid;
    inv.paidAmount = inv.paid_amount;
    inv.balance = Math.max(0, Number(inv.amount) - inv.paid_amount);
    inv.status = inv.balance === 0 ? "paid" : "partial";
    inv.paid_at = new Date().toISOString();
    inv.payment_method = body.paymentMethod || "Bank Transfer";
    inv.payment_reference = body.paymentReference || `PAY-${Date.now().toString(36).toUpperCase()}`;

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
      amount: amountPaid,
      date: inv.paid_at,
      method: inv.payment_method,
      reference: inv.payment_reference,
    };
    store.receipts.unshift(receipt);
    store.transactions.unshift({
      id: nextId("txn"),
      reference: inv.payment_reference,
      payerName: inv.tenant_name,
      recipientName: "Deji Adeyemi",
      propertyName: inv.property_name,
      amount: amountPaid,
      fee: Math.round(amountPaid * 0.015),
      method: inv.payment_method,
      status: "completed",
      refundApprovals: [],
      createdAt: inv.paid_at,
    });
    saveDemoStore(store);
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
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    store.maintenance.unshift(ticket);
    store.notifications.unshift({
      id: nextId("notif"),
      user_id: ticket.landlord_id,
      title: `Maintenance: ${ticket.title}`,
      message: `${ticket.tenant_name} logged a ${ticket.priority} request at ${ticket.property_name}.`,
      type: "maintenance",
      is_read: false,
      created_at: new Date().toISOString(),
    });
    saveDemoStore(store);
    return ticket;
  }

  const maintMatch = path.match(/^\/maintenance\/([^/]+)$/);
  if (method === "PATCH" && maintMatch) {
    requireAuth(options, store);
    const ticket = store.maintenance.find((m) => m.id === decodeURIComponent(maintMatch[1]));
    if (!ticket) throw new MockHttpError(404, "Maintenance ticket not found.");
    Object.assign(ticket, body, { updated_at: new Date().toISOString() });
    saveDemoStore(store);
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
    saveDemoStore(store);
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
      created_at: new Date().toISOString(),
    };
    store.ratings.unshift(newRating);
    saveDemoStore(store);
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
      created_at: new Date().toISOString(),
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
    saveDemoStore(store);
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
      created_at: new Date().toISOString(),
    };
    thread.messages.push(reply);
    thread.last_message = reply.message;
    thread.last_message_time = reply.created_at;
    saveDemoStore(store);
    return reply;
  }

  return null;
}

