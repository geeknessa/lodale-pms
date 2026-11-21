let devClockOverrideMs = null;

export function getNow() {
  if (process.env.NODE_ENV !== "production" && devClockOverrideMs !== null) {
    return new Date(devClockOverrideMs);
  }
  return new Date();
}

export function setDevClock(isoStringOrNull) {
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  if (!isoStringOrNull) {
    devClockOverrideMs = null;
    return null;
  }
  const parsed = new Date(isoStringOrNull);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error("Invalid clock timestamp.");
    err.statusCode = 400;
    throw err;
  }
  devClockOverrideMs = parsed.getTime();
  return new Date(devClockOverrideMs);
}

export function isDevClockOverridden() {
  return process.env.NODE_ENV !== "production" && devClockOverrideMs !== null;
}
