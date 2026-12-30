import type {
  BackupCodes,
  ChangePasswordInput,
  DeleteAccountInput,
  ProfileInput,
  TwoFactorCodeInput,
  TwoFactorSetup,
} from "@repo/contracts";

import type {
  AddPasskeyOutcome,
  ChangePasswordOutcome,
  ConfirmTwoFactorOutcome,
  DeleteAccountOutcome,
  DisableTwoFactorOutcome,
  ProfileOutcome,
} from "../outcomes";

/** Commands of a signed-in person on their own account. Each throws `SignedOutError` when there is no session. */
export interface AccountGateway {
  updateProfile(input: ProfileInput): Promise<ProfileOutcome>;
  changePassword(input: ChangePasswordInput): Promise<ChangePasswordOutcome>;
  /** Starts turning two-factor on: a new secret for the authenticator app. Nothing changes until it is confirmed. */
  startTwoFactorSetup(): Promise<TwoFactorSetup>;
  confirmTwoFactorSetup(input: TwoFactorCodeInput): Promise<ConfirmTwoFactorOutcome>;
  disableTwoFactor(input: TwoFactorCodeInput): Promise<DisableTwoFactorOutcome>;
  /** Replaces every backup code; the old ones stop working. */
  regenerateBackupCodes(): Promise<BackupCodes>;
  addPasskey(): Promise<AddPasskeyOutcome>;
  removePasskey(id: string): Promise<void>;
  /** Ends this session only. Does not throw without one: signing out twice is still signed out. */
  signOut(): Promise<void>;
  /** Ends every session of the account, this one included. */
  signOutEverywhere(): Promise<void>;
  deleteAccount(input: DeleteAccountInput): Promise<DeleteAccountOutcome>;
}
