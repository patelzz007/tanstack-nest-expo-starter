import type { BackupCodeInput, TwoFactorCodeInput } from "@repo/contracts";

import type { TwoFactorOutcome } from "../outcomes";
import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";

/** The step after a code; `invalidMessage` differs for an app code and a backup code. */
function stepAfterCode(outcome: TwoFactorOutcome, invalidMessage: string): AuthStep {
  switch (outcome.kind) {
    case "signedIn":
      return { kind: "go", session: outcome.session };
    case "invalidCode":
      return { kind: "error", message: invalidMessage, field: "code" };
    case "expired":
      return { kind: "signIn", message: AUTH_MESSAGES.challengeExpired };
    case "tooManyAttempts":
      return { kind: "error", message: AUTH_MESSAGES.tooManyAttempts(outcome.retryAfterMs) };
  }
}

/** Finishes a sign-in with the code from the authenticator app. An expired challenge goes back to sign in. */
export async function verifyTwoFactor(
  gateway: Pick<SignInGateway, "verifyTwoFactor">,
  challenge: string,
  input: TwoFactorCodeInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterCode(await gateway.verifyTwoFactor(challenge, input), AUTH_MESSAGES.invalidCode));
}

/** The same with a backup code. */
export async function redeemBackupCode(
  gateway: Pick<SignInGateway, "redeemBackupCode">,
  challenge: string,
  input: BackupCodeInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async () =>
    stepAfterCode(await gateway.redeemBackupCode(challenge, input), AUTH_MESSAGES.invalidBackupCode),
  );
}
