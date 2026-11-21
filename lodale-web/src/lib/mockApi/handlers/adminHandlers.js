import { saveDemoStore } from "../../demoStore";
import { broadcastDemoSync } from "../../demoStore/clock";
import { notifyInStore } from "../../notifications";
import { MockHttpError, nextId, parseRequestBody, requireAuth, requireRole } from "../helpers";

function appendAudit(store, user, action, target, reason = "") {
  store.auditLogs.unshift({
    id: nextId("aud"),
    actorName: user.full_name || "System Admin",
    actorRole: user.role,
    action,
    target,
    reason,
    createdAt: new Date().toISOString(),
  });
}

export function handleAdminRoute(method, path, options, store) {
  if (!path.startsWith("/admin")) return null;

  const user = requireAuth(options, store);
  requireRole(user, ["admin"]);
  const body = parseRequestBody(options);

  if (method === "GET" && (path === "/admin/properties/pending" || path === "/admin/properties")) {
    return store.properties.filter((p) => p.status === "pending" || p.flagged);
  }

  if (method === "GET" && path === "/admin/properties/requests") {
    return { requests: store.propertyRequests || [] };
  }

  const reviewMatch = path.match(/^\/admin\/properties\/([^/]+)\/review$/);
  if (method === "POST" && reviewMatch) {
    const prop = store.properties.find((p) => p.id === decodeURIComponent(reviewMatch[1]));
    if (!prop) throw new MockHttpError(404, "Property not found.");
    const action = String(body.action || "approve").toLowerCase();
    prop.status = action.includes("approve") ? "approved" : "rejected";
    prop.flagged = false;
    appendAudit(store, user, `LISTING_${prop.status.toUpperCase()}`, prop.title || prop.name, body.reason || body.notes);
    const evKey = prop.status === "approved" ? "listing_approved" : "listing_rejected";
    const res = notifyInStore(
      store,
      evKey,
      { propertyId: prop.id, propertyName: prop.title || prop.name, reason: body.reason || body.notes || "" },
      { recipientIds: [prop.landlord_id], propertyId: prop.id, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return {
      property: prop,
      action,
      status: prop.status,
      queue_status: prop.status,
      approval_type: prop.approval_type,
      message: `Property ${prop.status}.`,
    };
  }

  const reqActionMatch = path.match(/^\/admin\/properties\/([^/]+)\/(approve-deletion|reject-deletion|approve-suspension|reject-suspension)$/);
  if (method === "POST" && reqActionMatch) {
    const propId = decodeURIComponent(reqActionMatch[1]);
    const op = reqActionMatch[2];
    const prop = store.properties.find((p) => p.id === propId);
    if (op === "approve-deletion" && prop) {
      store.properties = store.properties.filter((p) => p.id !== propId);
      store.recycleBin.deletedProperties.unshift({
        id: prop.id,
        title: prop.title || prop.name,
        city: prop.city,
        landlord_name: prop.landlordName,
        deleted_at: new Date().toISOString(),
        restoration_fee: 15000,
      });
    } else if (op === "approve-suspension" && prop) {
      prop.status = "suspended";
      prop.suspension_requested = false;
    } else if (prop) {
      prop.deletion_requested = false;
      prop.suspension_requested = false;
    }
    store.propertyRequests = store.propertyRequests.filter((r) => r.property_id !== propId);
    appendAudit(store, user, op.toUpperCase(), prop?.title || propId);
    saveDemoStore(store);
    return { message: `Request ${op} completed.`, property: prop || null, result: { ok: true } };
  }

  if (method === "GET" && path === "/admin/users") {
    return store.users.map((u) => {
      const copy = { ...u };
      delete copy.password;
      return copy;
    });
  }

  const userStatusMatch = path.match(/^\/admin\/users\/([^/]+)\/status$/);
  if (method === "PATCH" && userStatusMatch) {
    const target = store.users.find((u) => u.id === decodeURIComponent(userStatusMatch[1]));
    if (!target) throw new MockHttpError(404, "User not found.");
    target.status = body.status || target.status;
    appendAudit(store, user, "USER_STATUS_UPDATED", `${target.full_name} -> ${target.status}`);
    const evKey = String(target.status).toLowerCase() === "suspended" ? "account_suspended" : "account_reactivated";
    const res = notifyInStore(store, evKey, {}, { recipientIds: [target.id], includeManagers: false, actingUserId: user.id });
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return { message: "User status updated.", user: target };
  }

  const userDelMatch = path.match(/^\/admin\/users\/([^/]+)$/);
  if (method === "DELETE" && userDelMatch) {
    const userId = decodeURIComponent(userDelMatch[1]);
    const idx = store.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new MockHttpError(404, "User not found.");
    const [removed] = store.users.splice(idx, 1);
    store.recycleBin.deletedUsers.unshift({
      id: removed.id,
      full_name: removed.full_name,
      email: removed.email,
      role: removed.role,
      deleted_at: new Date().toISOString(),
      restoration_fee: 5000,
    });
    appendAudit(store, user, "USER_DELETED", removed.full_name);
    saveDemoStore(store);
    return { message: "User moved to recycle bin.", user: removed };
  }

  if (method === "GET" && path === "/admin/recycle-bin") {
    return store.recycleBin;
  }

  if (method === "POST" && path === "/admin/recycle-bin/restore") {
    const { itemType, itemId } = body;
    if (itemType === "user") {
      const idx = store.recycleBin.deletedUsers.findIndex((u) => u.id === itemId);
      if (idx === -1) throw new MockHttpError(404, "Deleted user not found.");
      const [restored] = store.recycleBin.deletedUsers.splice(idx, 1);
      const userObj = {
        id: restored.id,
        full_name: restored.full_name,
        first_name: restored.full_name.split(" ")[0],
        last_name: restored.full_name.split(" ").slice(1).join(" "),
        email: restored.email,
        role: restored.role,
        status: "active",
        nin_verified: true,
        id_verification_status: "verified",
      };
      store.users.unshift(userObj);
      appendAudit(store, user, "USER_RESTORED", restored.full_name);
      saveDemoStore(store);
      return { success: true, message: "User restored.", user: userObj };
    }
    const idx = store.recycleBin.deletedProperties.findIndex((p) => p.id === itemId);
    if (idx === -1) throw new MockHttpError(404, "Deleted property not found.");
    const [restoredProp] = store.recycleBin.deletedProperties.splice(idx, 1);
    const propObj = {
      id: restoredProp.id,
      name: restoredProp.title,
      title: restoredProp.title,
      city: restoredProp.city,
      landlordName: restoredProp.landlord_name,
      status: "approved",
      rent: 1800000,
      price: 1800000,
      units: [],
      blocks: [],
    };
    store.properties.unshift(propObj);
    appendAudit(store, user, "PROPERTY_RESTORED", restoredProp.title);
    saveDemoStore(store);
    return { success: true, message: "Property restored.", property: propObj };
  }

  if (method === "GET" && path === "/admin/verifications") {
    return store.verifications;
  }

  const verMatch = path.match(/^\/admin\/verifications\/([^/]+)$/);
  if (method === "PATCH" && verMatch) {
    const ver = store.verifications.find((v) => v.id === decodeURIComponent(verMatch[1]));
    if (!ver) throw new MockHttpError(404, "Verification item not found.");
    ver.status = body.status || ver.status;
    if (ver.status === "approved") {
      const targetUser = store.users.find((u) => u.id === ver.userId);
      if (targetUser) {
        targetUser.nin_verified = true;
        targetUser.id_verification_status = "verified";
        targetUser.verification_status = "verified";
      }
    }
    appendAudit(store, user, "VERIFICATION_REVIEWED", `${ver.userName} (${ver.status})`, body.note);
    const evKey = ver.status === "approved" ? "id_document_approved" : "id_document_rejected";
    const res = notifyInStore(
      store,
      evKey,
      { reason: body.note || "Document mismatch" },
      { recipientIds: [ver.userId], includeManagers: false, actingUserId: user.id }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    return ver;
  }

  if (method === "GET" && path === "/admin/audit-log") {
    return store.auditLogs;
  }

  if (method === "POST" && path === "/admin/audit-log") {
    appendAudit(store, user, body.action || "ADMIN_ACTION", body.target || "", body.reason || "");
    saveDemoStore(store);
    return store.auditLogs[0];
  }

  if (method === "GET" && path === "/admin/health") {
    return {
      status: "healthy",
      uptimeSeconds: 86420,
      apiLatencyMs: 42,
      queueDepth: store.properties.filter((p) => p.status === "pending").length,
      autoApprovalPaused: Boolean(store.autoApprovalPaused),
    };
  }

  if (method === "GET" && path === "/admin/transactions") {
    return store.transactions;
  }

  if (method === "GET" && path === "/admin/revenue") {
    const ledger = Array.isArray(store.platformFeeLedger) ? store.platformFeeLedger : [];
    const now = new Date();
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let totalEarnedKobo = 0;
    let totalReversedKobo = 0;
    let thisMonthEarnedKobo = 0;
    let thisMonthReversedKobo = 0;
    const byLandlordMap = new Map();

    for (const row of ledger) {
      const kobo = Number(row.fee_kobo ?? Math.round(Number(row.fee || 0) * 100));
      const ym = String(row.created_at || "").slice(0, 7);
      const ll = store.users.find((u) => String(u.id) === String(row.landlord_id));
      const llName = ll?.full_name || "Landlord";
      if (!byLandlordMap.has(row.landlord_id)) {
        byLandlordMap.set(row.landlord_id, {
          landlord_id: row.landlord_id,
          landlord_name: llName,
          landlord_email: ll?.email || "",
          earned_kobo: 0,
          reversed_kobo: 0,
          net_fee_kobo: 0,
          net_fee: 0,
        });
      }
      const entry = byLandlordMap.get(row.landlord_id);
      if (row.status === "reversed") {
        totalReversedKobo += kobo;
        if (ym === curYm) thisMonthReversedKobo += kobo;
        entry.reversed_kobo += kobo;
      } else {
        totalEarnedKobo += kobo;
        if (ym === curYm) thisMonthEarnedKobo += kobo;
        entry.earned_kobo += kobo;
      }
      entry.net_fee_kobo = entry.earned_kobo - entry.reversed_kobo;
      entry.net_fee = entry.net_fee_kobo / 100;
    }

    const totalNetFeeKobo = totalEarnedKobo - totalReversedKobo;
    const thisMonthNetFeeKobo = thisMonthEarnedKobo - thisMonthReversedKobo;
    return {
      totalEarnedKobo,
      totalReversedKobo,
      totalNetFeeKobo,
      totalNetFee: totalNetFeeKobo / 100,
      thisMonthEarnedKobo,
      thisMonthReversedKobo,
      thisMonthNetFeeKobo,
      thisMonthNetFee: thisMonthNetFeeKobo / 100,
      byLandlord: Array.from(byLandlordMap.values()),
    };
  }

  if (method === "POST" && path === "/admin/transactions/export-csv") {
    appendAudit(store, user, "TRANSACTIONS_EXPORTED_CSV", `count=${store.transactions.length}`);
    saveDemoStore(store);
    return { ok: true, count: store.transactions.length };
  }

  const txnRefundMatch = path.match(/^\/admin\/transactions\/([^/]+)\/refund$/);
  if (method === "POST" && txnRefundMatch) {
    const txn = store.transactions.find((t) => t.id === decodeURIComponent(txnRefundMatch[1]));
    if (!txn) throw new MockHttpError(404, "Transaction not found.");
    txn.status = "refunded";
    if (!Array.isArray(store.platformFeeLedger)) store.platformFeeLedger = [];
    const feeKobo = Number(txn.platform_fee_kobo ?? Math.round(Number(txn.fee || 0) * 100));
    if (feeKobo > 0) {
      store.platformFeeLedger.unshift({
        id: nextId("pfl"),
        payment_id: txn.id,
        landlord_id: txn.landlord_id || "usr-landlord-deji",
        fee_kobo: feeKobo,
        fee: feeKobo / 100,
        status: "reversed",
        created_at: new Date().toISOString(),
        reversed_at: new Date().toISOString(),
        reason: body.reason || "Admin refund reversal",
      });
    }
    appendAudit(store, user, "TRANSACTION_REFUNDED", txn.reference, body.reason);
    saveDemoStore(store);
    return txn;
  }

  if (method === "GET" && path === "/admin/settings") {
    return store.platformSettings;
  }

  const setSecMatch = path.match(/^\/admin\/settings\/([^/]+)$/);
  if (method === "PUT" && setSecMatch) {
    const section = decodeURIComponent(setSecMatch[1]);
    const current = store.platformSettings[section] || { value: {}, history: [] };
    current.history = current.history || [];
    const prevVersion = Number(current.value?.version || current.history.length || 1);
    current.history.unshift({
      version: prevVersion,
      value: { ...current.value },
      updatedAt: current.updatedAt || new Date().toISOString(),
      updatedBy: user.full_name,
    });
    const nextVal = { ...(body.value || body) };
    if (section === "fees") {
      nextVal.version = prevVersion + 1;
    }
    current.value = nextVal;
    current.updatedAt = new Date().toISOString();
    store.platformSettings[section] = current;
    appendAudit(store, user, "SETTINGS_UPDATED", section);
    saveDemoStore(store);
    return current;
  }

  const setRollMatch = path.match(/^\/admin\/settings\/([^/]+)\/rollback$/);
  if (method === "POST" && setRollMatch) {
    const section = decodeURIComponent(setRollMatch[1]);
    const current = store.platformSettings[section];
    if (!current || !current.history?.length) {
      throw new MockHttpError(400, "No previous settings version available.");
    }
    const prevVersion = Number(current.value?.version || current.history.length || 1);
    const prev = current.history.shift();
    current.value = section === "fees" ? { ...prev.value, version: prevVersion + 1 } : prev.value;
    current.updatedAt = new Date().toISOString();
    appendAudit(store, user, "SETTINGS_ROLLED_BACK", section);
    saveDemoStore(store);
    return current;
  }

  return null;
}

