import jwt from "jsonwebtoken";
import { pool } from "../db/db.js";
import { getActiveFeeSettings } from "../services/paymentSettlementService.js";

const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
if (!JWT_SECRET) {
  console.error("[FATAL] JWT_SECRET environment variable is required.");
  process.exit(1);
}

const userStatusCache = new Map();
const CACHE_TTL_MS = 30 * 1000;

export const invalidateUserStatusCache = (userId) => {
  if (userId) userStatusCache.delete(String(userId));
};

async function loadUserStatus(userId) {
  const now = Date.now();
  const cached = userStatusCache.get(String(userId));
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached;
  }
  const result = await pool.query(
    `SELECT id, email, first_name, last_name, primary_role, id_verification_status,
            account_status, token_version, restoration_fee_amount, restoration_fee_kobo, two_factor_enabled
     FROM users
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId]
  );
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  const record = {
    id: row.id,
    email: row.email,
    name: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.email,
    role: String(row.primary_role || "tenant").toLowerCase(),
    idVerificationStatus: String(row.id_verification_status || "unverified").toLowerCase(),
    status: String(row.account_status || "active").toLowerCase(),
    tokenVersion: Number(row.token_version || 0),
    restorationFeeAmount: Number(row.restoration_fee_kobo || 0) > 0
      ? Math.round(Number(row.restoration_fee_kobo) / 100)
      : Number(row.restoration_fee_amount || 5000),
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    timestamp: now,
  };
  userStatusCache.set(String(userId), record);
  return record;
}

export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized: No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.sub || decoded.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized: Invalid token payload" });
    }

    const userRecord = await loadUserStatus(userId);
    if (!userRecord) {
      return res.status(401).json({ error: "Unauthorized: User not found" });
    }

    if (decoded.tv !== undefined && Number(decoded.tv) !== userRecord.tokenVersion) {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }

    req.user = {
      ...decoded,
      id: userRecord.id,
      sub: userRecord.id,
      email: userRecord.email,
      name: userRecord.name,
      role: userRecord.role,
      primary_role: userRecord.role,
      id_verification_status: userRecord.idVerificationStatus,
      two_factor_enabled: userRecord.twoFactorEnabled,
      sid: String(decoded.sid || "default"),
    };

    if (userRecord.role === "admin") {
      return next();
    }

    const status = userRecord.status;
    if (status === "suspended") {
      return res.status(403).json({ error: "Your account has been suspended. Contact support for assistance." });
    }
    if (["deleted_by_user", "deactivated", "archived", "deleted"].includes(status)) {
      return res.status(403).json({
        error: "Your account is deactivated/closed. If you wish to reactivate your account, contact admin for account restoration.",
        isDeactivated: true,
        email: userRecord.email,
      });
    }
    if (status === "pending_restoration_fee") {
      const url = req.originalUrl || req.url || "";
      if (!url.includes("/pay-restoration-fee") && !url.endsWith("/me")) {
        return res.status(402).json({
          error: `Account restoration fee of ₦${Number(userRecord.restorationFeeAmount).toLocaleString()} is required before accessing your account.`,
          requiresRestorationFee: true,
          restorationFeeAmount: userRecord.restorationFeeAmount,
        });
      }
    }

    if (userRecord.role === "landlord") {
      const rawUrl = (req.originalUrl || req.url || "").split("?")[0];
      const isFeeAckExempt =
        rawUrl.startsWith("/api/auth") ||
        rawUrl.startsWith("/api/fees") ||
        rawUrl.startsWith("/api/verifications") ||
        rawUrl.startsWith("/api/health") ||
        rawUrl.startsWith("/api/webhooks") ||
        rawUrl.startsWith("/api/verify") ||
        rawUrl.startsWith("/api/receipts/verify") ||
        rawUrl.includes("/pay-restoration-fee");
      if (!isFeeAckExempt) {
        const feeSettings = await getActiveFeeSettings(pool);
        const feeVersion = Number(feeSettings.version || 1);
        const sessionId = String(req.user.sid || "default");
        const { rows: ackRows } = await pool.query(
          `SELECT 1 FROM landlord_fee_acknowledgements
           WHERE user_id = $1 AND session_id = $2 AND fee_version = $3
           LIMIT 1`,
          [userRecord.id, sessionId, feeVersion]
        );
        if (ackRows.length === 0) {
          return res.status(403).json({
            error: "You must review and accept the Lodale platform fee disclosure before continuing.",
            code: "FEE_ACK_REQUIRED",
            feeVersion,
          });
        }
      }
    }

    next();
  } catch (err) {
    if (err.name === "TokenExpiredError" || err.name === "JsonWebTokenError") {
      return res.status(401).json({ error: "Unauthorized: Invalid or expired token" });
    }
    console.error("[authMiddleware]", err.message);
    return res.status(401).json({ error: "Unauthorized" });
  }
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.split(" ")[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      const userId = decoded.sub || decoded.id;
      if (userId) {
        const userRecord = await loadUserStatus(userId).catch(() => null);
        if (userRecord) {
          req.user = {
            ...decoded,
            id: userRecord.id,
            sub: userRecord.id,
            email: userRecord.email,
            name: userRecord.name,
            role: userRecord.role,
            primary_role: userRecord.role,
            id_verification_status: userRecord.idVerificationStatus,
          };
        }
      }
    }
  } catch {
    // optional auth ignores invalid tokens
  }
  next();
};

export const requireRole = (...roles) => {
  const allowed = roles.flat().map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const role = String(req.user.primary_role || req.user.role || "").toLowerCase();
    if (!allowed.includes(role)) {
      return res.status(403).json({ error: `Forbidden: Requires role ${allowed.join(" or ")}` });
    }
    next();
  };
};

export const requireVerified = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (req.user.role === "admin") return next();
  if (req.user.id_verification_status !== "verified") {
    return res.status(403).json({
      error: "Identity verification is required before performing this action.",
      code: "VERIFICATION_REQUIRED",
      id_verification_status: req.user.id_verification_status,
    });
  }
  next();
};

export const resolveScope = async (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });

  const role = req.user.primary_role || req.user.role;
  if (role === "landlord") {
    req.scope = {
      role: "landlord",
      landlordId: req.user.id,
      allowedPropertyIds: null, // all owned properties
      permissions: null,
      costLimitKobo: Number.MAX_SAFE_INTEGER,
      managerAccessId: null,
    };
    return next();
  }

  if (role === "manager") {
    const actingFor = req.headers["x-acting-for"];
    const { rows } = await pool.query(
      `SELECT id, landlord_id, property_ids, permissions, cost_limit_kobo,
              can_edit_properties, can_publish_listings, can_review_applications,
              can_decide_applications, can_manage_repairs, can_manage_invoices,
              can_view_finances, can_create_leases, can_sign_leases, can_start_end_tenancies,
              repair_cost_limit_kobo
       FROM manager_access
       WHERE manager_user_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND removed_at IS NULL`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(403).json({ error: "No active landlord delegation found for this manager." });
    }

    let link = null;
    if (actingFor) {
      link = rows.find((r) => String(r.landlord_id) === String(actingFor));
      if (!link) {
        return res.status(403).json({ error: "You do not have active access for the requested landlord." });
      }
    } else if (rows.length === 1) {
      link = rows[0];
    } else {
      return res.status(400).json({
        error: "X-Acting-For header is required when managing multiple landlords.",
        code: "ACTING_FOR_REQUIRED",
      });
    }

    const perms = {
      edit_properties: link.permissions?.edit_properties ?? link.can_edit_properties ?? false,
      publish_listings: link.permissions?.publish_listings ?? link.can_publish_listings ?? false,
      review_applications: link.permissions?.review_applications ?? link.can_review_applications ?? false,
      decide_applications: link.permissions?.decide_applications ?? link.can_decide_applications ?? false,
      manage_repairs: link.permissions?.manage_repairs ?? link.can_manage_repairs ?? false,
      manage_invoices: link.permissions?.manage_invoices ?? link.can_manage_invoices ?? false,
      view_financials: link.permissions?.view_financials ?? link.can_view_finances ?? false,
      create_leases: link.permissions?.create_leases ?? link.can_create_leases ?? false,
      sign_leases: link.permissions?.sign_leases ?? link.can_sign_leases ?? false,
      manage_tenancies: link.permissions?.manage_tenancies ?? link.can_start_end_tenancies ?? false,
      ...(link.permissions || {}),
    };

    req.scope = {
      role: "manager",
      landlordId: link.landlord_id,
      allowedPropertyIds: Array.isArray(link.property_ids) && link.property_ids.length > 0 ? link.property_ids : null,
      permissions: perms,
      costLimitKobo: Number(link.cost_limit_kobo ?? link.repair_cost_limit_kobo ?? 5000000),
      managerAccessId: link.id,
    };
    return next();
  }

  req.scope = {
    role,
    landlordId: null,
    allowedPropertyIds: null,
    permissions: null,
    costLimitKobo: 0,
    managerAccessId: null,
  };
  return next();
};

const PERMISSION_ALIASES = {
  view_assigned: ["view_assigned", "view_properties"],
  edit_property: ["edit_property", "edit_properties"],
  edit_properties: ["edit_property", "edit_properties"],
  publish_listing: ["publish_listing", "publish_listings"],
  publish_listings: ["publish_listing", "publish_listings"],
  review_applications: ["review_applications"],
  decide_applications: ["decide_applications"],
  handle_maintenance: ["handle_maintenance", "manage_repairs"],
  manage_repairs: ["handle_maintenance", "manage_repairs"],
  generate_invoices: ["generate_invoices", "manage_invoices", "create_invoices"],
  manage_invoices: ["generate_invoices", "manage_invoices", "create_invoices"],
  view_financials: ["view_financials", "view_finance"],
  create_leases: ["create_leases"],
  sign_leases: ["sign_leases", "sign_leases_as_landlord"],
  end_tenancy: ["end_tenancy", "manage_tenancies"],
  manage_tenancies: ["end_tenancy", "manage_tenancies"],
};

export const requirePermission = (permKey) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Authentication is required.", details: {} },
      code: "UNAUTHENTICATED",
      message: "Authentication is required.",
    });
  }
  if (req.user.role === "landlord" || req.user.role === "admin") return next();
  if (req.user.role === "manager") {
    const keysToCheck = PERMISSION_ALIASES[permKey] || [permKey];
    const hasPerm =
      req.scope?.permissions &&
      keysToCheck.some((k) => Boolean(req.scope.permissions[k]));
    if (!hasPerm) {
      return res.status(403).json({
        error: {
          code: "PERMISSION_REQUIRED",
          message: `Permission "${permKey}" is required for this action.`,
          details: { permKey },
        },
        code: "PERMISSION_REQUIRED",
        permKey,
        message: `Permission "${permKey}" is required for this action.`,
      });
    }
    return next();
  }
  return res.status(403).json({
    error: { code: "FORBIDDEN", message: "Forbidden", details: {} },
    code: "FORBIDDEN",
  });
};

export const requireAdminSenior = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Authentication is required.", details: {} },
        code: "UNAUTHENTICATED",
      });
    }
    if (req.user.role !== "admin") {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Senior administrator role required.", details: {} },
        code: "FORBIDDEN",
      });
    }
    const { rows } = await pool.query(
      `SELECT COALESCE(ap.admin_role, u.admin_role_level, 'senior') AS admin_role
       FROM users u
       LEFT JOIN admin_profiles ap ON ap.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );
    const adminRole = String(rows[0]?.admin_role || "support").toLowerCase();
    if (adminRole !== "senior") {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "Senior administrator privileges are required for this action.", details: {} },
        code: "FORBIDDEN",
      });
    }
    req.user.adminRole = adminRole;
    return next();
  } catch (err) {
    return next(err);
  }
};

