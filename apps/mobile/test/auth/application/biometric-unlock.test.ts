import type { LocalAuthenticationError } from "expo-local-authentication";

import {
  type AppPresence,
  type BiometricResult,
  createUnlockState,
  isUnlockRequired,
  type UnlockSetting,
} from "../../../src/features/auth/application/biometric-unlock";
import {
  createBiometricAuthenticator,
  createUnlockSetting,
  UNLOCK_SETTING_KEY,
} from "../../../src/features/auth/infrastructure/biometric-authenticator";
import { AuthenticationType, answerNext, prompts, setHardware } from "../../expo-local-authentication-fake";
import { stored } from "../../expo-secure-store-fake";

describe("the phone's biometric sensor", () => {
  it.each([
    ["no sensor", { hasSensor: false }, { kind: "unsupported" }],
    ["a sensor with nothing set up", { isEnrolled: false }, { kind: "notEnrolled" }],
    ["a fingerprint", {}, { kind: "available", biometric: "fingerprint" }],
    [
      "a fingerprint and a face, which prompts for the face",
      { types: [AuthenticationType.FINGERPRINT, AuthenticationType.FACIAL_RECOGNITION] },
      { kind: "available", biometric: "face" },
    ],
    ["an iris", { types: [AuthenticationType.IRIS] }, { kind: "available", biometric: "iris" }],
    ["no biometric it can name", { types: [] }, { kind: "unsupported" }],
  ])("on a phone with %s, says so", async (_name, hardware, expected) => {
    setHardware(hardware);

    expect(await createBiometricAuthenticator().availability()).toEqual(expected);
  });

  it("prompts with the reason as its title, and accepts the phone's PIN too", async () => {
    answerNext("success");

    expect(await createBiometricAuthenticator().authenticate("Unlock your account")).toBe("success");
    expect(prompts()).toEqual([{ promptMessage: "Unlock your account", cancelLabel: "Cancel", disableDeviceFallback: false }]);
  });

  const ERRORS: readonly (readonly [LocalAuthenticationError, BiometricResult])[] = [
    ["user_cancel", "cancelled"],
    ["system_cancel", "cancelled"],
    ["app_cancel", "cancelled"],
    ["user_fallback", "cancelled"],
    ["lockout", "lockedOut"],
    ["not_enrolled", "unavailable"],
    ["not_available", "unavailable"],
    ["passcode_not_set", "unavailable"],
    ["authentication_failed", "failed"],
    ["timeout", "failed"],
    ["unknown", "failed"],
  ];

  it.each(ERRORS)("reads the OS's %s as %s", async (error, expected) => {
    answerNext(error);

    expect(await createBiometricAuthenticator().authenticate("Unlock your account")).toBe(expected);
  });
});

describe("the unlock setting", () => {
  it("is off on a new phone, and is kept in secure storage once on", async () => {
    const setting = createUnlockSetting();
    expect(await setting.isOn()).toBe(false);

    await setting.turnOn();

    expect(stored(UNLOCK_SETTING_KEY)).toBe("on");
    expect(await createUnlockSetting().isOn()).toBe(true);
    await setting.turnOff();
    expect(stored(UNLOCK_SETTING_KEY)).toBeUndefined();
  });
});

