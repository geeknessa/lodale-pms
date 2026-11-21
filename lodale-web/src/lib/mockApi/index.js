import { getDemoStore } from "../demoStore";
import { getAuthUser, getSessionIdFromOptions, MockHttpError, simulateLatency } from "./helpers";
import { handleAuthRoute, getMockFeeSettings } from "./handlers/authHandlers";
import { handlePropertyRoute } from "./handlers/propertyHandlers";
import { handleTenantLandlordRoute } from "./handlers/tenantLandlordHandlers";
import { handleAdminRoute } from "./handlers/adminHandlers";

function splitEndpoint(endpoint) {
  const [rawPath, rawQuery = ""] = String(endpoint || "").split("?");
  const normalizedPath = rawPath.length > 1 && rawPath.endsWith("/")
    ? rawPath.slice(0, -1)
    : rawPath;
  return {
    path: normalizedPath || "/",
    query: new URLSearchParams(rawQuery),
  };
}

function isFeeGateExemptPath(path) {
  return (
    path.startsWith("/auth") ||
    path.startsWith("/fees") ||
    path.startsWith("/health") ||
    path.startsWith("/identity") ||
    path.startsWith("/invites") ||
    path.startsWith("/guarantor") ||
    path.startsWith("/receipts/verify") ||
    path.includes("/pay-restoration-fee")
  );
}

export async function handleMockRequest(endpoint, options = {}) {
  await simulateLatency();

  const method = String(options.method || "GET").toUpperCase();
  const { path, query } = splitEndpoint(endpoint);
  const store = getDemoStore();

  if (!isFeeGateExemptPath(path)) {
    const authUser = getAuthUser(options, store);
    if (authUser && String(authUser.primary_role || authUser.role || "").toLowerCase() === "landlord") {
      const feeCfg = getMockFeeSettings(store);
      const sessionId = getSessionIdFromOptions(options);
      const acks = Array.isArray(store.landlordFeeAcknowledgements) ? store.landlordFeeAcknowledgements : [];
      const hasAck = acks.some(
        (a) =>
          String(a.user_id) === String(authUser.id) &&
          String(a.session_id) === String(sessionId) &&
          Number(a.fee_version) === Number(feeCfg.version)
      );
      if (!hasAck) {
        throw new MockHttpError(
          403,
          "You must review and accept the Lodale platform fee disclosure before continuing.",
          { code: "FEE_ACK_REQUIRED", feeVersion: Number(feeCfg.version) }
        );
      }
    }
  }

  const result =
    handleAuthRoute(method, path, options, store) ??
    handlePropertyRoute(method, path, query, options, store) ??
    handleTenantLandlordRoute(method, path, query, options, store) ??
    handleAdminRoute(method, path, options, store);

  if (result === null) {
    throw new MockHttpError(
      404,
      `Mock endpoint not implemented for ${method} ${path}`
    );
  }

  return result;
}

