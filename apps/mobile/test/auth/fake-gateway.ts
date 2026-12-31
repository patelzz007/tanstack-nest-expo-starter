// The tests' composition root for auth. The app wires the local gateway, which signs in whatever is typed; the tests pass
// `createAuthRuntime` the fake of @repo/auth's tests instead, over the phone's secure session store (the fake keychain),
// so that every screen and step can be reached and a session outlives a launch, as it will with the API.
import type { AuthGateway } from "@repo/auth";
import { createFakeAuthGateway } from "@repo/auth/testing";

import { createSecureSessionStore } from "../../src/features/auth/infrastructure/secure-session-store";

/**
 * How long each command of the app's fake takes when a test opens the app's routes, as a request would, so that the
 * screens' pending states can be seen.
 */
export const SCREEN_LATENCY_MS = 100;

/** The fake gateway over the phone's secure session store. It answers after `latencyMs`, at once by default. */
export function fakeAuthGateway(latencyMs = 0): AuthGateway {
  return createFakeAuthGateway({ sessionStore: createSecureSessionStore(), latencyMs });
}
