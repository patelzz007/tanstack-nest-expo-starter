import type { AuthProvider, BackupCodeInput, MagicLinkInput, SignInInput, TwoFactorCodeInput } from "@repo/contracts";

import type {
  EmailSentOutcome,
  LinkSignInOutcome,
  PasskeySignInOutcome,
  ProviderSignInOutcome,
  SignInOutcome,
  TwoFactorOutcome,
} from "../outcomes";

/** Commands that sign a person in, in each of the ways the sign-in screen offers. */
export interface SignInGateway {
  signIn(input: SignInInput): Promise<SignInOutcome>;
  /** Finishes a sign-in that needs a second factor. `challenge` comes from `twoFactorRequired`. */
  verifyTwoFactor(challenge: string, input: TwoFactorCodeInput): Promise<TwoFactorOutcome>;
  /** The same with a backup code, each of which works once. */
  redeemBackupCode(challenge: string, input: BackupCodeInput): Promise<TwoFactorOutcome>;
  /** Emails a link that signs in. Answers `emailSent` whether or not the account exists. */
  requestMagicLink(input: MagicLinkInput): Promise<EmailSentOutcome>;
  /** Opens a magic link. */
  signInWithMagicLink(token: string): Promise<LinkSignInOutcome>;
  signInWithPasskey(): Promise<PasskeySignInOutcome>;
  signInWithProvider(provider: AuthProvider): Promise<ProviderSignInOutcome>;
}
