// The app's own auth runtime, for tests that render the real routes: each launch's runtime answers at once and is kept,
// so that a test can reach its gateway (to sign in first, or to make one call fail). A test file puts it in place with
//
//   jest.mock("../../src/features/auth/infrastructure/auth-runtime", () =>
//     jest.requireActual<typeof RuntimeCapture>("./runtime-capture").capturingRuntimeModule(),
//   );

import { DEMO_PASSWORD } from "@repo/auth/mock";

import type { AuthRuntime } from "../../src/features/auth/application/auth-runtime";
import type * as AuthRuntimeModule from "../../src/features/auth/infrastructure/auth-runtime";

const launches: AuthRuntime[] = [];

/** The runtime module, with `createAuthRuntime` answering at once and remembering what it made. */
export function capturingRuntimeModule(): typeof AuthRuntimeModule {
  const actual = jest.requireActual<typeof AuthRuntimeModule>("../../src/features/auth/infrastructure/auth-runtime");
  return {
    ...actual,
    createAuthRuntime: (): AuthRuntime => {
      const runtime = actual.createAuthRuntime({ latencyMs: 0 });
      launches.push(runtime);
      return runtime;
    },
  };
}

/** The runtime of the app's latest launch. Throws when the app was not rendered. */
export function currentRuntime(): AuthRuntime {
  const runtime = launches.at(-1);
  if (runtime === undefined) throw new Error("Render the app first");
  return runtime;
}

/** Forgets the launches of the last test. */
export function resetLaunches(): void {
  launches.length = 0;
}

/** Signs in on the phone before the app opens, as an earlier launch would have, as `email`. */
export async function signInBeforeLaunch(email = "alex@example.com"): Promise<void> {
  const { createAuthRuntime } = jest.requireActual<typeof AuthRuntimeModule>(
    "../../src/features/auth/infrastructure/auth-runtime",
  );
  const outcome = await createAuthRuntime({ latencyMs: 0 }).gateway.signIn({ email, password: DEMO_PASSWORD });
  if (outcome.kind !== "signedIn") throw new Error(`${email} does not sign in at once`);
}
