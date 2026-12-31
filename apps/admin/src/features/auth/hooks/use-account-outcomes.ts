// What the account pages do once a command changed the session, with TanStack Router itself: read it again, or leave
// for signing in.
import { useLocation, useRouter } from "@tanstack/react-router";
import { useMemo } from "react";

import { signInAgain } from "../application/auth-steps";
import { useGoTo } from "./use-follow-step";

/** The handlers the account forms take. */
export interface AccountOutcomes {
  /** For a change the page shows, such as a new name: runs every `beforeLoad` and loader again, the session's among them. */
  readonly onSessionChange: () => void;
  /** For a command that ended the session on purpose, such as signing out everywhere: sign in again from scratch. */
  readonly onEnded: (message: string) => void;
  /** For a session that ended under the page: sign in again, and come back here. */
  readonly onSignedOut: (message: string) => void;
}

/** The account forms' handlers for the page this renders in. The object stays the same while the address does. */
export function useAccountOutcomes(): AccountOutcomes {
  const router = useRouter();
  const goTo = useGoTo();
  const here = useLocation({ select: (location): string => location.href });

  return useMemo(
    (): AccountOutcomes => ({
      onSessionChange: (): void => {
        void router.invalidate();
      },
      onEnded: (message: string): void => goTo(signInAgain(message)),
      onSignedOut: (message: string): void => goTo(signInAgain(message, here)),
    }),
    [router, goTo, here],
  );
}
