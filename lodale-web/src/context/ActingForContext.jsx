import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { listLinkedLandlordsForManager } from "../services/mock/managersMock";
import { IS_LIVE_MODE } from "../lib/mode";
import { apiClient } from "../lib/apiClient";
import { safeGetItem } from "../utils/safeStorage";

const ACTING_FOR_KEY = "lodale_acting_for_landlord_id";

const ActingForContext = createContext({
  landlords: [],
  selectedLandlordId: "",
  selectedLandlord: null,
  setSelectedLandlordId: () => { },
  refreshLandlords: () => { },
});

export function ActingForProvider({ children }) {
  const [landlords, setLandlords] = useState(() => (IS_LIVE_MODE ? [] : listLinkedLandlordsForManager()));
  const [selectedLandlordId, setSelectedIdState] = useState(() => {
    try {
      return sessionStorage.getItem(ACTING_FOR_KEY) || "";
    } catch {
      return "";
    }
  });

  const setSelectedLandlordId = useCallback((id) => {
    setSelectedIdState(id);
    try {
      if (id) sessionStorage.setItem(ACTING_FOR_KEY, id);
      else sessionStorage.removeItem(ACTING_FOR_KEY);
    } catch {
      // ignore
    }
  }, []);

  const refreshLandlords = useCallback(async () => {
    if (!IS_LIVE_MODE) {
      const mockList = listLinkedLandlordsForManager();
      setLandlords(mockList);
      return;
    }
    const role = safeGetItem("session", "userRole");
    const token = safeGetItem("session", "lodale_token");
    if (role !== "manager" || !token) {
      setLandlords([]);
      return;
    }
    try {
      const rows = await apiClient("/manager/landlords");
      const mapped = (Array.isArray(rows) ? rows : []).map((r) => ({
        id: r.id,
        landlordId: r.landlord_id,
        landlordName: r.landlord_name || "Landlord",
        propertyIds: r.property_ids || [],
        permissions: r.permissions || {},
        costLimitKobo: Number(r.cost_limit_kobo || 5000000),
        exclusive: Boolean(r.exclusive),
      }));
      setLandlords(mapped);
      if (mapped.length === 1) {
        setSelectedLandlordId(String(mapped[0].landlordId));
      } else if (mapped.length > 1) {
        const cur = safeGetItem("session", ACTING_FOR_KEY);
        if (cur && !mapped.some((m) => String(m.landlordId) === String(cur))) {
          setSelectedLandlordId("");
        }
      }
    } catch {
      setLandlords([]);
    }
  }, [setSelectedLandlordId]);

  useEffect(() => {
    refreshLandlords();
  }, [refreshLandlords]);

  const selectedLandlord = useMemo(
    () => landlords.find((l) => String(l.landlordId) === String(selectedLandlordId)) || null,
    [landlords, selectedLandlordId]
  );

  const value = useMemo(
    () => ({
      landlords,
      selectedLandlordId,
      selectedLandlord,
      setSelectedLandlordId,
      refreshLandlords,
    }),
    [landlords, selectedLandlordId, selectedLandlord, setSelectedLandlordId, refreshLandlords]
  );

  return <ActingForContext.Provider value={value}>{children}</ActingForContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useActingFor() {
  return useContext(ActingForContext);
}
