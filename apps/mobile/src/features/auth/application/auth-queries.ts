// The queries of the auth feature: what its screens read. They change nothing; the commands are in auth-commands.ts.
import {
  AUTH_MESSAGES,
  type AuthGateway,
  type AuthMode,
  AuthUnavailableError,
  type SessionSnapshot,
  SignedOutError,
} from "@repo/auth";
import type { Passkey } from "@repo/contracts";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { AuthDemo } from "./auth-runtime";
import { useAuthRuntime } from "./auth-runtime-provider";
import type { BiometricAvailability, UnlockSnapshot } from "./biometric-unlock";

export type { SessionSnapshot } from "@repo/auth";
export type { BiometricAvailability, BiometricKind, UnlockSnapshot } from "./biometric-unlock";

/**
 * The session as the app knows it: `loading` until the stored one has been read at launch, then `signedOut` or
 * `signedIn`. Every screen that uses it renders again when a command changes it.
 */
export function useSession(): SessionSnapshot {
  const { session } = useAuthRuntime();
  return useSyncExternalStore(session.subscribe, session.getSnapshot);
}

/** `mock` while the demo gateway stands in for the API, so that screens can say so. */
export function useAuthMode(): AuthMode {
  return useAuthRuntime().gateway.mode;
}

/** What the demo note shows, or `null` when a real API answers and there is nothing to show. */
export function useAuthDemo(): AuthDemo | null {
  return useAuthRuntime().demo;
}

/** The passkeys of the signed-in account as a screen shows them. */
export type PasskeysSnapshot =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly passkeys: readonly Passkey[] }
  | { readonly status: "failed"; readonly message: string };

/** The passkeys, and the way to read them again after a command changed them. */
export interface PasskeysQuery {
  readonly snapshot: PasskeysSnapshot;
  /** Reads the list again. What is shown stays until the new list arrives. */
  readonly reload: () => void;
}

const LOADING_PASSKEYS: PasskeysSnapshot = { status: "loading" };

/**
 * One read of the passkeys. A server that cannot be reached, or a session that ended, is a `failed` snapshot with its
 * message; `hasEnded` says which, so that the session can be read again. Anything else is a bug and is not caught.
 */
async function readPasskeys(
  gateway: Pick<AuthGateway, "listPasskeys">,
): Promise<{ readonly snapshot: PasskeysSnapshot; readonly hasEnded: boolean }> {
  try {
    return { snapshot: { status: "ready", passkeys: await gateway.listPasskeys() }, hasEnded: false };
  } catch (error) {
    if (error instanceof SignedOutError)
      return { snapshot: { status: "failed", message: AUTH_MESSAGES.signedOut }, hasEnded: true };
    if (error instanceof AuthUnavailableError) {
      return { snapshot: { status: "failed", message: AUTH_MESSAGES.unavailable }, hasEnded: false };
    }
    throw error;
  }
}

/**
 * The passkeys of the signed-in account, newest first, read when the screen opens and again on `reload`. When the
 * session turns out to have ended, it is read again, so that the account guard sends the person to sign in.
 */
export function usePasskeys(): PasskeysQuery {
  const { gateway, session } = useAuthRuntime();
  const [snapshot, setSnapshot] = useState<PasskeysSnapshot>(LOADING_PASSKEYS);
  // Counts the reads; an answer counts only while its read is the newest and the screen is open.
  const latestRead = useRef(0);

  const reload = useCallback((): void => {
    latestRead.current += 1;
    const ticket = latestRead.current;
    readPasskeys(gateway).then(
      async ({ snapshot: next, hasEnded }): Promise<void> => {
        if (ticket !== latestRead.current) return;
        setSnapshot(next);
        if (hasEnded) await session.refresh();
      },
      // A bug: thrown while rendering, so that it reaches the screen's error boundary instead of going unnoticed.
      (error: Error): void =>
        setSnapshot((): PasskeysSnapshot => {
          throw error;
        }),
    );
  }, [gateway, session]);

  useEffect((): (() => void) => {
    reload();
    return (): void => {
      latestRead.current += 1;
    };
  }, [reload]);

  return { snapshot, reload };
}

/** Whether biometric unlock is on, and whether this launch is unlocked. */
export function useUnlock(): UnlockSnapshot {
  const { unlock } = useAuthRuntime();
  return useSyncExternalStore(unlock.subscribe, unlock.getSnapshot);
}

/** Whether the phone can unlock with a biometric, or `null` until it has said. A failed check reads as unsupported. */
export function useBiometricAvailability(): BiometricAvailability | null {
  const { biometrics } = useAuthRuntime();
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null);

  useEffect((): (() => void) => {
    let isOpen = true;
    // A sensor that breaks down instead of answering cannot unlock anything: the phone reads as unsupported.
    void biometrics.availability().then(
      (next: BiometricAvailability): void => {
        if (isOpen) setAvailability(next);
      },
      (): void => {
        if (isOpen) setAvailability({ kind: "unsupported" });
      },
    );
    return (): void => {
      isOpen = false;
    };
  }, [biometrics]);

  return availability;
}
