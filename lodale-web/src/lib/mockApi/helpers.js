import { safeGetItem } from "../../utils/safeStorage";

export class MockHttpError extends Error {
  constructor(status, message, extras = {}) {
    super(message);
    this.name = "MockHttpError";
    this.status = status;
    if (extras && typeof extras === "object") {
      Object.assign(this, extras);
    }
  }
}

export function simulateLatency() {
  const ms = 200 + Math.floor(Math.random() * 201);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseRequestBody(options = {}) {
  const raw = options.body;
  if (!raw) return {};
  if (typeof FormData !== "undefined" && raw instanceof FormData) {
    const out = {};
    for (const [k, v] of raw.entries()) {
      out[k] = v;
    }
    return out;
  }
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (typeof raw === "object") return raw;
  return {};
}

export function getTokenFromOptions(options = {}) {
  const headerAuth =
    options.headers?.Authorization ||
    options.headers?.authorization ||
    "";
  if (headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }
  return safeGetItem("session", "lodale_token") || "";
}

export function getSessionIdFromOptions(options = {}) {
  const token = getTokenFromOptions(options);
  if (token.startsWith("demo-token::")) {
    const parts = token.split("::");
    return parts[2] || "default";
  }
  return "default";
}

export function getAuthUser(options, store) {
  const token = getTokenFromOptions(options);
  if (!token) return null;
  if (token.startsWith("demo-token::")) {
    const parts = token.split("::");
    const userId = parts[1];
    return store.users.find((u) => u.id === userId) || null;
  }
  // Fallback: check session user
  try {
    const rawUser = safeGetItem("session", "lodale_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.id) {
        return store.users.find((u) => u.id === parsed.id) || null;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function requireAuth(options, store) {
  const user = getAuthUser(options, store);
  if (!user) {
    throw new MockHttpError(401, "You don't have permission to perform this action. Please log in and try again.");
  }
  return user;
}

export function requireRole(user, allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    throw new MockHttpError(403, "You don't have permission to perform this action.");
  }
}

export function getActingForLandlordId(options = {}) {
  const headerVal =
    options.headers?.["X-Acting-For"] ||
    options.headers?.["x-acting-for"] ||
    "";
  if (headerVal) return headerVal;
  try {
    return window.sessionStorage.getItem("lodale_acting_for_landlord_id") || "";
  } catch {
    return "";
  }
}

export function resolveManagerOrLandlordScope(user, options, store) {
  if (user.role === "landlord") {
    return { landlordId: user.id, propertyIds: null, isManager: false, link: null };
  }
  if (user.role === "manager") {
    const acceptedLinks = (store.managers || []).filter(
      (m) =>
        (m.userId === user.id || m.email === user.email) &&
        ["accepted", "active"].includes(String(m.status || "").toLowerCase())
    );
    const requestedId = getActingForLandlordId(options);
    const link =
      acceptedLinks.find((m) => String(m.landlordId) === String(requestedId)) ||
      acceptedLinks[0] ||
      null;
    if (!link) {
      return { landlordId: null, propertyIds: [], isManager: true, link: null };
    }
    return {
      landlordId: link.landlordId,
      propertyIds: Array.isArray(link.propertyIds) ? link.propertyIds : [],
      isManager: true,
      link,
    };
  }
  return { landlordId: null, propertyIds: null, isManager: false, link: null };
}

export function nextId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
