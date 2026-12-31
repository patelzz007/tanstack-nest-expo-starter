// Hands the runtime the composition root built to the feature's queries and commands. Screens never read it directly.
import { createContext, type ReactElement, type ReactNode, useContext, useEffect } from "react";

import type { AuthRuntime } from "./auth-runtime";

/** Thrown by a query or command of the feature outside an `AuthRuntimeProvider`: the app's root forgot it. */
export class MissingAuthRuntimeError extends Error {
  public override readonly name = "MissingAuthRuntimeError";

  /** Names the fix, since this is always a wiring mistake. */
  public constructor() {
    super("The auth feature needs an AuthRuntimeProvider above it");
  }
}

const AuthRuntimeContext = createContext<AuthRuntime | null>(null);

export interface AuthRuntimeProviderProps {
  readonly runtime: AuthRuntime;
  readonly children: ReactNode;
}

/**
 * Makes the runtime available below it, and reads the stored session and the unlock setting once it is mounted, which
 * is when the app has opened. While it is mounted, the unlock state follows the app to the background and back. One context carries the gateway, the session and the unlock state together, so
 * `@repo/auth/react`'s gateway provider is not needed on the phone.
 */
export function AuthRuntimeProvider({ runtime, children }: AuthRuntimeProviderProps): ReactElement {
  useEffect((): void => {
    // Both are read from this phone's storage, which answers even offline, so a failure is a bug left to surface.
    void runtime.session.refresh();
    void runtime.unlock.load();
  }, [runtime]);
  // From now on, the app going to the background locks the account again.
  useEffect((): (() => void) => runtime.unlock.follow(runtime.presence), [runtime]);

  return <AuthRuntimeContext value={runtime}>{children}</AuthRuntimeContext>;
}

/** The runtime of the nearest `AuthRuntimeProvider`. Throws `MissingAuthRuntimeError` without one. */
export function useAuthRuntime(): AuthRuntime {
  const runtime = useContext(AuthRuntimeContext);
  if (runtime === null) throw new MissingAuthRuntimeError();
  return runtime;
}
