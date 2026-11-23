import { useMemo, useState } from "react";
import { PageActionsContext } from "../hooks/usePageActions";

export function PageActionsProvider({ children }) {
  const [primaryAction, setPrimaryAction] = useState(null);
  const value = useMemo(() => ({ primaryAction, setPrimaryAction }), [primaryAction]);
  return <PageActionsContext.Provider value={value}>{children}</PageActionsContext.Provider>;
}
