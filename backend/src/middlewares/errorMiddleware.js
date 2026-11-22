import { logError } from "../utils/logger.js";

const DEFAULT_CODE_BY_STATUS = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  410: "OFFLINE_PAYMENTS_DISABLED",
  413: "FILE_TOO_LARGE",
  415: "FILE_TYPE_NOT_ALLOWED",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
};

export function createApiError(statusCode, code, message, details = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.details = details;
  return err;
}

export const errorHandler = (err, req, res, _next) => {
  const statusCode = err.status || err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  const isPayloadTooLarge = err.type === "entity.too.large" || statusCode === 413;
  const code = isPayloadTooLarge
    ? "FILE_TOO_LARGE"
    : err.code || DEFAULT_CODE_BY_STATUS[statusCode] || "INTERNAL_ERROR";

  const message = isPayloadTooLarge
    ? "Request payload exceeds the maximum allowed size."
    : err.message || "An unexpected server error occurred";

  const details = err.details && typeof err.details === "object" ? err.details : {};

  logError("http.error", {
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    code,
    message,
  });

  res.status(statusCode).json({
    error: {
      code,
      message,
      details,
    },
    // Top-level compatibility fields for legacy callers
    code,
    message,
    ...(process.env.NODE_ENV === "development" && err.stack ? { stack: err.stack } : {}),
  });
};
