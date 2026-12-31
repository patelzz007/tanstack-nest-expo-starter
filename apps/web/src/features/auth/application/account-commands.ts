// The commands of the account pages: each `@repo/auth` account function with this tab's gateway bound in, as the
// account forms take them. What a page does once a command is done (read the session again, or go to sign in) is the
// feature's hooks/use-account-outcomes.ts, which uses the router, so this file knows none.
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
import { useAuthGateway } from "@repo/auth/react";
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

/** What the account pages can do. */
export interface AccountCommands {
  readonly updateProfile: (input: ProfileInput) => Promise<AccountResult<Session>>;
  readonly changePassword: (input: ChangePasswordInput) => Promise<AccountResult<undefined>>;
  readonly startTwoFactorSetup: () => Promise<AccountResult<TwoFactorSetup>>;
  readonly confirmTwoFactorSetup: (input: TwoFactorCodeInput) => Promise<AccountResult<TwoFactorEnabled>>;
  readonly disableTwoFactor: (input: TwoFactorCodeInput) => Promise<AccountResult<Session>>;
  readonly regenerateBackupCodes: () => Promise<AccountResult<BackupCodes>>;
  readonly addPasskey: () => Promise<AccountResult<Passkey>>;
  /** Removes the passkey of `id`. */
  readonly removePasskey: (id: string) => Promise<AccountResult<undefined>>;
  /** Ends the session in this browser. */
  readonly signOut: () => Promise<AccountResult<undefined>>;
  readonly signOutEverywhere: () => Promise<AccountResult<undefined>>;
  readonly deleteAccount: (input: DeleteAccountInput) => Promise<AccountResult<undefined>>;
}

/** The account commands. The object stays the same while the gateway does. */
export function useAccountCommands(): AccountCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): AccountCommands => ({
      updateProfile: (input: ProfileInput): Promise<AccountResult<Session>> => updateProfile(gateway, input),
      changePassword: (input: ChangePasswordInput): Promise<AccountResult<undefined>> => changePassword(gateway, input),
      startTwoFactorSetup: (): Promise<AccountResult<TwoFactorSetup>> => startTwoFactorSetup(gateway),
      confirmTwoFactorSetup: (input: TwoFactorCodeInput): Promise<AccountResult<TwoFactorEnabled>> =>
        confirmTwoFactorSetup(gateway, input),
      disableTwoFactor: (input: TwoFactorCodeInput): Promise<AccountResult<Session>> => disableTwoFactor(gateway, input),
      regenerateBackupCodes: (): Promise<AccountResult<BackupCodes>> => regenerateBackupCodes(gateway),
      addPasskey: (): Promise<AccountResult<Passkey>> => addPasskey(gateway),
      removePasskey: (id: string): Promise<AccountResult<undefined>> => removePasskey(gateway, id),
      signOut: (): Promise<AccountResult<undefined>> => signOut(gateway),
      signOutEverywhere: (): Promise<AccountResult<undefined>> => signOutEverywhere(gateway),
      deleteAccount: (input: DeleteAccountInput): Promise<AccountResult<undefined>> => deleteAccount(gateway, input),
    }),
    [gateway],
  );
}
