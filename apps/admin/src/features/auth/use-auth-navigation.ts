import { useRouter } from "@tanstack/react-router";

import type { AuthNavigation } from "./application/auth-commands";

/**
 * The router's side of `AuthNavigation`. `invalidate` reads the session again in the root route and reruns every guard,
 * so the page after a command sees the new session; `goTo` replaces the page in the history, so Back does not return to
 * a form that no longer applies.
 */
export function useAuthNavigation(): AuthNavigation {
  const router = useRouter();

  return {
    refresh: (): Promise<void> => router.invalidate(),
    goTo: (href: string): Promise<void> => router.navigate({ href, replace: true }),
  };
}
