// What the phone's auth screens run on, as the composition root hands it over. This layer names only these ports;
// features/auth/infrastructure builds them, from the mock gateway today and from the API client in #41.
import type { AuthGateway, SessionState } from "@repo/auth";
import type { Email } from "@repo/contracts";

import type { AppPresence, BiometricAuthenticator, UnlockState } from "./biometric-unlock";

/** The emailed links the demo note can open in place of an inbox. */
export type DemoLinkPurpose = "verifyEmail" | "resetPassword" | "magicLink";

/** One line of the demo note: what to type, and what happens. */
export interface DemoScenarioLine {
  readonly email: Email;
  readonly result: string;
}

/**
 * What the demo note under each form shows while the mock stands in for the API: the accounts to try, and the token an
 * emailed link would hold, because no email is sent.
 */
export interface AuthDemo {
  /** The one password of every demo account. */
  readonly password: string;
  /** The code the demo authenticator app shows. */
  readonly twoFactorCode: string;
  /** A backup code every demo account accepts. */
  readonly backupCode: string;
  readonly scenarios: readonly DemoScenarioLine[];
  /** The token of the link that would be emailed to `email` for `purpose`; `name` is the one given when registering. */
  linkToken(purpose: DemoLinkPurpose, email: Email, name?: string): string;
}

/** Everything the feature's application layer is given. Built once per launch of the app. */
export interface AuthRuntime {
  readonly gateway: AuthGateway;
  /** The session, which the commands refresh after each change. */
  readonly session: SessionState;
  /** What the demo note shows, or `null` when a real API answers. */
  readonly demo: AuthDemo | null;
  /** The phone's fingerprint or face sensor. */
  readonly biometrics: BiometricAuthenticator;
  /** Whether biometric unlock is on, and whether the account is unlocked now. */
  readonly unlock: UnlockState;
  /** Whether the app is in the foreground. Going to the background locks the account again. */
  readonly presence: AppPresence;
}