describe("the unlock state of a launch", () => {
  /** A setting kept in memory. */
  function memorySetting(isOn: boolean): UnlockSetting {
    let value = isOn;
    return {
      isOn: async (): Promise<boolean> => value,
      turnOn: async (): Promise<void> => {
        value = true;
      },
      turnOff: async (): Promise<void> => {
        value = false;
      },
    };
  }

  it("is loading until the setting is read, and locked when it is on", async () => {
    const state = createUnlockState(memorySetting(true));
    expect(state.getSnapshot()).toEqual({ setting: "loading", isUnlocked: false, isInForeground: true });
    expect(isUnlockRequired(state.getSnapshot())).toBe(false);

    await state.load();

    expect(isUnlockRequired(state.getSnapshot())).toBe(true);
    state.markUnlocked();
    expect(isUnlockRequired(state.getSnapshot())).toBe(false);
  });

  it("needs nothing while the setting is off", async () => {
    const state = createUnlockState(memorySetting(false));

    await state.load();

    expect(state.getSnapshot()).toEqual({ setting: "off", isUnlocked: false, isInForeground: true });
    expect(isUnlockRequired(state.getSnapshot())).toBe(false);
  });

  it("counts turning it on as unlocked, since that took a prompt", async () => {
    const state = createUnlockState(memorySetting(false));
    await state.load();

    await state.turnOn();
    expect(state.getSnapshot()).toEqual({ setting: "on", isUnlocked: true, isInForeground: true });
    await state.turnOff();
    expect(state.getSnapshot()).toEqual({ setting: "off", isUnlocked: true, isInForeground: true });
  });

  it("tells its listeners about changes only, until they stop listening", async () => {
    const state = createUnlockState(memorySetting(false));
    const listener = jest.fn();
    const stop = state.subscribe(listener);

    await state.load();
    await state.load();
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    state.markUnlocked();

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("the unlock state between the foreground and the background", () => {
  /** A phone whose app the test moves between the foreground and the background. */
  function movablePresence(): {
    readonly presence: AppPresence;
    readonly moveTo: (isInForeground: boolean) => void;
    readonly isFollowed: () => boolean;
  } {
    const listeners = new Set<(isInForeground: boolean) => void>();
    return {
      presence: {
        subscribe: (listener): (() => void) => {
          listeners.add(listener);
          listener(true);
          return (): void => {
            listeners.delete(listener);
          };
        },
      },
      moveTo: (isInForeground: boolean): void => {
        for (const listener of listeners) listener(isInForeground);
      },
      isFollowed: (): boolean => listeners.size > 0,
    };
  }

  /** An unlocked account, with unlock on, following `presence`. */
  async function unlockedFollowing(presence: AppPresence): Promise<ReturnType<typeof createUnlockState>> {
    const state = createUnlockState({ isOn: async () => true, turnOn: async () => undefined, turnOff: async () => undefined });
    await state.load();
    state.markUnlocked();
    state.follow(presence);
    return state;
  }

  it("locks the account when the app goes to the background, and asks again once it is back", async () => {
    const phone = movablePresence();
    const state = await unlockedFollowing(phone.presence);
    expect(isUnlockRequired(state.getSnapshot())).toBe(false);

    phone.moveTo(false);
    expect(state.getSnapshot()).toEqual({ setting: "on", isUnlocked: false, isInForeground: false });

    phone.moveTo(true);
    expect(state.getSnapshot()).toEqual({ setting: "on", isUnlocked: false, isInForeground: true });
    expect(isUnlockRequired(state.getSnapshot())).toBe(true);
  });

  it("stays unlocked when its own prompt sends the app to the background", async () => {
    const phone = movablePresence();
    const state = await unlockedFollowing(phone.presence);

    const answer = await state.whilePrompting(async (): Promise<string> => {
      phone.moveTo(false);
      phone.moveTo(true);
      return "matched";
    });

    expect(answer).toBe("matched");
    expect(state.getSnapshot().isUnlocked).toBe(true);
    phone.moveTo(false);
    expect(state.getSnapshot().isUnlocked).toBe(false);
  });

  it("counts the prompt as over when it fails", async () => {
    const phone = movablePresence();
    const state = await unlockedFollowing(phone.presence);

    await expect(state.whilePrompting(async (): Promise<void> => Promise.reject(new Error("sensor")))).rejects.toThrow("sensor");

    phone.moveTo(false);
    expect(state.getSnapshot().isUnlocked).toBe(false);
  });

  it("stops following when told to", async () => {
    const phone = movablePresence();
    const state = createUnlockState({ isOn: async () => true, turnOn: async () => undefined, turnOff: async () => undefined });
    const stop = state.follow(phone.presence);
    expect(phone.isFollowed()).toBe(true);

    stop();

    expect(phone.isFollowed()).toBe(false);
  });
});
