// The router's side of the auth feature's navigator port (application/auth-steps.ts).
import { useHydrated, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";

import type { AuthNavigator } from "./application/auth-steps";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** A message for the page to show on arrival, such as "Your password is changed". Kept out of the address. */
    readonly authNotice?: string;
  }
}

/**
 * Opens pages with the router, replacing the page that led there, and leaves for other sites with a full page load.
 * Every navigation runs the root route's `beforeLoad` again, so the next page sees the session a command just wrote.
 */
export function useAuthNavigator(): AuthNavigator {
  const navigate = useNavigate();

  return useMemo(
    (): AuthNavigator => ({
      open: (href: string, notice?: string): void => {
        void navigate({ href, replace: true, state: notice === undefined ? {} : { authNotice: notice } });
      },
      leave: (url: string): void => {
        window.location.assign(url);
      },
    }),
    [navigate],
  );
}

/**
 * The message the step that led here left for this page, if any. A reload keeps it in the history, but the server never
 * sees it, so it shows once the page is hydrated: shown at once, the browser's first render would differ from the server's.
 */
export function useAuthNotice(): string | undefined {
  const isHydrated = useHydrated();
  const notice = useRouterState({ select: (state): string | undefined => state.location.state.authNotice });

  return isHydrated ? notice : undefined;
}
