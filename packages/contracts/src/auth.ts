import { z } from "zod";

import { EpochMsSchema } from "./todos.js";

// What signing in, signing up and the account screens send and receive. The API's auth endpoints are #33; until then the
// screens are not connected, and the tests' fake in `@repo/auth/testing` answers with these shapes. The forms validate
// with the same schemas the API will, so a rule cannot differ between a screen and the server, and the messages below are
// the ones a person reads beside a field.

/** RFC 5321 limits a forward path to 256 octets, two of which are the angle brackets around the address. */
export const EMAIL_MAX_LENGTH = 254;
/** Long enough to resist guessing without composition tricks (NIST SP 800-63B asks for at least 15 without MFA). */
export const PASSWORD_MIN_LENGTH = 15;
/** Room for a long passphrase, while bounding the work of hashing what a stranger sends. */
export const PASSWORD_MAX_LENGTH = 128;
const NAME_MAX_LENGTH = 100;
const USER_ID_MAX_LENGTH = 64;
/** Tokens arrive in links; a URL longer than this is not one the API issued. */
const TOKEN_MAX_LENGTH = 2048;
const RETURN_TO_MAX_LENGTH = 2048;
const PASSKEY_NAME_MAX_LENGTH = 64;
const BACKUP_CODES_MAX = 16;

/** Counts what a person sees as characters, so an emoji or an accented letter is one, as it is when typed. */
function characterCount(value: string): number {
  return [...value].length;
}

/** Whether a password fits within the maximum, counted in characters rather than UTF-16 units. */
function isWithinMaximum(password: string): boolean {
  return characterCount(password) <= PASSWORD_MAX_LENGTH;
}

/** An email address as a person types it: spaces around it and capitals do not make it another address. */
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter your email address" })
  .max(EMAIL_MAX_LENGTH, { error: `Email address must be at most ${EMAIL_MAX_LENGTH} characters` })
  .pipe(z.email({ error: "Enter an email address such as name@example.com" }));
export type Email = z.infer<typeof EmailSchema>;

/** The checks a new password must pass, each shown as a line under the field while it is typed. */
export const PasswordRuleIdSchema = z.enum(["length", "case", "number", "symbol"]);
export type PasswordRuleId = z.infer<typeof PasswordRuleIdSchema>;

/** One check of a new password: its line in the checklist, the message when it fails, and the test itself. */
export interface PasswordRule {
  readonly id: PasswordRuleId;
  /** The checklist line, which reads as a requirement whether it is met or not. */
  readonly label: string;
  /** What to do about it, shown beside the field when the form is sent without it. */
  readonly error: string;
  readonly test: (password: string) => boolean;
}

const LOWER_CASE_LETTER = /\p{Ll}/u;
const UPPER_CASE_LETTER = /\p{Lu}/u;
const DIGIT = /\p{Nd}/u;
/** Neither a letter, a number nor white space, in any script: a space is not a symbol. */
const SYMBOL = /[^\p{L}\p{N}\s]/u;

/** In the order of the checklist. Letters and digits count in every script, not only in English. */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: PasswordRuleIdSchema.enum.length,
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    error: `Use at least ${PASSWORD_MIN_LENGTH} characters`,
    test: (password: string): boolean => characterCount(password) >= PASSWORD_MIN_LENGTH,
  },
  {
    id: PasswordRuleIdSchema.enum.case,
    label: "Upper and lower case letters",
    error: "Use both upper and lower case letters",
    test: (password: string): boolean => LOWER_CASE_LETTER.test(password) && UPPER_CASE_LETTER.test(password),
  },
  {
    id: PasswordRuleIdSchema.enum.number,
    label: "A number",
    error: "Add a number",
    test: (password: string): boolean => DIGIT.test(password),
  },
  {
    id: PasswordRuleIdSchema.enum.symbol,
    label: "A symbol",
    error: "Add a symbol, such as ! or #",
    test: (password: string): boolean => SYMBOL.test(password),
  },
];

/** One line of the checklist for the password typed so far. */
export interface PasswordCheck {
  readonly id: PasswordRuleId;
  readonly label: string;
  readonly isMet: boolean;
}

/** Runs every rule over a password, in the checklist's order, for the strength meter and its checklist. */
export function checkPassword(password: string): PasswordCheck[] {
  return PASSWORD_RULES.map(({ id, label, test }): PasswordCheck => ({ id, label, isMet: test(password) }));
}

const MAXIMUM_ERROR = `Use at most ${PASSWORD_MAX_LENGTH} characters`;

