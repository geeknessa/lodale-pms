import { now as demoNow } from "./clock";

export function getTenantInvoices(store, tenantId) {
  return (store?.invoices || []).filter((i) => String(i.tenant_id || i.tenantId) === String(tenantId));
}

export function getTenantReceipts(store, tenantId) {
  return (store?.receipts || []).filter((r) => String(r.tenant_id || r.tenantId) === String(tenantId));
}

export function getTenantOverdueInvoices(store, tenantId) {
  const now = demoNow();
  return getTenantInvoices(store, tenantId).filter((inv) => {
    if (["paid", "void", "scheduled"].includes(String(inv.status || "").toLowerCase())) return false;
    if (String(inv.status || "").toLowerCase() === "overdue") return true;
    const due = inv.dueDate || inv.due_date;
    return due ? new Date(due).getTime() < now - 86400000 : false;
  });
}

export function getTenantBalance(store, tenantId) {
  return getTenantInvoices(store, tenantId)
    .filter((inv) => ["overdue", "pending", "partial"].includes(String(inv.status || "").toLowerCase()))
    .reduce((sum, inv) => sum + Number(inv.balance ?? (Number(inv.amount || 0) - Number(inv.paid_amount || 0))), 0);
}

export function getTenantNextRentDue(store, tenantId) {
  const now = demoNow();
  const candidates = getTenantInvoices(store, tenantId)
    .filter((inv) => {
      const st = String(inv.status || "").toLowerCase();
      if (st === "paid" || st === "void" || st === "overdue") return false;
      const due = inv.dueDate || inv.due_date;
      if (!due) return false;
      return new Date(due).getTime() >= now - 86400000;
    })
    .sort((a, b) => new Date(a.dueDate || a.due_date) - new Date(b.dueDate || b.due_date));

  const next = candidates[0] || null;
  if (!next) return null;
  const dueMs = new Date(next.dueDate || next.due_date).getTime();
  const daysUntil = Math.max(0, Math.ceil((dueMs - now) / 86400000));
  return { ...next, daysUntil };
}

export function getLeaseProgress(lease) {
  if (!lease?.start_date || !lease?.end_date) {
    return { daysLeft: 0, totalDays: 365, percent: 0, isExpiringSoon: false };
  }
  const start = new Date(lease.start_date).getTime();
  const end = new Date(lease.end_date).getTime();
  const now = demoNow();
  const totalDays = Math.max(1, Math.round((end - start) / 86400000));
  const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((now - start) / 86400000)));
  const daysLeft = Math.max(0, Math.ceil((end - now) / 86400000));
  const percent = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));
  return {
    daysLeft,
    totalDays,
    percent,
    isExpiringSoon: daysLeft <= 90 && daysLeft > 0,
  };
}

export function getLandlordKpis(store, landlordId, propertyIds = null) {
  const props = (store?.properties || []).filter(
    (p) =>
      String(p.landlord_id) === String(landlordId) &&
      (!propertyIds || propertyIds.includes(p.id))
  );
  const propIdSet = new Set(props.map((p) => p.id));

  let unitCount = 0;
  let occupiedCount = 0;
  for (const p of props) {
    const units = Array.isArray(p.units) ? p.units : [];
    unitCount += units.length;
    occupiedCount += units.filter((u) => String(u.status).toLowerCase() === "occupied").length;
  }

  const tenants = (store?.landlordTenants || []).filter(
    (t) => String(t.landlord_id) === String(landlordId) && (!propertyIds || propIdSet.has(t.property_id))
  );

  const receipts = (store?.receipts || []).filter(
    (r) => String(r.landlord_id) === String(landlordId) && (!propertyIds || propIdSet.has(r.property_id))
  );
  const totalCollected = receipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const totalPlatformFees = receipts.reduce((sum, r) => sum + Number(r.fee ?? Math.round((Number(r.amount || 0) * 300) / 10000)), 0);
  const totalNetAfterFees = Math.max(0, totalCollected - totalPlatformFees);

  const thirtyDaysAgo = demoNow() - 30 * 86400000;
  const monthRentReceived = receipts
    .filter((r) => r.date && new Date(r.date).getTime() >= thirtyDaysAgo)
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const invoices = (store?.invoices || []).filter(
    (i) => String(i.landlord_id) === String(landlordId) && (!propertyIds || propIdSet.has(i.property_id))
  );
  const overdueCount = invoices.filter((i) => String(i.status).toLowerCase() === "overdue").length;

  const pendingMaintenanceCount = (store?.maintenance || []).filter(
    (m) =>
      String(m.landlord_id) === String(landlordId) &&
      (!propertyIds || propIdSet.has(m.property_id)) &&
      !["resolved", "closed"].includes(String(m.status).toLowerCase())
  ).length;

  const pendingAppsCount = (store?.applications || []).filter(
    (a) =>
      String(a.landlord_id) === String(landlordId) &&
      (!propertyIds || propIdSet.has(a.property_id)) &&
      [
        "submitted",
        "under_review",
        "info_requested",
        "shortlisted",
        "approved",
        "offer_sent",
        "offer_accepted",
        "lease_in_progress",
        "awaiting_move_in_payment",
        "ready_for_move_in",
        "pending",
        "screening",
        "inspection_scheduled",
      ].includes(String(a.status).toLowerCase())
  ).length;

  return {
    propertyCount: props.length,
    unitCount,
    occupiedCount,
    occupancyRate: unitCount > 0 ? Math.round((occupiedCount / unitCount) * 100) : 0,
    tenantCount: tenants.length,
    monthRentReceived,
    totalCollected,
    totalPlatformFees,
    totalNetAfterFees,
    overdueCount,
    pendingMaintenanceCount,
    pendingAppsCount,
  };
}

