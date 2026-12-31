import type { Email } from "@repo/contracts";

import { AuthNotConnectedError, type AuthUnavailableError } from "../outcomes";

// Every message the auth screens show for an outcome, in one place, so web, admin and the phone say the same. None says
// whether an email address has an account: a wrong email reads as a wrong password, and every "we sent" message is
// the same for an address with an account and one without. English only, as the screens are.

const MINUTE_MS = 60_000;

/** "1 minute" or "15 minutes": how long to wait, rounded up so that trying at the stated time works. */
function minutesFrom(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE_MS));
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/** The messages, by outcome. A function where the message names an address or a time. */
export const AUTH_MESSAGES = {
  invalidCredentials: "Email or password is incorrect.",
  /** After too many tries; `retryAfterMs` is how long until the next may work. */
  tooManyAttempts: (retryAfterMs: number): string => `Too many attempts. Try again in ${minutesFrom(retryAfterMs)}.`,
  unavailable: "We could not reach the server. Check your connection and try again.",
  /** No auth server is wired in yet (#41), so nothing the person does here can succeed. */
  notConnected: "Sign-in is not connected yet.",
  /** The password was right, so saying the address is unverified reveals nothing new. */
  emailNotVerified: (email: Email): string => `Verify your email address to sign in. We sent a link to ${email}.`,
  registered: (email: Email): string =>
    `We sent a link to ${email}. Open it to finish creating your account. If you already have one, the email says how to sign in.`,
  verificationResent: (email: Email): string => `If ${email} still needs verifying, we sent a new link.`,
  passwordResetSent: (email: Email): string => `If an account exists for ${email}, we sent a link to reset its password.`,
  magicLinkSent: (email: Email): string => `If an account exists for ${email}, we sent a link to sign in.`,
  invalidCode: "That code is not right. Check your authenticator app and try again.",
  invalidBackupCode: "That backup code is not right, or it was used already.",
  challengeExpired: "That took too long. Sign in again.",
  linkExpired: "This link has expired or was used already. Ask for a new one.",
  inviteExpired: "This invitation has expired or was used already. Ask an admin to send a new one.",
  passwordReset: "Your password is changed. Sign in with the new one.",
  /** A provider answered with a page that is not a safe https one, so it is not followed. */
  providerUnavailable: "We could not start signing in with that provider. Try again, or sign in another way.",
  passkeyCancelled: "Passkey sign-in was cancelled. Try again, or sign in another way.",
  /** The passkey belongs to no account here, such as on a device where none was added. */
  passkeyNotLinked: "No passkey here is linked to an account yet. Sign in another way, then add one in your security settings.",
  /** The provider's account belongs to no account here. */
  providerNotLinked: "No account here is linked to that sign-in yet. Sign in with your email and a password first.",
  signedOut: "Your session has ended. Sign in again.",
  profileSaved: "Your profile is saved.",
  /** A new email address takes effect once it is verified. */
  emailChangeSent: (email: Email): string => `We sent a link to ${email}. Your email address changes when you open it.`,
  passwordChanged: "Your password is changed.",
  wrongCurrentPassword: "Your current password is incorrect.",
  wrongPassword: "That password is incorrect.",
  twoFactorReady: "Scan the QR code with your authenticator app, then enter the code it shows.",
  twoFactorEnabled: "Two-factor authentication is on. Keep your backup codes somewhere safe.",
  twoFactorDisabled: "Two-factor authentication is off.",
  backupCodesRegenerated: "You have new backup codes. The old ones no longer work.",
  passkeyAdded: "Passkey added.",
  passkeyAddCancelled: "Adding a passkey was cancelled.",
  passkeyRemoved: "Passkey removed.",
  signedOutHere: "You are signed out.",
  signedOutEverywhere: "You are signed out on every device.",
  accountDeleted: "Your account is deleted.",
};

/** What to say when the auth server cannot be reached: that sign-in is not connected yet, when that is the reason. */
export function unavailableMessage(error: AuthUnavailableError): string {
  return error instanceof AuthNotConnectedError ? AUTH_MESSAGES.notConnected : AUTH_MESSAGES.unavailable;
}
