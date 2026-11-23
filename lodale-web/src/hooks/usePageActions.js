import { createContext, useCallback, useContext, useEffect, useRef } from "react";

export const PageActionsContext = createContext({
  primaryAction: null,
  setPrimaryAction: () => {},
});

export function usePageActions() {
  return useContext(PageActionsContext);
}

/**
 * Registers a contextual primary top-bar action for the currently mounted page.
 */
export function usePagePrimaryAction(action) {
  const { setPrimaryAction } = usePageActions();
  const onClickRef = useRef(action?.onClick);
  onClickRef.current = action?.onClick;

  const label = action?.label || "";
  const to = action?.to || "";
  const disabled = Boolean(action?.disabled);
  const hasOnClick = typeof action?.onClick === "function";
  const enabled = Boolean(action && label);

  const stableClick = useCallback(() => {
    onClickRef.current?.();
  }, []);

  useEffect(() => {
    if (!enabled) {
      setPrimaryAction(null);
      return;
    }
    setPrimaryAction({
      label,
      to: to || undefined,
      disabled,
      onClick: hasOnClick ? stableClick : undefined,
    });
    return () => setPrimaryAction(null);
  }, [enabled, label, to, disabled, hasOnClick, stableClick, setPrimaryAction]);
}