/**
 * A new password: every rule in `PASSWORD_RULES`, and at most `PASSWORD_MAX_LENGTH` characters. Built from the rules, so
 * the checklist and the validation cannot disagree. Each failed rule is its own issue, so a form can list them all.
 */
export const PasswordSchema = PASSWORD_RULES.reduce(
  (schema, rule) => schema.refine(rule.test, { error: rule.error }),
  z.string().refine(isWithinMaximum, { error: MAXIMUM_ERROR }),
);

/**
 * A password someone already has, as sent to sign in or to confirm who they are. It is not held to today's rules,
 * because an older account may predate them, and saying which rule it breaks would help a guesser.
 */
export const CurrentPasswordSchema = z
  .string()
  .min(1, { error: "Enter your password" })
  .refine(isWithinMaximum, { error: MAXIMUM_ERROR });

/** A person's name as they want it shown. */
export const NameSchema = z
  .string()
  .trim()
  .min(1, { error: "Enter your name" })
  .max(NAME_MAX_LENGTH, { error: `Name must be at most ${NAME_MAX_LENGTH} characters` });

/** What an account may do. Finer permissions come later; until then an admin is anyone with the `admin` role. */
export const RoleSchema = z.enum(["user", "admin"]);
export type Role = z.infer<typeof RoleSchema>;

/** The services someone can sign in with, in the order their buttons appear. */
export const AuthProviderSchema = z.enum(["google", "apple", "microsoft", "github", "facebook", "x"]);
export type AuthProvider = z.infer<typeof AuthProviderSchema>;

/** The API decides the format of an ID; a client only passes it back. */
export const UserIdSchema = z.string().min(1).max(USER_ID_MAX_LENGTH);

/** The person a session belongs to, as the screens need them. */
export const SessionUserSchema = z.object({
  id: UserIdSchema,
  name: NameSchema,
  email: EmailSchema,
  role: RoleSchema,
  emailVerified: z.boolean(),
  twoFactorEnabled: z.boolean(),
});
export type SessionUser = z.infer<typeof SessionUserSchema>;

/** A signed-in session. */
export const SessionSchema = z.object({
  user: SessionUserSchema,
  /** When it stops being valid, in epoch milliseconds. */
  expiresAt: EpochMsSchema,
});
export type Session = z.infer<typeof SessionSchema>;

/** A one-time token from an emailed link: password reset, email verification, magic link or invitation. */
export const AuthTokenSchema = z.string().trim().min(1).max(TOKEN_MAX_LENGTH);

/** A passkey registered to the account. */
export const PasskeySchema = z.object({
  id: z.string().min(1).max(USER_ID_MAX_LENGTH),
  /** The device or password manager that holds it, as the browser reported it or the person named it. */
  name: z.string().trim().min(1).max(PASSKEY_NAME_MAX_LENGTH),
  createdAt: EpochMsSchema,
  /** Absent until it is first used to sign in. */
  lastUsedAt: EpochMsSchema.optional(),
});
export type Passkey = z.infer<typeof PasskeySchema>;

/** An invitation to the admin app, as the accept screen shows it. */
export const InviteSchema = z.object({
  email: EmailSchema,
  role: RoleSchema,
  /** The name of the admin who sent it, when the link says; the accept screen then names them. */
  invitedBy: NameSchema.optional(),
  expiresAt: EpochMsSchema,
});
export type Invite = z.infer<typeof InviteSchema>;

/** One backup code: two groups of four letters or digits, as printed. */
const BACKUP_CODE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** A backup code as typed: capitals and spaces around it do not matter. */
export const BackupCodeValueSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(BACKUP_CODE, { error: "Enter a backup code such as ABCD-1234" });

/** What turning on two-factor authentication starts with: the secret for the authenticator app. */
export const TwoFactorSetupSchema = z.object({
  secret: z.string().min(1).max(TOKEN_MAX_LENGTH),
  /** The `otpauth://` URI that the QR code holds. */
  otpauthUri: z.string().min(1).max(TOKEN_MAX_LENGTH),
});
export type TwoFactorSetup = z.infer<typeof TwoFactorSetupSchema>;

/** One-time codes that sign in when the authenticator app is not at hand. Each works once. */
export const BackupCodesSchema = z.array(BackupCodeValueSchema).min(1).max(BACKUP_CODES_MAX);
export type BackupCodes = z.infer<typeof BackupCodesSchema>;

/** Removes every space, so that a code pasted as "123 456" is read as typed. */
function withoutSpaces(value: string): string {
  return value.replaceAll(/\s/gu, "");
}

