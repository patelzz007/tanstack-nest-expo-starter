// The phone's composition root for auth: the one place that chooses the gateway. Until #41 puts the API client here,
// that is the local gateway of @repo/auth: whoever types an email address and a password is signed in as that address,
// and the session is kept in secure storage, so it outlives a launch and biometric unlock guards it (ADR-0029). Nothing
// else changes when #41 lands. The biometric sensor, the unlock setting and whether the app is in the foreground are
// the phone's own.
import { type AuthGateway, createLocalAuthGateway, createSessionState } from "@repo/auth";
import { RoleSchema } from "@repo/contracts";

import { appState } from "../../../runtime/phone-adapters";
import type { AuthRuntime } from "../application/auth-runtime";
import { type AppPresence, createUnlockState } from "../application/biometric-unlock";
import { createBiometricAuthenticator, createUnlockSetting } from "./biometric-authenticator";
import { createSecureSessionStore } from "./secure-session-store";

/** Options for tests; the app takes the defaults. */
export interface AuthRuntimeOptions {
  /** The gateway behind the screens. The local gateway over secure storage by default; a test passes its fake. */
  readonly gateway?: AuthGateway;
  /** Whether the app is in the foreground. React Native's AppState by default. */
  readonly presence?: AppPresence;
}

/** The app's gateway: the local one, keeping its record in the phone's secure storage. Every account is a user. */
function startLocalGateway(): AuthGateway {
  return createLocalAuthGateway({ sessionStore: createSecureSessionStore(), role: RoleSchema.enum.user });
}

/** Builds the runtime of one launch of the app. Nothing is read until the provider mounts. */
export function createAuthRuntime({ gateway = startLocalGateway(), presence = appState }: AuthRuntimeOptions = {}): AuthRuntime {
  return {
    gateway,
    session: createSessionState(gateway),
    biometrics: createBiometricAuthenticator(),
    unlock: createUnlockState(createUnlockSetting()),
    presence,
  };
}