export function getAdminKpis(store) {
  const users = store?.users || [];
  const landlords = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "landlord").length;
  const tenants = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "tenant").length;
  const managers = users.filter((u) => String(u.primary_role || u.role).toLowerCase() === "manager").length;
  const liveListings = (store?.properties || []).filter((p) =>
    ["approved", "active", "live"].includes(String(p.status).toLowerCase())
  ).length;
  const pendingIdDocs = (store?.verifications || []).filter(
    (v) => v.status === "pending" && v.type === "alternative_id"
  ).length;
  const openSupport = (store?.supportThreads || []).filter(
    (t) => String(t.status || "open").toLowerCase() !== "resolved"
  ).length;
  const flaggedListings =
    (store?.properties || []).filter((p) => p.status === "pending" || p.flagged).length +
    (store?.propertyRequests || []).length;
  const flaggedReviews = (store?.flaggedReviews || []).filter((r) => r.status === "pending").length;

  return {
    totalUsers: users.length,
    landlords,
    tenants,
    managers,
    liveListings,
    pendingIdDocs,
    openSupport,
    flaggedListings,
    flaggedReviews,
  };
}

export function getUnreadNotificationCount(store, userId) {
  return getUnreadNotificationCountsByCategory(store, userId).total;
}

export function getUnreadNotificationCountsByCategory(store, userId) {
  const currentMs = demoNow();
  const counts = {
    total: 0,
    applications: 0,
    leases: 0,
    maintenance: 0,
    chat: 0,
    receipts: 0,
    managers: 0,
    properties: 0,
    users: 0,
    listings: 0,
    reviews: 0,
    support: 0,
    payments: 0,
    security: 0,
    system: 0,
  };
  for (const n of store?.notifications || []) {
    if (String(n.user_id || n.recipientId) !== String(userId)) continue;
    if (n.is_read || n.readAt || n.deletedAt) continue;
    if (n.snoozedUntil && new Date(n.snoozedUntil).getTime() > currentMs) continue;
    counts.total += 1;
    const cat = String(n.category || n.type || "system").toLowerCase();
    if (cat in counts && cat !== "total") {
      counts[cat] += 1;
    } else if (cat.includes("application") || cat.includes("viewing") || cat.includes("guarantor") || cat.includes("offer")) {
      counts.applications += 1;
    } else if (cat.includes("maintenance")) {
      counts.maintenance += 1;
    } else if (cat.includes("chat") || cat.includes("message")) {
      counts.chat += 1;
    } else if (cat.includes("receipt") || cat.includes("invoice") || cat.includes("rent")) {
      counts.receipts += 1;
    } else if (cat.includes("payment") || cat.includes("refund")) {
      counts.payments += 1;
    } else if (cat.includes("lease") || cat.includes("tenancy")) {
      counts.leases += 1;
    } else if (cat.includes("manager") || cat.includes("approval")) {
      counts.managers += 1;
    } else if (cat.includes("listing")) {
      counts.listings += 1;
    } else if (cat.includes("property")) {
      counts.properties += 1;
    } else {
      counts.system += 1;
    }
  }
  return counts;
}

export function getUnreadChatCount(store, userId) {
  return (store?.messages || []).filter(
    (m) => String(m.receiver_id) === String(userId) && !m.is_read
  ).length;
}

