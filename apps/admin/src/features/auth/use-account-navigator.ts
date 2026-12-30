// The router's side of the account pages' navigator port: reading the session again, and opening sign-in.
import { useRouter } from "@tanstack/react-router";
import { useMemo } from "react";

import type { AccountNavigator } from "./application/account-commands";
import { useAuthNavigator } from "./use-auth-navigator";

/** The account navigator of the router this renders in. */
export function useAccountNavigator(): AccountNavigator {
  const router = useRouter();
  const { open } = useAuthNavigator();

  return useMemo(
    (): AccountNavigator => ({
      // Runs every `beforeLoad` and loader again, the root's reading of the session among them.
      refresh: (): void => {
        void router.invalidate();
      },
      open,
    }),
    [router, open],
  );
}
