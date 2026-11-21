import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { safeRemoveItem } from "../utils/safeStorage";

const AUTH_KEYS = [
  "lodale_token",
  "lodale_user",
  "isAuthenticated",
  "adminAuthenticated",
  "userRole",
  "primary_role",
  "db_user_id",
  "username",
  "sessionExpiresAt",
  "currentUserProfile",
  "lodale_fee_ack_required",
  "lodale_fee_ack_version",
];

export function useSignOut() {
  const navigate = useNavigate();

  return useCallback(() => {
    AUTH_KEYS.forEach((key) => {
      safeRemoveItem("session", key);
      safeRemoveItem("local", key);
    });
    navigate("/login", { replace: true });
  }, [navigate]);
}

