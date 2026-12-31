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

import { AuthUnavailableError, SignedOutError } from "../outcomes";
import type { AccountGateway } from "../ports/account-gateway";
import type { AuthField } from "./auth-step";
import { AUTH_MESSAGES, unavailableMessage } from "./messages";

/**
 * What an account screen shows after a command: it worked (with what it made, and a message to announce), it failed
 * in a way the person can fix, or the session ended meanwhile and they must sign in again.
 */
export type AccountResult<TValue> =
  | { readonly kind: "done"; readonly value: TValue; readonly message: string }
  | { readonly kind: "error"; readonly message: string; readonly field?: AuthField }
  | { readonly kind: "signedOut"; readonly message: string };

/** What turning two-factor on gives: the updated session, and the backup codes to show once. */
export interface TwoFactorEnabled {
  readonly session: Session;
  readonly backupCodes: BackupCodes;
}

/** A result that worked. */
function done<TValue>(value: TValue, message: string): AccountResult<TValue> {
  return { kind: "done", value, message };
}

/** A result the person can fix, with its message beside `field` or above the form. */
function failed<TValue>(message: string, field?: AuthField): AccountResult<TValue> {
  return field === undefined ? { kind: "error", message } : { kind: "error", message, field };
}

/**
 * Runs an account command and turns the two exceptions a person cannot fix in the form into results: the session ended
 * (`signedOut`), or the server cannot be reached (`error`). Anything else is a bug and is not caught.
 */
async function run<TValue>(command: () => Promise<AccountResult<TValue>>): Promise<AccountResult<TValue>> {
  try {
    return await command();
  } catch (error) {
    if (error instanceof SignedOutError) return { kind: "signedOut", message: AUTH_MESSAGES.signedOut };
    if (error instanceof AuthUnavailableError) return failed(unavailableMessage(error));
    throw error;
  }
}

/** Saves the name and email address. A new address takes effect once verified, which the message says. */
export async function updateProfile(
  gateway: Pick<AccountGateway, "updateProfile">,
  input: ProfileInput,
): Promise<AccountResult<Session>> {
  return run(async () => {
    const outcome = await gateway.updateProfile(input);
    return outcome.kind === "profileUpdated"
      ? done(outcome.session, AUTH_MESSAGES.profileSaved)
      : done(outcome.session, AUTH_MESSAGES.emailChangeSent(outcome.email));
  });
}

/** Changes the password; the current one must be right. */
export async function changePassword(
  gateway: Pick<AccountGateway, "changePassword">,
  input: ChangePasswordInput,
): Promise<AccountResult<undefined>> {
  return run(async () => {
    const outcome = await gateway.changePassword(input);
    return outcome.kind === "passwordChanged"
      ? done(undefined, AUTH_MESSAGES.passwordChanged)
      : failed(AUTH_MESSAGES.wrongCurrentPassword, "currentPassword");
  });
}

/** Starts turning two-factor on: the secret and the QR code's URI for the authenticator app. */
export async function startTwoFactorSetup(
  gateway: Pick<AccountGateway, "startTwoFactorSetup">,
): Promise<AccountResult<TwoFactorSetup>> {
  return run(async () => done(await gateway.startTwoFactorSetup(), AUTH_MESSAGES.twoFactorReady));
}

/** Turns two-factor on with a first code from the app, and gives the backup codes to show once. */
export async function confirmTwoFactorSetup(
  gateway: Pick<AccountGateway, "confirmTwoFactorSetup">,
  input: TwoFactorCodeInput,
): Promise<AccountResult<TwoFactorEnabled>> {
  return run(async () => {
    const outcome = await gateway.confirmTwoFactorSetup(input);
    return outcome.kind === "twoFactorEnabled"
      ? done({ session: outcome.session, backupCodes: outcome.backupCodes }, AUTH_MESSAGES.twoFactorEnabled)
      : failed(AUTH_MESSAGES.invalidCode, "code");
  });
}

/** Turns two-factor off; a current code proves the person still holds the app. */
export async function disableTwoFactor(
  gateway: Pick<AccountGateway, "disableTwoFactor">,
  input: TwoFactorCodeInput,
): Promise<AccountResult<Session>> {
  return run(async () => {
    const outcome = await gateway.disableTwoFactor(input);
    return outcome.kind === "twoFactorDisabled"
      ? done(outcome.session, AUTH_MESSAGES.twoFactorDisabled)
      : failed(AUTH_MESSAGES.invalidCode, "code");
  });
}

/** Replaces the backup codes; the old ones stop working. */
export async function regenerateBackupCodes(
  gateway: Pick<AccountGateway, "regenerateBackupCodes">,
): Promise<AccountResult<BackupCodes>> {
  return run(async () => done(await gateway.regenerateBackupCodes(), AUTH_MESSAGES.backupCodesRegenerated));
}

/** Adds a passkey. Closing the prompt adds nothing, and says so. */
export async function addPasskey(gateway: Pick<AccountGateway, "addPasskey">): Promise<AccountResult<Passkey>> {
  return run(async () => {
    const outcome = await gateway.addPasskey();
    return outcome.kind === "passkeyAdded"
      ? done(outcome.passkey, AUTH_MESSAGES.passkeyAdded)
      : failed(AUTH_MESSAGES.passkeyAddCancelled);
  });
}

/** Removes one passkey. */
export async function removePasskey(
  gateway: Pick<AccountGateway, "removePasskey">,
  id: string,
): Promise<AccountResult<undefined>> {
  return run(async () => {
    await gateway.removePasskey(id);
    return done(undefined, AUTH_MESSAGES.passkeyRemoved);
  });
}

/** Ends this session. */
export async function signOut(gateway: Pick<AccountGateway, "signOut">): Promise<AccountResult<undefined>> {
  return run(async () => {
    await gateway.signOut();
    return done(undefined, AUTH_MESSAGES.signedOutHere);
  });
}

/** Ends every session of the account, this one included. */
export async function signOutEverywhere(gateway: Pick<AccountGateway, "signOutEverywhere">): Promise<AccountResult<undefined>> {
  return run(async () => {
    await gateway.signOutEverywhere();
    return done(undefined, AUTH_MESSAGES.signedOutEverywhere);
  });
}

/** Deletes the account, once the password is confirmed, and signs out. */
export async function deleteAccount(
  gateway: Pick<AccountGateway, "deleteAccount">,
  input: DeleteAccountInput,
): Promise<AccountResult<undefined>> {
  return run(async () => {
    const outcome = await gateway.deleteAccount(input);
    return outcome.kind === "accountDeleted"
      ? done(undefined, AUTH_MESSAGES.accountDeleted)
      : failed(AUTH_MESSAGES.wrongPassword, "password");
  });
}
