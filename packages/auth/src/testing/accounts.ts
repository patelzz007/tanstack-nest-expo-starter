import { type Email, RoleSchema, type SessionUser } from "@repo/contracts";

// The fake's accounts and what each one does. Fixed emails stand in for the cases a real server produces, so that a
// test can reach every state of every screen. None of this is a real credential, and no app ships it.

/** The one password of every test account. */
export const TEST_PASSWORD = "Fake-gateway-passphrase-9";
/** The code the fake's authenticator app shows. */
export const TEST_TWO_FACTOR_CODE = "123456";
/** A backup code every test account accepts. */
export const TEST_BACKUP_CODE = "ABCD-1234";
/** A valid invitation to the admin app. */
export const TEST_INVITE_TOKEN = "fake.invite";
/** An invitation, or any link, that has expired. */
export const TEST_EXPIRED_TOKEN = "fake.expired";

const MINUTE_MS = 60_000;
/** How long `limited@example.com` has to wait. */
export const TEST_RETRY_AFTER_MS = 15 * MINUTE_MS;

/** The fixed emails, by what they do. */
export const TEST_EMAILS = {
  /** Signs in. */
  signsIn: "alex@example.com",
  /** Asks for a two-factor code. */
  twoFactor: "twofactor@example.com",
  /** An admin, with two-factor on. */
  admin: "admin@example.com",
  /** Has not verified the email address. */
  unverified: "unverified@example.com",
  /** Has tried too often. */
  rateLimited: "limited@example.com",
  /** Behaves as if the server cannot be reached. */
  offline: "offline@example.com",
} satisfies Record<string, Email>;

/** The accounts that exist, by email. Every other address has no account. */
export const TEST_ACCOUNTS: ReadonlyMap<Email, SessionUser> = new Map([
  [
    TEST_EMAILS.signsIn,
    {
      id: "fake-user-alex",
      name: "Alex Morgan",
      email: TEST_EMAILS.signsIn,
      role: RoleSchema.enum.user,
      emailVerified: true,
      twoFactorEnabled: false,
    },
  ],
  [
    TEST_EMAILS.twoFactor,
    {
      id: "fake-user-jordan",
      name: "Jordan Lee",
      email: TEST_EMAILS.twoFactor,
      role: RoleSchema.enum.user,
      emailVerified: true,
      twoFactorEnabled: true,
    },
  ],
  [
    TEST_EMAILS.admin,
    {
      id: "fake-user-riley",
      name: "Riley Chen",
      email: TEST_EMAILS.admin,
      role: RoleSchema.enum.admin,
      emailVerified: true,
      twoFactorEnabled: true,
    },
  ],
  [
    TEST_EMAILS.unverified,
    {
      id: "fake-user-casey",
      name: "Casey Park",
      email: TEST_EMAILS.unverified,
      role: RoleSchema.enum.user,
      emailVerified: false,
      twoFactorEnabled: false,
    },
  ],
]);

/** The email the test invitation was sent to, and who sent it. */
export const TEST_INVITE = { email: "new.admin@example.com", invitedBy: "Riley Chen" } satisfies {
  email: Email;
  invitedBy: string;
};
