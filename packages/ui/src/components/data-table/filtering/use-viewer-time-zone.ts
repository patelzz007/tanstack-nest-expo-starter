"use client";

// The time zone a date filter reads days in (Phase 0 answer 2, ADR-0038): the zone the app passed, or else the
// viewer's own. A server render and the first client render use UTC, so the markup matches; the browser's zone is
// read after hydration.

import { UTC_TIME_ZONE } from "@repo/ui-kit-logic";
import * as React from "react";

/** The browser's zone never changes while a page is open, so nothing is subscribed. */
function subscribeToNothing(): () => void {
  return (): void => undefined;
}

/** The browser's own IANA zone. */
function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** UTC, on the server and while hydrating. */
function serverTimeZone(): string {
  return UTC_TIME_ZONE;
}

/** `timeZone` when the app gave one, or the viewer's zone once the page runs in the browser. */
export function useViewerTimeZone(timeZone: string | null): string {
  const viewer = React.useSyncExternalStore(subscribeToNothing, browserTimeZone, serverTimeZone);
  return timeZone ?? viewer;
}
