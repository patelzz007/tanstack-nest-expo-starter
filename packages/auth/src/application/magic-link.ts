import type { MagicLinkInput } from "@repo/contracts";

import type { EmailSentOutcome } from "../outcomes";
import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";
import { stepAfterLink } from "./sign-in";

/** The step after a request to email someone: `sentMessage` names the address, or too many tries. */
export function stepAfterEmail(outcome: EmailSentOutcome, sentMessage: (email: string) => string): AuthStep {
  switch (outcome.kind) {
    case "emailSent":
      return { kind: "checkEmail", email: outcome.email, message: sentMessage(outcome.email) };
    case "tooManyAttempts":
      return { kind: "error", message: AUTH_MESSAGES.tooManyAttempts(outcome.retryAfterMs) };
  }
}

/** Emails a sign-in link. The message is the same whether or not the address has an account. */
export async function requestMagicLink(
  gateway: Pick<SignInGateway, "requestMagicLink">,
  input: MagicLinkInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterEmail(await gateway.requestMagicLink(input), AUTH_MESSAGES.magicLinkSent));
}

/** Opens a sign-in link. */
export async function signInWithMagicLink(gateway: Pick<SignInGateway, "signInWithMagicLink">, token: string): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterLink(await gateway.signInWithMagicLink(token), AUTH_MESSAGES.linkExpired));
}
