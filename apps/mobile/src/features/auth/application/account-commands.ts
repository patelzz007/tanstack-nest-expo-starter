// The commands of a signed-in person on their own account. Each runs the shared function of @repo/auth with the app's
// gateway and gives back its `AccountResult`: done (with a message to announce), an error the person can fix, or
// signed out. Whatever happened apart from an error, the session is read again before the result is handed back, so
// that every screen shows the new name or two-factor state, and the account guard sees a session that has ended.
// Signing out and deleting the account also turn biometric unlock off: the next person to sign in on this phone may
// be someone else.
import {
  type AccountResult,
  addPasskey,
  changePassword,
  confirmTwoFactorSetup,
  deleteAccount,
  disableTwoFactor,
  regenerateBackupCodes,
  removePasskey,
  signOut,
  signOutEverywhere,
  startTwoFactorSetup,
  type TwoFactorEnabled,
  updateProfile,
} from "@repo/auth";
import type {
  BackupCodes,
  ChangePasswordInput,
  DeleteAccountInput,
  Passkey,
  ProfileInput,
  Session,
  TwoFactorCodeInput,
  TwoFactorSetup,
} from "@repo/contracts";
import { useMemo } from "react";

import { useAuthRuntime } from "./auth-runtime-provider";

export type { AccountResult, TwoFactorEnabled } from "@repo/auth";

/** The commands of the account screens. None throws for an expected failure; it is an `error` result. */
export interface AccountCommands {
  updateProfile(input: ProfileInput): Promise<AccountResult<Session>>;
  changePassword(input: ChangePasswordInput): Promise<AccountResult<undefined>>;
  /** The secret and the QR code's URI for the authenticator app. Nothing changes until it is confirmed. */
  startTwoFactorSetup(): Promise<AccountResult<TwoFactorSetup>>;
  /** Turns two-factor on with a first code, and gives the backup codes to show once. */
  confirmTwoFactorSetup(input: TwoFactorCodeInput): Promise<AccountResult<TwoFactorEnabled>>;
  disableTwoFactor(input: TwoFactorCodeInput): Promise<AccountResult<Session>>;
  regenerateBackupCodes(): Promise<AccountResult<BackupCodes>>;
  addPasskey(): Promise<AccountResult<Passkey>>;
  removePasskey(id: string): Promise<AccountResult<undefined>>;
  signOut(): Promise<AccountResult<undefined>>;
  signOutEverywhere(): Promise<AccountResult<undefined>>;
  /** Asks for the password again, so that a phone left unlocked is not enough. */
  deleteAccount(input: DeleteAccountInput): Promise<AccountResult<undefined>>;
}

/** The commands, bound to the app's gateway. The object stays the same between renders. */
export function useAccountCommands(): AccountCommands {
  const { gateway, session, unlock } = useAuthRuntime();

  return useMemo((): AccountCommands => {
    /** Turns biometric unlock off once the command ended the session, then hands the result on. */
    const forgetUnlock = async <TValue>(result: Promise<AccountResult<TValue>>): Promise<AccountResult<TValue>> => {
      const next = await result;
      if (next.kind === "done") await unlock.turnOff();
      return next;
    };

    /** Reads the session again unless the command failed in a way the person can fix, then hands the result on. */
    const settle = async <TValue>(result: Promise<AccountResult<TValue>>): Promise<AccountResult<TValue>> => {
      const next = await result;
      if (next.kind !== "error") await session.refresh();
      return next;
    };

    return {
      updateProfile: async (input): Promise<AccountResult<Session>> => settle(updateProfile(gateway, input)),
      changePassword: async (input): Promise<AccountResult<undefined>> => settle(changePassword(gateway, input)),
      startTwoFactorSetup: async (): Promise<AccountResult<TwoFactorSetup>> => settle(startTwoFactorSetup(gateway)),
      confirmTwoFactorSetup: async (input): Promise<AccountResult<TwoFactorEnabled>> =>
        settle(confirmTwoFactorSetup(gateway, input)),
      disableTwoFactor: async (input): Promise<AccountResult<Session>> => settle(disableTwoFactor(gateway, input)),
      regenerateBackupCodes: async (): Promise<AccountResult<BackupCodes>> => settle(regenerateBackupCodes(gateway)),
      addPasskey: async (): Promise<AccountResult<Passkey>> => settle(addPasskey(gateway)),
      removePasskey: async (id): Promise<AccountResult<undefined>> => settle(removePasskey(gateway, id)),
      signOut: async (): Promise<AccountResult<undefined>> => settle(forgetUnlock(signOut(gateway))),
      signOutEverywhere: async (): Promise<AccountResult<undefined>> => settle(forgetUnlock(signOutEverywhere(gateway))),
      deleteAccount: async (input): Promise<AccountResult<undefined>> => settle(forgetUnlock(deleteAccount(gateway, input))),
    };
  }, [gateway, session, unlock]);
}
