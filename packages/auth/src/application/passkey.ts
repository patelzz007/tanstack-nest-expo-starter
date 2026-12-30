import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";

/** Signs in with a passkey. Closing the prompt is not a failure, but the form says why nothing happened. */
export async function signInWithPasskey(gateway: Pick<SignInGateway, "signInWithPasskey">): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const outcome = await gateway.signInWithPasskey();
    return outcome.kind === "signedIn"
      ? { kind: "go", session: outcome.session }
      : { kind: "error", message: AUTH_MESSAGES.passkeyCancelled };
  });
}
