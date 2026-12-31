import type { AccountGateway } from "./account-gateway";
import type { RecoveryGateway } from "./recovery-gateway";
import type { RegistrationGateway } from "./registration-gateway";
import type { SessionReader } from "./session-reader";
import type { SignInGateway } from "./sign-in-gateway";

/** `mock` while the screens show which demo accounts to try; `unconnected` while no server is wired in (#41). */
export type AuthMode = "mock" | "unconnected" | "live";

/**
 * Everything an app's auth screens need, as one object to build once and inject. Its parts stay separate ports, so a
 * use case asks for the narrow one it needs. The mock in `@repo/auth/mock` implements it today; the API client will in
 * #41, without a screen changing.
 */
export interface AuthGateway extends SessionReader, SignInGateway, RegistrationGateway, RecoveryGateway, AccountGateway {
  readonly mode: AuthMode;
}
