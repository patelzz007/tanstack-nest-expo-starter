import type { Email, RegisterInput } from "@repo/contracts";

import type { RegistrationGateway } from "../ports/registration-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { stepAfterEmail } from "./magic-link";
import { AUTH_MESSAGES } from "./messages";
import { stepAfterLink } from "./sign-in";

/**
 * Registers, and leads to the verify-email page. The answer is the same for an address that already has an account,
 * whose owner is told by email instead.
 */
export async function register(gateway: Pick<RegistrationGateway, "register">, input: RegisterInput): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const step = stepAfterEmail(await gateway.register(input), AUTH_MESSAGES.registered);
    return step.kind === "checkEmail" ? { kind: "verifyEmail", email: step.email, message: step.message } : step;
  });
}

/** Opens the link from the verification email, which signs in. */
export async function verifyEmail(gateway: Pick<RegistrationGateway, "verifyEmail">, token: string): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterLink(await gateway.verifyEmail(token), AUTH_MESSAGES.linkExpired));
}

/** Sends the verification email again. */
export async function resendVerification(
  gateway: Pick<RegistrationGateway, "resendVerification">,
  email: Email,
): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterEmail(await gateway.resendVerification(email), AUTH_MESSAGES.verificationResent));
}
