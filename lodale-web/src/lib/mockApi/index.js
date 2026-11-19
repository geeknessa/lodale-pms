import { getDemoStore } from "../demoStore";
import { MockHttpError, simulateLatency } from "./helpers";
import { handleAuthRoute } from "./handlers/authHandlers";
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

export async function handleMockRequest(endpoint, options = {}) {
  await simulateLatency();

  const method = String(options.method || "GET").toUpperCase();
  const { path, query } = splitEndpoint(endpoint);
  const store = getDemoStore();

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

