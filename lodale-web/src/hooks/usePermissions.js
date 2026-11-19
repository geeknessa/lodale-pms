import { useCallback, useState } from "react";
import { useActingFor } from "../context/ActingForContext";
import {
  buildDefaultPermissionMap,
  createApprovalRequest,
  listApprovalRequests,
} from "../services/mock/managersMock";

export function usePermissions() {
  const { selectedLandlord, refreshLandlords } = useActingFor();
  const [requests, setRequests] = useState(() => listApprovalRequests());

  const permissions = selectedLandlord?.permissions || buildDefaultPermissionMap();
  const costLimitNgn = Number(selectedLandlord?.costLimitNgn ?? 100000);

  const reloadRequests = useCallback(() => {
    setRequests(listApprovalRequests());
    refreshLandlords();
  }, [refreshLandlords]);

  const hasPerm = useCallback(
    (permKey) => {
      if (!permKey) return true;
      if (permissions[permKey]) return true;
      return requests.some(
        (r) =>
          String(r.managerId) === String(selectedLandlord?.id || "mgr-default") &&
          r.permKey === permKey &&
          (r.status === "approved_once" || r.status === "granted")
      );
    },
    [permissions, requests, selectedLandlord]
  );

  const getApprovalStatus = useCallback(
    (permKey) => {
      const match = requests.find(
        (r) =>
          String(r.managerId) === String(selectedLandlord?.id || "mgr-default") &&
          r.permKey === permKey
      );
      return match?.status || null;
    },
    [requests, selectedLandlord]
  );

  const requestApproval = useCallback(
    ({ permKey, target, note }) => {
      const created = createApprovalRequest({
        managerId: selectedLandlord?.id || "mgr-default",
        permKey,
        target,
        note,
      });
      reloadRequests();
      return created;
    },
    [selectedLandlord, reloadRequests]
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

