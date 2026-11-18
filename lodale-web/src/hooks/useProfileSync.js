import { useCallback, useEffect, useState } from "react";
import { userService } from "../services/userService";
import { profileService } from "../services/profileService";
import { safeGetItem, safeSetItem } from "../utils/safeStorage";

function readJson(area, key) {
  try {
    const raw = safeGetItem(area, key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function useProfileSync() {
  const [profile, setProfile] = useState(() => {
    const user = readJson("session", "lodale_user") || readJson("local", "lodale_user") || {};
    const cached = readJson("session", "currentUserProfile") || {};
    return { ...user, ...cached };
  });

  const syncProfile = useCallback(async () => {
    try {
      const [userRes, roleRes] = await Promise.all([
        userService.getProfile().catch(() => null),
        profileService.getMyProfile().catch(() => null),
      ]);
      const base = userRes?.user || userRes || {};
      const extra = roleRes?.profile || roleRes || {};
      const merged = { ...base, ...extra };
      if (merged.email || merged.id) {
        setProfile((prev) => {
          const next = { ...prev, ...merged };
          safeSetItem("session", "currentUserProfile", JSON.stringify(next));
          return next;
        });
      }
    } catch {
      // Keep cached profile on failure
    }
  }, []);

  useEffect(() => {
    syncProfile();
  }, [syncProfile]);

  return { profile, syncProfile };
}
