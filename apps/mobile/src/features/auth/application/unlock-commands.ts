// The commands of biometric unlock: unlocking the account, turning the setting on and off, and giving up on the
// biometric for the password. Each says how it ended; the screens show `UNLOCK_MESSAGES` for anything but a success.
import { signOut } from "@repo/auth";
import { useMemo } from "react";

import { useAuthRuntime } from "./auth-runtime-provider";
import { type BiometricResult, ENABLE_REASON, UNLOCK_REASON, type UnlockOutcome } from "./biometric-unlock";

export { ENABLE_MESSAGES, UNLOCK_LABELS, UNLOCK_MESSAGES, type UnlockOutcome } from "./biometric-unlock";

/** The commands of the unlock screen and the setting's switch. */
export interface UnlockCommands {
  /**
   * Prompts for the biometric; on a success, the account is unlocked until the app next goes to the background. A
   * sensor that breaks down reads as `failed`.
   */
  unlock(): Promise<UnlockOutcome>;
  /** Prompts first, and turns the setting on only after a success, so it is never on for a sensor that fails. */
  turnOn(): Promise<UnlockOutcome>;
  turnOff(): Promise<void>;
  /**
   * Ends the session, so that the person signs in with their password instead. The setting stays on: it is the same
   * person, on the same phone.
   */
  switchToPassword(): Promise<void>;
}

/** The commands, bound to the app's runtime. The object stays the same between renders. */
export function useUnlockCommands(): UnlockCommands {
  const { biometrics, gateway, session, unlock } = useAuthRuntime();

  return useMemo((): UnlockCommands => {
    /** Prompts with `reason` when the phone can, and runs `onSuccess` after a success. */
    const prompt = async (reason: string, onSuccess: () => Promise<void>): Promise<UnlockOutcome> => {
      const availability = await biometrics.availability();
      if (availability.kind !== "available") return "notAvailable";
      const result = await unlock.whilePrompting(async (): Promise<BiometricResult> => biometrics.authenticate(reason));
      if (result === "success") await onSuccess();
      return result;
    };

    return {
      unlock: async (): Promise<UnlockOutcome> => {
        try {
          return await prompt(UNLOCK_REASON, async (): Promise<void> => unlock.markUnlocked());
        } catch {
          // The sensor broke down rather than answer: the person can try again, or use their password.
          return "failed";
        }
      },
      turnOn: async (): Promise<UnlockOutcome> => {
        try {
          return await prompt(ENABLE_REASON, unlock.turnOn);
        } catch {
          // The keychain refused to keep the setting, or the sensor broke down: nothing changed, the switch stays off.
          return "unavailable";
        }
      },
      turnOff: unlock.turnOff,
      switchToPassword: async (): Promise<void> => {
        await signOut(gateway);
        await session.refresh();
      },
    };
  }, [biometrics, gateway, session, unlock]);
}
