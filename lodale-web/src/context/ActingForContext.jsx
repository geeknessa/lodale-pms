import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { listLinkedLandlordsForManager } from "../services/mock/managersMock";

const ACTING_FOR_KEY = "lodale_acting_for_landlord_id";

const ActingForContext = createContext({
  landlords: [],
  selectedLandlordId: "",
  selectedLandlord: null,
  setSelectedLandlordId: () => {},
  refreshLandlords: () => {},
});

export function ActingForProvider({ children }) {
  const [landlords, setLandlords] = useState(() => listLinkedLandlordsForManager());
  const [selectedLandlordId, setSelectedIdState] = useState(() => {
    try {
      return sessionStorage.getItem(ACTING_FOR_KEY) || "";
    } catch {
      return "";
    }
  });

  const refreshLandlords = useCallback(() => {
    setLandlords(listLinkedLandlordsForManager());
  }, []);

  useEffect(() => {
    refreshLandlords();
  }, [refreshLandlords]);

  const setSelectedLandlordId = useCallback((id) => {
    setSelectedIdState(id);
    try {
      if (id) sessionStorage.setItem(ACTING_FOR_KEY, id);
      else sessionStorage.removeItem(ACTING_FOR_KEY);
    } catch {
      // ignore
    }
  }, []);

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