export const requireAdmin2fa = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({
      error: { code: "FORBIDDEN", message: "Administrator access required.", details: {} },
      code: "FORBIDDEN",
    });
  }
  // If an admin has TOTP configured (two_factor_secret_enc set), require tfaVerified claim in token
  if (req.user.tfaRequired && !req.user.tfaVerified) {
    return res.status(401).json({
      error: { code: "TWO_FACTOR_REQUIRED", message: "Two-factor authentication verification is required.", details: {} },
      code: "TWO_FACTOR_REQUIRED",
    });
  }
  return next();
};

export const requireFeeAck = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const role = String(req.user.primary_role || req.user.role || "").toLowerCase();
    if (role !== "landlord") return next();

    const feeSettings = await getActiveFeeSettings(pool);
    const feeVersion = Number(feeSettings.version || 1);
    const sessionId = String(req.user.sid || "default");
    const { rows } = await pool.query(
      `SELECT 1 FROM landlord_fee_acknowledgements
       WHERE user_id = $1 AND session_id = $2 AND fee_version = $3
       LIMIT 1`,
      [req.user.id, sessionId, feeVersion]
    );
    if (rows.length === 0) {
      return res.status(403).json({
        error: "You must review and accept the Lodale platform fee disclosure before continuing.",
        code: "FEE_ACK_REQUIRED",
        feeVersion,
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

export const protect = requireAuth;
export default {
  requireAuth,
  optionalAuth,
  requireRole,
  requireVerified,
  requireFeeAck,
  resolveScope,
  requirePermission,
  protect,
  invalidateUserStatusCache,
};
