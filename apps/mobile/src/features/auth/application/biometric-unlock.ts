// Biometric unlock (D9): when the person has turned it on, the account screens ask for their fingerprint or face once
// per launch of the app, before they show. The gallery and the todos stay open. A fresh sign-in counts as unlocked,
// because the password was just typed. The ports are here; features/auth/infrastructure fills them with
// expo-local-authentication and expo-secure-store.

/** Which sensor the phone unlocks with. */
export type BiometricKind = "fingerprint" | "face" | "iris";

/** Whether the phone can unlock with a biometric at all. */
export type BiometricAvailability =
  | { readonly kind: "available"; readonly biometric: BiometricKind }
  /** It has a sensor, but no fingerprint or face is set up in its settings. */
  | { readonly kind: "notEnrolled" }
  /** It has no sensor. */
  | { readonly kind: "unsupported" };

/** How a prompt ended. `unavailable`: the phone could not prompt, such as when the fingerprints were removed. */
export type BiometricResult = "success" | "cancelled" | "failed" | "lockedOut" | "unavailable";

/** The phone's sensor and its prompt. */
export interface BiometricAuthenticator {
  availability(): Promise<BiometricAvailability>;
  /** Shows the system prompt with `reason` as its title. The phone's PIN is accepted in place of a biometric. */
  authenticate(reason: string): Promise<BiometricResult>;
}

/** Where the person's choice is kept between launches. */
export interface UnlockSetting {
  isOn(): Promise<boolean>;
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
}

/** What the account guard knows about unlocking at one moment. */
export interface UnlockSnapshot {
  /** The person's choice; `loading` until it has been read at launch. */
  readonly setting: "loading" | "on" | "off";
  /** Whether this launch has been unlocked, by a biometric or by signing in. */
  readonly isUnlocked: boolean;
}

/** The unlock state of one launch, in the shape React's `useSyncExternalStore` takes. */
export interface UnlockState {
  getSnapshot(): UnlockSnapshot;
  subscribe(listener: () => void): () => void;
  /** Reads the setting. Called once, when the app opens. */
  load(): Promise<void>;
  /** This launch is unlocked. */
  markUnlocked(): void;
  /** Turns the setting on, which also counts as unlocked, since it took a successful prompt. */
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
}

/** Whether the account guard must ask for the biometric before showing the account. */
export function isUnlockRequired({ setting, isUnlocked }: UnlockSnapshot): boolean {
  return setting === "on" && !isUnlocked;
}

/** Creates the unlock state of a launch over the stored setting. It starts `loading`, and reads nothing yet. */
export function createUnlockState(setting: UnlockSetting): UnlockState {
  const listeners = new Set<() => void>();
  let snapshot: UnlockSnapshot = { setting: "loading", isUnlocked: false };

  /** Replaces the snapshot and tells every listener, unless nothing changed. */
  const publish = (next: UnlockSnapshot): void => {
    if (next.setting === snapshot.setting && next.isUnlocked === snapshot.isUnlocked) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: (): UnlockSnapshot => snapshot,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    load: async (): Promise<void> => {
      const isOn = await setting.isOn();
      publish({ ...snapshot, setting: isOn ? "on" : "off" });
    },
    markUnlocked: (): void => publish({ ...snapshot, isUnlocked: true }),
    turnOn: async (): Promise<void> => {
      await setting.turnOn();
      publish({ setting: "on", isUnlocked: true });
    },
    turnOff: async (): Promise<void> => {
      await setting.turnOff();
      publish({ ...snapshot, setting: "off" });
    },
  };
}

/** How unlocking or turning it on ended, for the screen to say. `notAvailable`: the phone cannot prompt now. */
export type UnlockOutcome = BiometricResult | "notAvailable";

/** What the screens say about each outcome that is not a success. */
export const UNLOCK_MESSAGES: Readonly<Record<Exclude<UnlockOutcome, "success">, string>> = {
  cancelled: "Unlocking was cancelled. Try again, or use your password instead.",
  failed: "That did not match. Try again, or use your password instead.",
  lockedOut: "Too many attempts. Use your password instead, or try again later.",
  unavailable: "This phone cannot check your fingerprint or face right now. Use your password instead.",
  notAvailable: "Set up a fingerprint or face in your phone's settings first.",
};

/** What the setting's switch says when turning it on did not work. It stays off. */
export const ENABLE_MESSAGES: Readonly<Record<Exclude<UnlockOutcome, "success">, string>> = {
  cancelled: "Unlock stays off: the prompt was closed.",
  failed: "That did not match, so unlock stays off. Try again.",
  lockedOut: "Too many attempts. Try again later.",
  unavailable: "This phone cannot check your fingerprint or face right now. Try again later.",
  notAvailable: UNLOCK_MESSAGES.notAvailable,
};

/** The prompt's title when the account screens open. */
export const UNLOCK_REASON = "Unlock your account";

/** The prompt's title when the person turns unlock on, which proves the sensor works for them. */
export const ENABLE_REASON = "Confirm it is you to turn on unlock";

/** What the setting's switch is called, by sensor. */
export const UNLOCK_LABELS: Readonly<Record<BiometricKind, string>> = {
  fingerprint: "Unlock with your fingerprint",
  face: "Unlock with your face",
  iris: "Unlock with your iris",
};
