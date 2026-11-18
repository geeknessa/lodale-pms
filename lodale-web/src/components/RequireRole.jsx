import { Navigate, useLocation } from "react-router-dom";
import { safeGetItem } from "../utils/safeStorage";

const readAuth = (key) => safeGetItem("session", key) || safeGetItem("local", key);

export default function RequireRole({ roles = [], children }) {
  const location = useLocation();
  const isAuth = readAuth("isAuthenticated") === "true";
  const adminAuth = readAuth("adminAuthenticated") === "true";
  const token = readAuth("lodale_token");
  const role = (readAuth("userRole") || "").toLowerCase();

  if (!isAuth && !adminAuth && !token) {
    const loginPath = roles.includes("admin") && roles.length === 1 ? "/admin/login" : "/login";
    return <Navigate to={loginPath} replace state={{ fromProtected: true, from: location.pathname }} />;
  }

  const effectiveRole = adminAuth && !role ? "admin" : role;
  const allowed = roles.map((r) => r.toLowerCase());

  if (effectiveRole && !allowed.includes(effectiveRole)) {
    return <Navigate to="/access-denied" replace />;
  }

  return children;
}
