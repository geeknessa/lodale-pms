import { useCallback, useEffect, useState } from "react";
import { useActingFor } from "../context/ActingForContext";
import { buildDefaultPermissionMap } from "../lib/permissions";
import { apiClient } from "../lib/apiClient";
import { safeGetItem } from "../utils/safeStorage";

export function usePermissions() {
  const { selectedLandlord, refreshLandlords } = useActingFor();
  const [requests, setRequests] = useState([]);

  const permissions = selectedLandlord?.permissions || buildDefaultPermissionMap();
  const costLimitNgn = Number(selectedLandlord?.costLimitNgn ?? Math.round(Number(selectedLandlord?.costLimitKobo || 5000000) / 100));

  const reloadRequests = useCallback(async () => {
    const role = safeGetItem("session", "userRole");
    const token = safeGetItem("session", "lodale_token");
    if (!token || (role !== "manager" && role !== "landlord")) {
      setRequests([]);
      return;
    }
    try {
      const rows = await apiClient("/managers/approvals");
      setRequests(Array.isArray(rows) ? rows : []);
    } catch {
      setRequests([]);
    }
    refreshLandlords();
  }, [refreshLandlords]);

  useEffect(() => {
    reloadRequests();
  }, [reloadRequests]);

  const hasPerm = useCallback(
    (permKey) => {
      if (!permKey) return true;
      if (permissions[permKey]) return true;
      return requests.some(
        (r) =>
          (r.perm_key === permKey || r.request_type === permKey) &&
          (r.status === "approved_once" || r.status === "approved" || r.status === "granted")
      );
    },
    [permissions, requests]
  );

  const getApprovalStatus = useCallback(
    (permKey) => {
      const match = requests.find((r) => r.perm_key === permKey || r.request_type === permKey);
      return match?.status || null;
    },
    [requests]
  );

  const requestApproval = useCallback(
    async ({ permKey, target, note, amountKobo }) => {
      const created = await apiClient("/manager/approvals", {
        method: "POST",
        body: {
          requestType: permKey || "permission",
          targetId: target || null,
          note: note || `Approval requested for ${permKey || "action"}`,
          ...(amountKobo ? { amountKobo } : {}),
        },
      });
      await reloadRequests();
      return created;
    },
    [reloadRequests]
  );

  return {
    permissions,
    costLimitNgn,
    hasPerm,
    getApprovalStatus,
    requestApproval,
    approvalRequests: requests,
    reloadRequests,
  };
}
