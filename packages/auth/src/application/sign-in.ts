import type { SignInInput } from "@repo/contracts";

import type { LinkSignInOutcome, SignInOutcome } from "../outcomes";
import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";

/** The step after a password sign-in, or any sign-in that answers in the same terms. */
export function stepAfterSignIn(outcome: SignInOutcome): AuthStep {
  switch (outcome.kind) {
    case "signedIn":
      return { kind: "go", session: outcome.session };
    case "twoFactorRequired":
      return { kind: "twoFactor", challenge: outcome.challenge };
    case "emailNotVerified":
      return { kind: "verifyEmail", email: outcome.email, message: AUTH_MESSAGES.emailNotVerified(outcome.email) };
    case "invalidCredentials":
      return { kind: "error", message: AUTH_MESSAGES.invalidCredentials };
    case "tooManyAttempts":
      return { kind: "error", message: AUTH_MESSAGES.tooManyAttempts(outcome.retryAfterMs) };
  }
}

/** The step after opening a link that signs in. `expiredMessage` says which kind of link it was. */
export function stepAfterLink(outcome: LinkSignInOutcome, expiredMessage: string): AuthStep {
  switch (outcome.kind) {
    case "signedIn":
      return { kind: "go", session: outcome.session };
    case "twoFactorRequired":
      return { kind: "twoFactor", challenge: outcome.challenge };
    case "expired":
      return { kind: "linkExpired", message: expiredMessage };
  }
}

/** Signs in with an email and a password. A wrong email and a wrong password give the same message. */
export async function signIn(gateway: Pick<SignInGateway, "signIn">, input: SignInInput): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterSignIn(await gateway.signIn(input)));
}
