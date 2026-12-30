import { type Email, RoleSchema, type SessionUser } from "@repo/contracts";

// The demo accounts and what each one does. Fixed emails stand in for the cases a real server produces, so every state
// of every screen can be reached by hand and in a test. None of this is a real credential.

/** The one password of every demo account. */
export const DEMO_PASSWORD = "Correct-horse-battery-7";
/** The code the demo authenticator app shows. */
export const DEMO_TWO_FACTOR_CODE = "123456";
/** A backup code every demo account accepts. */
export const DEMO_BACKUP_CODE = "ABCD-1234";
/** A valid invitation to the admin app. */
export const DEMO_INVITE_TOKEN = "mock.invite";
/** An invitation, or any link, that has expired. */
export const DEMO_EXPIRED_TOKEN = "mock.expired";

const MINUTE_MS = 60_000;
/** How long `limited@example.com` has to wait. */
export const DEMO_RETRY_AFTER_MS = 15 * MINUTE_MS;

/** The fixed emails, by what they do. */
export const DEMO_EMAILS = {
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
export const DEMO_ACCOUNTS: ReadonlyMap<Email, SessionUser> = new Map([
  [
    DEMO_EMAILS.signsIn,
    {
      id: "mock-user-alex",
      name: "Alex Morgan",
      email: DEMO_EMAILS.signsIn,
      role: RoleSchema.enum.user,
      emailVerified: true,
      twoFactorEnabled: false,
    },
  ],
  [
    DEMO_EMAILS.twoFactor,
    {
      id: "mock-user-jordan",
      name: "Jordan Lee",
      email: DEMO_EMAILS.twoFactor,
      role: RoleSchema.enum.user,
      emailVerified: true,
      twoFactorEnabled: true,
    },
  ],
  [
    DEMO_EMAILS.admin,
    {
      id: "mock-user-riley",
      name: "Riley Chen",
      email: DEMO_EMAILS.admin,
      role: RoleSchema.enum.admin,
      emailVerified: true,
      twoFactorEnabled: true,
    },
  ],
  [
    DEMO_EMAILS.unverified,
    {
      id: "mock-user-casey",
      name: "Casey Park",
      email: DEMO_EMAILS.unverified,
      role: RoleSchema.enum.user,
      emailVerified: false,
      twoFactorEnabled: false,
    },
  ],
]);

/** The email the demo invitation was sent to, and who sent it. */
export const DEMO_INVITE = { email: "new.admin@example.com", invitedBy: "Riley Chen" } satisfies {
  email: Email;
  invitedBy: string;
};

/** One line of the demo note under a form: what to type, and what happens. */
export interface DemoScenario {
  readonly email: Email;
  readonly result: string;
}

/** The scenarios, for the note the screens show while the mock is in use. */
export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  { email: DEMO_EMAILS.signsIn, result: "Signs in" },
  {
    email: DEMO_EMAILS.twoFactor,
    result: `Asks for a two-factor code: ${DEMO_TWO_FACTOR_CODE}, or backup code ${DEMO_BACKUP_CODE}`,
  },
  { email: DEMO_EMAILS.admin, result: "An admin, with two-factor on" },
  { email: DEMO_EMAILS.unverified, result: "Has not verified the email address" },
  { email: DEMO_EMAILS.rateLimited, result: "Has tried too many times" },
  { email: DEMO_EMAILS.offline, result: "Cannot reach the server" },
];
