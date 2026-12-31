// The phone's composition root for auth: the one place that chooses the gateway. Today that is the mock of
// @repo/auth/mock over the secure session store; #41 puts the API client here, and nothing else changes. The
// biometric sensor, the unlock setting and whether the app is in the foreground are the phone's own.
import { createSessionState } from "@repo/auth";
import {
  createMockAuthGateway,
  DEMO_BACKUP_CODE,
  DEMO_PASSWORD,
  DEMO_SCENARIOS,
  DEMO_TWO_FACTOR_CODE,
  demoTokenFor,
} from "@repo/auth/mock";

import { appState } from "../../../runtime/phone-adapters";
import type { AuthDemo, AuthRuntime } from "../application/auth-runtime";
import { type AppPresence, createUnlockState } from "../application/biometric-unlock";
import { createBiometricAuthenticator, createUnlockSetting } from "./biometric-authenticator";
import { createSecureSessionStore } from "./secure-session-store";

/** How long each mock command takes, as a request to a server would, so that pending states can be seen. */
export const MOCK_LATENCY_MS = 400;

/** What the demo note shows: the mock's accounts, and the tokens its emails would hold. */
const MOCK_DEMO: AuthDemo = {
  password: DEMO_PASSWORD,
  twoFactorCode: DEMO_TWO_FACTOR_CODE,
  backupCode: DEMO_BACKUP_CODE,
  scenarios: DEMO_SCENARIOS,
  linkToken: (purpose, email, name): string => demoTokenFor(purpose, email, Date.now(), name),
};

/** Options for tests; the app takes the defaults. */
export interface AuthRuntimeOptions {
  /** How long each command takes. `MOCK_LATENCY_MS` by default. */
  readonly latencyMs?: number;
  /** Whether the app is in the foreground. React Native's AppState by default. */
  readonly presence?: AppPresence;
}

/** Builds the runtime of one launch of the app. Nothing is read until the provider mounts. */
export function createAuthRuntime({ latencyMs = MOCK_LATENCY_MS, presence = appState }: AuthRuntimeOptions = {}): AuthRuntime {
  const gateway = createMockAuthGateway({ sessionStore: createSecureSessionStore(), latencyMs });
  return {
    gateway,
    session: createSessionState(gateway),
    demo: MOCK_DEMO,
    biometrics: createBiometricAuthenticator(),
    unlock: createUnlockState(createUnlockSetting()),
    presence,
  };
}
