import type { BackupCodes, Email, Invite, Passkey, Session } from "@repo/contracts";

// What the gateway answers. An expected result, such as a wrong password or an expired link, is one variant of a union
// tagged by `kind`, so a caller's `switch` has to handle each. Only what nobody can act on in the form throws: the
// server cannot be reached (`AuthUnavailableError`), or the session ended while a signed-in screen was open
// (`SignedOutError`).

/** Signed in: the session to keep. */
export interface SignedIn {
  readonly kind: "signedIn";
  readonly session: Session;
}

/** The password was right, and a code from the authenticator app is needed too. `challenge` carries the attempt on. */
export interface TwoFactorRequired {
  readonly kind: "twoFactorRequired";
  readonly challenge: string;
}

/** The account exists and the password is right, but the email address has not been verified yet. */
export interface EmailNotVerified {
  readonly kind: "emailNotVerified";
  readonly email: Email;
}

/** The email or the password is wrong. Which one is never said, so that nobody can learn who has an account. */
export interface InvalidCredentials {
  readonly kind: "invalidCredentials";
}

/** Too many tries in a short time. */
export interface TooManyAttempts {
  readonly kind: "tooManyAttempts";
  /** How long until the next try may succeed. */
  readonly retryAfterMs: number;
}

/** The link or the challenge is no longer valid: expired, used already, or never issued. */
export interface Expired {
  readonly kind: "expired";
}

/** The person closed the browser's or the phone's prompt. */
export interface Cancelled {
  readonly kind: "cancelled";
}

/**
 * The passkey, or the provider's account, belongs to no account here: it was never added, or was removed. The person
 * signs in with an email address first.
 */
export interface NotLinked {
  readonly kind: "notLinked";
}

/** A wrong or expired code from the authenticator app, or an unknown backup code. */
export interface InvalidCode {
  readonly kind: "invalidCode";
}

/** An email was sent, or would have been if the account existed: the answer is the same either way. */
export interface EmailSent {
  readonly kind: "emailSent";
  readonly email: Email;
}

export type SignInOutcome = SignedIn | TwoFactorRequired | EmailNotVerified | InvalidCredentials | TooManyAttempts;

/**
 * A provider such as Google signs in elsewhere first: the browser goes to `url` and comes back signed in. The app follows
 * it only when it is an https page (`signInWithProvider` checks).
 */
export type ProviderSignInOutcome = SignInOutcome | { readonly kind: "redirect"; readonly url: string } | NotLinked;

/** A passkey signs in on its own: it is already a second factor, and only a verified account can register one. */
export type PasskeySignInOutcome = SignedIn | Cancelled | NotLinked;

/** The answer to a code or a backup code on the two-factor step. */
export type TwoFactorOutcome = SignedIn | InvalidCode | Expired | TooManyAttempts;

/** Registering, asking for a reset link, a magic link or a new verification email. */
export type EmailSentOutcome = EmailSent | TooManyAttempts;

/** Opening a link that signs in: a magic link, an email verification or an accepted invitation. */
export type LinkSignInOutcome = SignedIn | TwoFactorRequired | Expired;

export type ResetPasswordOutcome = { readonly kind: "passwordReset" } | Expired;

/** An invitation to the admin app, looked up by the token in its link. */
export type InviteLookup = { readonly kind: "valid"; readonly invite: Invite } | Expired;

/** A changed email takes effect once the new address is verified, so the session keeps the old one until then. */
export type ProfileOutcome =
  | { readonly kind: "profileUpdated"; readonly session: Session }
  | { readonly kind: "verificationSent"; readonly email: Email; readonly session: Session };

export type ChangePasswordOutcome = { readonly kind: "passwordChanged" } | InvalidCredentials;

/** Two-factor is on once a first code from the app proves it was set up; the backup codes are shown once, then. */
export type ConfirmTwoFactorOutcome =
  | { readonly kind: "twoFactorEnabled"; readonly session: Session; readonly backupCodes: BackupCodes }
  | InvalidCode;

/** Turning two-factor off asks for a current code, so that a session left open is not enough. */
export type DisableTwoFactorOutcome = { readonly kind: "twoFactorDisabled"; readonly session: Session } | InvalidCode;

export type AddPasskeyOutcome = { readonly kind: "passkeyAdded"; readonly passkey: Passkey } | Cancelled;

export type DeleteAccountOutcome = { readonly kind: "accountDeleted" } | InvalidCredentials;

/**
 * The auth server could not be reached or failed. Nothing the person typed is wrong, so the form keeps it and offers to
 * try again. An adapter translates its own transport errors into this one, keeping the cause.
 */
export class AuthUnavailableError extends Error {
  public override readonly name: string = "AuthUnavailableError";

  /** `cause` is the transport's own error, kept for logs; it is never shown. */
  public constructor(options?: ErrorOptions) {
    super("The sign-in service could not be reached", options);
  }
}

/**
 * No auth server is wired in yet: the app runs on the unconnected gateway until #41. It is an `AuthUnavailableError`,
 * so whatever handles a server that cannot be reached handles this too, and the screens say that sign-in is not
 * connected yet.
 */
export class AuthNotConnectedError extends AuthUnavailableError {
  public override readonly name: string = "AuthNotConnectedError";
  public override readonly message: string = "No sign-in service is connected";
}

/**
 * A command that needs a session found none: it expired, or the person signed out in another tab. The screen sends them
 * to sign in and back again.
 */
export class SignedOutError extends Error {
  public override readonly name = "SignedOutError";

  /** Carries no detail: there is nothing more to say than that the session is gone. */
  public constructor() {
    super("The session has ended");
  }
}
