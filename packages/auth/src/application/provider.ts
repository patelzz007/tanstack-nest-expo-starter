import type { AuthProvider } from "@repo/contracts";

import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { stepAfterSignIn } from "./sign-in";

/** Signs in with Google, Apple and the rest. A real provider answers with a page to go to first. */
export async function signInWithProvider(
  gateway: Pick<SignInGateway, "signInWithProvider">,
  provider: AuthProvider,
): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const outcome = await gateway.signInWithProvider(provider);
    return outcome.kind === "redirect" ? { kind: "redirect", url: outcome.url } : stepAfterSignIn(outcome);
  });
}
