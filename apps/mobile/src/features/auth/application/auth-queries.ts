// The queries of the auth feature: what its screens read. They change nothing; the commands are in auth-commands.ts.
import type { AuthMode, SessionSnapshot } from "@repo/auth";
import { useSyncExternalStore } from "react";

import type { AuthDemo } from "./auth-runtime";
import { useAuthRuntime } from "./auth-runtime-provider";

export type { SessionSnapshot } from "@repo/auth";

/**
 * The session as the app knows it: `loading` until the stored one has been read at launch, then `signedOut` or
 * `signedIn`. Every screen that uses it renders again when a command changes it.
 */
export function useSession(): SessionSnapshot {
  const { session } = useAuthRuntime();
  return useSyncExternalStore(session.subscribe, session.getSnapshot);
}

/** `mock` while the demo gateway stands in for the API, so that screens can say so. */
export function useAuthMode(): AuthMode {
  return useAuthRuntime().gateway.mode;
}

/** What the demo note shows, or `null` when a real API answers and there is nothing to show. */
export function useAuthDemo(): AuthDemo | null {
  return useAuthRuntime().demo;
}