const SIX_DIGITS = /^\d{6}$/;

/** A code from an authenticator app. */
export const OneTimeCodeSchema = z.string().overwrite(withoutSpaces).regex(SIX_DIGITS, { error: "Enter the 6-digit code" });

/** Two passwords typed twice must match; the issue is on the second field, where the person looks. */
function passwordsMatch({ password, confirmPassword }: { password: string; confirmPassword: string }): boolean {
  return password === confirmPassword;
}

const MISMATCH = { path: ["confirmPassword"], error: "The passwords do not match" };

// The forms. Each is what a person types on one screen; a token from a link travels beside it, not inside it.

export const SignInSchema = z.strictObject({ email: EmailSchema, password: CurrentPasswordSchema });
export type SignInInput = z.infer<typeof SignInSchema>;

export const RegisterSchema = z.strictObject({
  name: NameSchema,
  email: EmailSchema,
  password: PasswordSchema,
  acceptTerms: z.literal(true, { error: "Accept the terms and privacy policy to continue" }),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const ForgotPasswordSchema = z.strictObject({ email: EmailSchema });
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;

export const ResetPasswordSchema = z
  .strictObject({ password: PasswordSchema, confirmPassword: z.string() })
  .refine(passwordsMatch, MISMATCH);
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;

export const TwoFactorCodeSchema = z.strictObject({ code: OneTimeCodeSchema });
export type TwoFactorCodeInput = z.infer<typeof TwoFactorCodeSchema>;

export const BackupCodeSchema = z.strictObject({ code: BackupCodeValueSchema });
export type BackupCodeInput = z.infer<typeof BackupCodeSchema>;

export const MagicLinkSchema = z.strictObject({ email: EmailSchema });
export type MagicLinkInput = z.infer<typeof MagicLinkSchema>;

/** The invited email is fixed by the invitation, so only the name and a password are asked for. */
export const AcceptInviteSchema = z
  .strictObject({ name: NameSchema, password: PasswordSchema, confirmPassword: z.string() })
  .refine(passwordsMatch, MISMATCH);
export type AcceptInviteInput = z.infer<typeof AcceptInviteSchema>;

/** A changed email takes effect only after the new address is verified. */
export const ProfileSchema = z.strictObject({ name: NameSchema, email: EmailSchema });
export type ProfileInput = z.infer<typeof ProfileSchema>;

export const ChangePasswordSchema = z
  .strictObject({ currentPassword: CurrentPasswordSchema, password: PasswordSchema, confirmPassword: z.string() })
  .refine(passwordsMatch, MISMATCH)
  .refine(({ currentPassword, password }): boolean => currentPassword !== password, {
    path: ["password"],
    error: "Choose a password other than your current one",
  });
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

/** Deleting an account asks for the password again, so a session left open is not enough. */
export const DeleteAccountSchema = z.strictObject({ password: CurrentPasswordSchema });
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;

/** The sign-in pages, which a person must not be sent back to. Paths are compared without regard to case. */
const AUTH_SECTION = /^\/auth(?:[/?#]|$)/iu;
/** Control characters, which a URL parser drops (so `/\t/x` becomes `//x`), and backslashes, which it reads as `/`. */
const UNSAFE_CHARACTER = /[\p{Cc}\\]/u;

/** Whether a path, read as it is, stays on this site and outside the sign-in pages. */
function isSafePath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !UNSAFE_CHARACTER.test(path) && !AUTH_SECTION.test(path);
}

/** Decodes percent escapes, or gives `undefined` for a malformed one, which no page of the site produces. */
function decodedOrUndefined(path: string): string | undefined {
  try {
    return decodeURIComponent(path);
  } catch {
    return undefined;
  }
}

/**
 * Whether a value is a path on this site that is safe to send someone to after they sign in. A `returnTo` arrives in a
 * URL that anyone can write, so anything that could lead off the site is refused: a second leading slash (`//host` is
 * another site), a scheme, and the characters a browser rewrites into one of those. The sign-in pages are refused too,
 * or signing in could loop back to them. The value is checked as written and once decoded, because a router may decode
 * `%2F` or `%61` before it navigates.
 */
function isSafeReturnTo(value: string): boolean {
  const decoded = decodedOrUndefined(value);
  return decoded !== undefined && isSafePath(value) && isSafePath(decoded);
}

/** Where to send someone after they sign in: a path on the same site, with its query and hash if any. */
export const ReturnToSchema = z
  .string()
  .max(RETURN_TO_MAX_LENGTH)
  .refine(isSafeReturnTo, { error: "Only a page on this site can be returned to" });
