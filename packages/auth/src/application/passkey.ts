import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";

/**
 * Signs in with a passkey. Closing the prompt is not a failure, but the form says why nothing happened, as it does for a
 * passkey that belongs to no account here.
 */
export async function signInWithPasskey(gateway: Pick<SignInGateway, "signInWithPasskey">): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const outcome = await gateway.signInWithPasskey();
    switch (outcome.kind) {
      case "signedIn":
        return { kind: "go", session: outcome.session };
      case "cancelled":
        return { kind: "error", message: AUTH_MESSAGES.passkeyCancelled };
      case "notLinked":
        return { kind: "error", message: AUTH_MESSAGES.passkeyNotLinked };
    }
  });
}
