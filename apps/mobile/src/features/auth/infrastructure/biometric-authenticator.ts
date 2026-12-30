// The phone's adapters for biometric unlock: the sensor through expo-local-authentication, and the person's choice in
// secure storage. Both modules ship in Expo Go. SecureStore's own `requireAuthentication` was not used: Android drops
// such a key when a fingerprint is added, and it leaves no say over the prompt's states (D9).
import {
  AuthenticationType,
  authenticateAsync,
  hasHardwareAsync,
  isEnrolledAsync,
  type LocalAuthenticationError,
  supportedAuthenticationTypesAsync,
} from "expo-local-authentication";

import type {
  BiometricAuthenticator,
  BiometricAvailability,
  BiometricKind,
  BiometricResult,
  UnlockSetting,
} from "../application/biometric-unlock";
import { createSecureStoreItem } from "./secure-session-store";

/** Where the choice is kept. */
export const UNLOCK_SETTING_KEY = "auth.biometric-unlock";
const ON = "on";

/** The sensor each type stands for, the face first, since a phone that has both shows the face prompt. */
const KINDS: readonly { readonly type: AuthenticationType; readonly kind: BiometricKind }[] = [
  { type: AuthenticationType.FACIAL_RECOGNITION, kind: "face" },
  { type: AuthenticationType.FINGERPRINT, kind: "fingerprint" },
  { type: AuthenticationType.IRIS, kind: "iris" },
];

/**
 * How the OS's errors read as results. The person closing the prompt, or choosing another way, is a cancel; the OS
 * refusing after too many tries is a lockout; a phone that cannot prompt any more is unavailable. Anything else, a
 * mismatch included, is a failure the person can retry.
 */
const RESULTS: ReadonlyMap<LocalAuthenticationError, BiometricResult> = new Map([
  ["user_cancel", "cancelled"],
  ["system_cancel", "cancelled"],
  ["app_cancel", "cancelled"],
  ["user_fallback", "cancelled"],
  ["lockout", "lockedOut"],
  ["not_enrolled", "unavailable"],
  ["not_available", "unavailable"],
  ["passcode_not_set", "unavailable"],
]);

/** The sensor of the phone. */
export function createBiometricAuthenticator(): BiometricAuthenticator {
  return {
    availability: async (): Promise<BiometricAvailability> => {
      if (!(await hasHardwareAsync())) return { kind: "unsupported" };
      if (!(await isEnrolledAsync())) return { kind: "notEnrolled" };
      const types = await supportedAuthenticationTypesAsync();
      const match = KINDS.find(({ type }): boolean => types.includes(type));
      return match === undefined ? { kind: "unsupported" } : { kind: "available", biometric: match.kind };
    },
    authenticate: async (reason: string): Promise<BiometricResult> => {
      // The phone's PIN, pattern or passcode is accepted too, as the OS offers it after failed tries (D9).
      const result = await authenticateAsync({ promptMessage: reason, cancelLabel: "Cancel", disableDeviceFallback: false });
      return result.success ? "success" : (RESULTS.get(result.error) ?? "failed");
    },
  };
}

/** The person's choice, kept in secure storage under its own key. */
export function createUnlockSetting(): UnlockSetting {
  const item = createSecureStoreItem(UNLOCK_SETTING_KEY);
  return {
    isOn: async (): Promise<boolean> => (await item.read()) === ON,
    turnOn: async (): Promise<void> => item.write(ON),
    turnOff: async (): Promise<void> => item.clear(),
  };
}
