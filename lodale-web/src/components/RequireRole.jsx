import { Navigate, useLocation } from "react-router-dom";
import { safeGetItem } from "../utils/safeStorage";

const readAuth = (key) => safeGetItem("session", key) || safeGetItem("local", key);

function resolvePrimaryRole() {
  try {
    const rawUser = readAuth("lodale_user");
    const parsed = rawUser ? JSON.parse(rawUser) : null;
    if (parsed?.primary_role) return String(parsed.primary_role).toLowerCase();
  } catch {
    // ignore
  }
  return String(readAuth("primary_role") || readAuth("userRole") || "").toLowerCase();
}

export default function RequireRole({ roles = [], children }) {
  const location = useLocation();
  const isAuth = readAuth("isAuthenticated") === "true";
  const adminAuth = readAuth("adminAuthenticated") === "true";
  const token = readAuth("lodale_token");
  const role = resolvePrimaryRole();

  if (!isAuth && !adminAuth && !token) {
    const loginPath = roles.includes("admin") && roles.length === 1 ? "/login/admin" : "/login";
    return <Navigate to={loginPath} replace state={{ fromProtected: true, from: location.pathname }} />;
  }

  const effectiveRole = adminAuth && !role ? "admin" : role;
  const allowed = roles.map((r) => r.toLowerCase());

  if (effectiveRole && !allowed.includes(effectiveRole)) {
    return <Navigate to="/access-denied" replace />;
  }

  if (
    effectiveRole === "landlord" &&
    location.pathname !== "/fee-disclosure" &&
    readAuth("lodale_fee_ack_required") === "true"
  ) {
    const nextTarget = `${location.pathname}${location.search || ""}`;
    return <Navigate to={`/fee-disclosure?next=${encodeURIComponent(nextTarget)}`} replace />;
  }

  return children;
}
