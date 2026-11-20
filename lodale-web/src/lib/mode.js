export const DATA_MODE = import.meta.env.VITE_DATA_MODE === "mock" ? "mock" : "live";
export const IS_MOCK_MODE = DATA_MODE === "mock";
export const IS_LIVE_MODE = !IS_MOCK_MODE;
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5050/api";
export const PAYMENTS_PROVIDER =
  import.meta.env.VITE_PAYMENTS_PROVIDER || (IS_MOCK_MODE ? "mock" : "paystack");
export const IDENTITY_PROVIDER =
  import.meta.env.VITE_IDENTITY_PROVIDER || (IS_MOCK_MODE ? "mock" : "live");
export const STORAGE_SCHEMA_VERSION = "2026-11-20-v2";
