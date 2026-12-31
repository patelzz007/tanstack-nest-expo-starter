import type { AccountGateway } from "./account-gateway";
import type { RecoveryGateway } from "./recovery-gateway";
import type { RegistrationGateway } from "./registration-gateway";
import type { SessionReader } from "./session-reader";
import type { SignInGateway } from "./sign-in-gateway";

/**
 * Everything an app's auth screens need, as one object to build once and inject. Its parts stay separate ports, so a
 * use case asks for the narrow one it needs. The unconnected gateway implements it until #41 and the API client from
 * then on, without a screen changing; the fake in `@repo/auth/testing` implements it for tests.
 */
export interface AuthGateway extends SessionReader, SignInGateway, RegistrationGateway, RecoveryGateway, AccountGateway {}
