// The commands of the account pages: each `@repo/auth` account function with this tab's gateway bound in, as the
// account forms take them. What a page does once a command is done (read the session again, or go to sign in) comes in
// through the navigator port, so this file knows no router.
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

/** What an account page does once a command changed the session: read it again, or leave for signing in. */
export interface AccountNavigator {
  /** Reads the session, and what the page shows of it, again. */
  readonly refresh: () => void;
  /** Opens sign-in with `message`, such as "You are signed out on every device", and `returnTo` to come back to. */
  readonly signIn: (message: string, returnTo?: string) => void;
}

/** The handlers the account forms take, in terms of the navigator. */
export interface AccountOutcomes {
  /** For a change the page shows, such as a new name. */
  readonly onSessionChange: () => void;
  /** For a command that ended the session on purpose, such as deleting the account: sign in again from scratch. */
  readonly onEnded: (message: string) => void;
  /** For a session that ended under the page: sign in again, and come back here. */
  readonly onSignedOut: (message: string) => void;
}

/** The account forms' handlers for the page at `here`. */
export function accountOutcomes(navigator: AccountNavigator, here: string): AccountOutcomes {
  return {
    onSessionChange: (): void => navigator.refresh(),
    onEnded: (message: string): void => navigator.signIn(message),
    onSignedOut: (message: string): void => navigator.signIn(message, here),
  };
}
