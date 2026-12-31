// What the phone's auth screens run on, as the composition root hands it over. This layer names only these ports;
// features/auth/infrastructure builds them, from the unconnected gateway today and from the API client in #41.
import type { AuthGateway, SessionState } from "@repo/auth";

import type { AppPresence, BiometricAuthenticator, UnlockState } from "./biometric-unlock";

/** Everything the feature's application layer is given. Built once per launch of the app. */
export interface AuthRuntime {
  readonly gateway: AuthGateway;
  /** The session, which the commands refresh after each change. */
  readonly session: SessionState;
  /** The phone's fingerprint or face sensor. */
  readonly biometrics: BiometricAuthenticator;
  /** Whether biometric unlock is on, and whether the account is unlocked now. */
  readonly unlock: UnlockState;
  /** Whether the app is in the foreground. Going to the background locks the account again. */
  readonly presence: AppPresence;
}
