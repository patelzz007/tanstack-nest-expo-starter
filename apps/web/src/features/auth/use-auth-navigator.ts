// The router side of the auth feature's navigator port (application/auth-steps.ts).
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";

import type { AuthNavigator, PageNote } from "./application/auth-steps";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** A message for the page to show on arrival, such as "Your password is changed". Kept out of the address. */
    readonly authNotice?: string;
    /** The name typed in when registering, for the demo's verification link. Kept out of the address. */
    readonly authName?: string;
  }
}

/**
 * Opens pages with the router, replacing the form that led there, and leaves for other sites with a full page load.
 * Every navigation runs the root route's `beforeLoad` again, so the next page sees the session a command just wrote.
 */
export function useAuthNavigator(): AuthNavigator {
  const navigate = useNavigate();

  return useMemo(
    (): AuthNavigator => ({
      open: (href: string, { notice, name }: PageNote = {}): void => {
        void navigate({
          href,
          replace: true,
          state: { ...(notice === undefined ? {} : { authNotice: notice }), ...(name === undefined ? {} : { authName: name }) },
        });
      },
      leave: (url: string): void => {
        window.location.assign(url);
      },
    }),
    [navigate],
  );
}

/**
 * The message the step that led here left for this page, if any. History state never reaches the server, so it is read
 * only once the page runs in the browser: the server's HTML and the first render in the browser then agree.
 */
export function useAuthNotice(): string | undefined {
  const isClient = useIsClient();
  const notice = useRouterState({ select: (state): string | undefined => state.location.state.authNotice });

  return isClient ? notice : undefined;
}

/** The name typed in when registering, if the step that led here left it; read in the browser only, as the notice is. */
export function useRegisteredName(): string | undefined {
  const isClient = useIsClient();
  const name = useRouterState({ select: (state): string | undefined => state.location.state.authName });

  return isClient ? name : undefined;
}
