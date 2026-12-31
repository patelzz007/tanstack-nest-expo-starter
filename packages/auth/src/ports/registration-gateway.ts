import type { AcceptInviteInput, Email, RegisterInput } from "@repo/contracts";

import type { EmailSentOutcome, LinkSignInOutcome } from "../outcomes";

/** Commands that create an account or prove that its email address is real. */
export interface RegistrationGateway {
  /**
   * Answers `emailSent` for a new address and for one that already has an account alike, so that the form cannot be used
   * to find out who is registered. The owner of an existing account gets an email saying so instead.
   */
  register(input: RegisterInput): Promise<EmailSentOutcome>;
  /** Opens the link from the verification email. */
  verifyEmail(token: string): Promise<LinkSignInOutcome>;
  resendVerification(email: Email): Promise<EmailSentOutcome>;
  /** Creates an invited admin's account; the email address is the one the invitation was sent to. */
  acceptInvite(token: string, input: AcceptInviteInput): Promise<LinkSignInOutcome>;
}
