// The commands of the auth feature, ready for a button. Where to go afterwards comes in through `AuthNavigation`, which
// a route fills with its router, so this layer knows no router.
import { signOut } from "@repo/auth";
import { useAuthGateway } from "@repo/auth/react";
import { useState } from "react";

import { SIGN_IN_PATH, withReturnTo } from "./access";

/** What a screen does once the session has changed. A route supplies it. */
export interface AuthNavigation {
  /** Reads the session again and reruns the guards and loaders of the page. */
  readonly refresh: () => Promise<void>;
  /** Goes to `href`, in place of the current page in the history. */
  readonly goTo: (href: string) => Promise<void>;
}

/** Signing out, ready for a button. */
export interface SignOutHandle {
  /** Signs out, then goes to the sign-in page. A failure stays on the page, as `error`. */
  readonly signOut: () => Promise<void>;
  readonly isPending: boolean;
  /** Why the last attempt failed, for the screen to show; `undefined` before one fails. */
  readonly error: string | undefined;
}

/**
 * Signs out of this browser and goes to sign in, with `returnTo` kept so that another account can pick up where this one
 * was refused. A session that had already ended counts as signed out.
 */
export function useSignOut(returnTo: string | undefined, navigation: AuthNavigation): SignOutHandle {
  const gateway = useAuthGateway();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  /** Runs the command once; a second press while it runs does nothing. */
  const run = async (): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setError(undefined);
    const result = await signOut(gateway);
    if (result.kind === "error") {
      setError(result.message);
      setIsPending(false);
      return;
    }
    await navigation.refresh();
    await navigation.goTo(withReturnTo(SIGN_IN_PATH, returnTo));
  };

  return { signOut: run, isPending, error };
}
