import type { ForgotPasswordInput, ResetPasswordInput } from "@repo/contracts";

import type { EmailSentOutcome, ResetPasswordOutcome } from "../outcomes";

/** Commands for someone who has forgotten their password. */
export interface RecoveryGateway {
  /** Answers `emailSent` whether or not the account exists. */
  requestPasswordReset(input: ForgotPasswordInput): Promise<EmailSentOutcome>;
  /** Sets a new password from the emailed link, and signs out every other device. */
  resetPassword(token: string, input: ResetPasswordInput): Promise<ResetPasswordOutcome>;
}
