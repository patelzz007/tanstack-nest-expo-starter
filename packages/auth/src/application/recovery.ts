import type { ForgotPasswordInput, ResetPasswordInput } from "@repo/contracts";

import type { RecoveryGateway } from "../ports/recovery-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { stepAfterEmail } from "./magic-link";
import { AUTH_MESSAGES } from "./messages";

/** Emails a reset link. The message is the same whether or not the address has an account. */
export async function requestPasswordReset(
  gateway: Pick<RecoveryGateway, "requestPasswordReset">,
  input: ForgotPasswordInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async () =>
    stepAfterEmail(await gateway.requestPasswordReset(input), AUTH_MESSAGES.passwordResetSent),
  );
}

/** Sets a new password from the reset link, then sends the person to sign in with it. */
export async function resetPassword(
  gateway: Pick<RecoveryGateway, "resetPassword">,
  token: string,
  input: ResetPasswordInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const outcome = await gateway.resetPassword(token, input);
    return outcome.kind === "passwordReset"
      ? { kind: "signIn", message: AUTH_MESSAGES.passwordReset }
      : { kind: "linkExpired", message: AUTH_MESSAGES.linkExpired };
  });
}
