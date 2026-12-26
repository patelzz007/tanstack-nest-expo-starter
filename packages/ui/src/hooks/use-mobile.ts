import * as React from "react";

const MOBILE_BREAKPOINT = 768;

const subscribe = (onChange: () => void): (() => void) => {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};

const isNarrow = (): boolean => window.innerWidth < MOBILE_BREAKPOINT;

/** A server has no viewport, so it renders the wide layout. */
const onServer = (): boolean => false;

/** Whether the viewport is narrower than the mobile breakpoint; false during server rendering. */
export function useIsMobile(): boolean {
  return React.useSyncExternalStore(subscribe, isNarrow, onServer);
}
