import {
  type AcceptInviteInput,
  type BackupCodeInput,
  type BackupCodes,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type Email,
  type ForgotPasswordInput,
  type MagicLinkInput,
  type Passkey,
  type ProfileInput,
  type RegisterInput,
  RoleSchema,
  type Session,
  type SessionUser,
  type SignInInput,
  type TwoFactorCodeInput,
  type TwoFactorSetup,
} from "@repo/contracts";
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";

import {
  type AddPasskeyOutcome,
  AuthUnavailableError,
  type ChangePasswordOutcome,
  type ConfirmTwoFactorOutcome,
  type DeleteAccountOutcome,
  type DisableTwoFactorOutcome,
  type EmailSentOutcome,
  type InviteLookup,
  type LinkSignInOutcome,
  type PasskeySignInOutcome,
  type ProfileOutcome,
  type ProviderSignInOutcome,
  type ResetPasswordOutcome,
  type SignedIn,
  SignedOutError,
  type SignInOutcome,
  type TooManyAttempts,
  type TwoFactorOutcome,
  type TwoFactorRequired,
} from "../outcomes";
import type { AuthGateway } from "../ports/auth-gateway";
import type { SessionStore } from "../ports/session-store";
import {
  decodeMockToken,
  decodeMockValue,
  encodeMockValue,
  MAX_MOCK_PASSKEYS,
  type MockSessionRecord,
  MockSessionRecordSchema,
  type MockTokenPurpose,
} from "./mock-tokens";
import {
  DEMO_ACCOUNTS,
  DEMO_BACKUP_CODE,
  DEMO_EMAILS,
  DEMO_INVITE,
  DEMO_INVITE_TOKEN,
  DEMO_PASSWORD,
  DEMO_RETRY_AFTER_MS,
  DEMO_TWO_FACTOR_CODE,
} from "./scenarios";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** As long as the session cookie lives. */
const SESSION_LIFETIME_MS = 30 * DAY_MS;
/** How long an emailed link or a two-factor challenge stays valid. */
const LINK_LIFETIME_MS = HOUR_MS;
const INVITE_LIFETIME_MS = 7 * DAY_MS;
/** The secret the demo authenticator app is set up with. A well-known test value, not a real one. */
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const DEMO_BACKUP_CODES: BackupCodes = [
  DEMO_BACKUP_CODE,
  "EFGH-5678",
  "JKLM-9012",
  "NPQR-3456",
  "STUV-7890",
  "WXYZ-2345",
  "BCDF-6789",
  "GHJK-0123",
];
const HASH_OFFSET = 2_166_136_261;
const HASH_PRIME = 16_777_619;
const HEX = 16;

/** How the mock is set up. Only `sessionStore` is required. */
export interface MockAuthGatewayOptions {
  /** Where the session record is kept: a cookie on the web, secure storage on a phone. */
  readonly sessionStore: SessionStore;
  /** How long each command takes, so that pending states can be seen. 0, the default, for server renders and tests. */
  readonly latencyMs?: number;
  /** Waits `ms` milliseconds; a test passes a fake. */
  readonly wait?: (ms: number) => Promise<void>;
  /** The time in epoch milliseconds; a test passes a fixed one. */
  readonly now?: () => number;
}

/** Waits with a timer. Nothing needs cleaning up: the timer fires once and holds nothing. */
function waitWithTimer(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** A short ID that is the same for one email every time (FNV-1a), so a stateless mock gives one person one ID. */
function idFor(email: Email): string {
  let hash = HASH_OFFSET;
  for (let unit = 0; unit < email.length; unit += 1) {
    hash = Math.imul(hash ^ email.charCodeAt(unit), HASH_PRIME) >>> 0;
  }
  return `mock-user-${hash.toString(HEX)}`;
}

/** The part of an email address before `@`, as a name for an account a link creates. */
function nameFromEmail(email: Email): string {
  return email.slice(0, email.indexOf("@"));
}

/**
 * The account behind a link that proved someone owns `email`: a demo account if there is one, now verified, or else a
 * new account. A new account is what registering and then verifying makes; a magic link to a new address makes one
 * too, as many services do.
 */
function verifiedAccount(email: Email, name: string | undefined): SessionUser {
  const existing = DEMO_ACCOUNTS.get(email);
  if (existing !== undefined) return { ...existing, emailVerified: true };

  return {
    id: idFor(email),
    name: name ?? nameFromEmail(email),
    email,
    role: RoleSchema.enum.user,
    emailVerified: true,
    twoFactorEnabled: false,
  };
}

/**
 * The answer for the two demo emails that fail before anything else: too many tries, or (by throwing) no server.
 * `undefined` for every other email.
 */
function refusalFor(email: Email): TooManyAttempts | undefined {
  if (email === DEMO_EMAILS.offline) throw new AuthUnavailableError();
  return email === DEMO_EMAILS.rateLimited ? { kind: "tooManyAttempts", retryAfterMs: DEMO_RETRY_AFTER_MS } : undefined;
}

/**
 * Passkeys newest first, as a new list: the caller's stays as it was. It copies and then sorts in place (a statement),
 * not with `toSorted`, which Expo Go's Hermes lacks.
 */
export function newestFirst(passkeys: readonly Passkey[]): Passkey[] {
  const ordered = [...passkeys];
  ordered.sort((left, right) => right.createdAt - left.createdAt);
  return ordered;
}

/** A token for an emailed link or a two-factor challenge, valid for `LINK_LIFETIME_MS` from `now`. */
function linkToken(purpose: MockTokenPurpose, email: Email, now: number, name: string | undefined): string {
  return encodeMockValue({ purpose, email, ...(name === undefined ? {} : { name }), expiresAt: now + LINK_LIFETIME_MS });
}

/**
 * Creates the mock gateway. It keeps no state of its own: the session record lives in the store, and every link and
 * challenge carries its data in its token. A server render and the browser therefore see the same session, and a reload
 * loses nothing. See `scenarios.ts` for what each demo email does.
 */
export function createMockAuthGateway(options: MockAuthGatewayOptions): AuthGateway {
  const { sessionStore, latencyMs = 0, wait = waitWithTimer, now = Date.now } = options;

  /** Waits as long as a request to a server would, so that the screens show their pending states. */
  const respond = async (): Promise<void> => {
    if (latencyMs > 0) await wait(latencyMs);
  };

  /** The stored record, or `undefined` when there is none, it cannot be read, or its session has expired. */
  const readRecord = async (): Promise<MockSessionRecord | undefined> => {
    const stored = await sessionStore.read();
    const record = stored === null ? undefined : decodeMockValue(stored, MockSessionRecordSchema);
    return record !== undefined && record.session.expiresAt > now() ? record : undefined;
  };

  /** The stored record, for a command that needs someone signed in. */
  const requireRecord = async (): Promise<MockSessionRecord> => {
    const record = await readRecord();
    if (record === undefined) throw new SignedOutError();
    return record;
  };

  /** Keeps a record and gives back its session. */
  const save = async (record: MockSessionRecord): Promise<Session> => {
    await sessionStore.write(encodeMockValue(record));
    return record.session;
  };

  /** Starts a session for `user`, without passkeys. */
  const startSession = async (user: SessionUser): Promise<Session> =>
    save({ session: { user, expiresAt: now() + SESSION_LIFETIME_MS }, passkeys: [] });

  /** Signs `user` in, or asks for their second factor first. */
  const signInOrChallenge = async (user: SessionUser): Promise<SignedIn | TwoFactorRequired> => {
    if (user.twoFactorEnabled)
      return { kind: "twoFactorRequired", challenge: linkToken("twoFactor", user.email, now(), undefined) };
    return { kind: "signedIn", session: await startSession(user) };
  };

  /** Opens a link that proves someone owns an email address, and signs them in. */
  const openLink = async (token: string, purpose: MockTokenPurpose): Promise<LinkSignInOutcome> => {
    await respond();
    const decoded = decodeMockToken(token, purpose, now());
    if (decoded === undefined) return { kind: "expired" };
    return signInOrChallenge(verifiedAccount(decoded.email, decoded.name));
  };

  /** Answers a request to email someone: the same for an address with an account and one without. */
  const sendEmail = async (email: Email): Promise<EmailSentOutcome> => {
    await respond();
    return refusalFor(email) ?? { kind: "emailSent", email };
  };

  /** Finishes a two-factor sign-in when `isAccepted`, or refuses the code. */
  const finishTwoFactor = async (challenge: string, isAccepted: boolean): Promise<TwoFactorOutcome> => {
    await respond();
    const decoded = decodeMockToken(challenge, "twoFactor", now());
    const user = decoded === undefined ? undefined : DEMO_ACCOUNTS.get(decoded.email);
    if (user === undefined) return { kind: "expired" };
    if (!isAccepted) return { kind: "invalidCode" };
    return { kind: "signedIn", session: await startSession(user) };
  };

  /** Applies a change to the signed-in account's record and keeps it. */
  const updateRecord = async (change: (record: MockSessionRecord) => MockSessionRecord): Promise<MockSessionRecord> => {
    const next = change(await requireRecord());
    await save(next);
    return next;
  };

  /** Turns two-factor on or off in the signed-in account's session. */
  const setTwoFactor = async (isEnabled: boolean): Promise<Session> => {
    const { session } = await updateRecord((record) => ({
      ...record,
      session: { ...record.session, user: { ...record.session.user, twoFactorEnabled: isEnabled } },
    }));
    return session;
  };

  return {
    mode: "mock",

    /** The stored session, or `null`. A query: it changes nothing and does not wait. */
    getSession: async (): Promise<Session | null> => (await readRecord())?.session ?? null,

    /** The demo invitation for its token; every other token has expired. */
    getInvite: async (token: string): Promise<InviteLookup> => {
      if (token !== DEMO_INVITE_TOKEN) return { kind: "expired" };
      return {
        kind: "valid",
        invite: { ...DEMO_INVITE, role: RoleSchema.enum.admin, expiresAt: now() + INVITE_LIFETIME_MS },
      };
    },

    /** The signed-in account's passkeys, newest first. */
    listPasskeys: async (): Promise<Passkey[]> => newestFirst((await requireRecord()).passkeys),

    /** Checks the password and the scenario of the email. A wrong password and an unknown email answer alike. */
    signIn: async ({ email, password }: SignInInput): Promise<SignInOutcome> => {
      await respond();
      const refusal = refusalFor(email);
      if (refusal !== undefined) return refusal;

      const user = DEMO_ACCOUNTS.get(email);
      if (user === undefined || password !== DEMO_PASSWORD) return { kind: "invalidCredentials" };
      if (!user.emailVerified) return { kind: "emailNotVerified", email };
      return signInOrChallenge(user);
    },

    /** Accepts the demo authenticator code. */
    verifyTwoFactor: async (challenge: string, { code }: TwoFactorCodeInput): Promise<TwoFactorOutcome> =>
      finishTwoFactor(challenge, code === DEMO_TWO_FACTOR_CODE),

    /** Accepts the demo backup code. The mock cannot remember a used one, so it works every time. */
    redeemBackupCode: async (challenge: string, { code }: BackupCodeInput): Promise<TwoFactorOutcome> =>
      finishTwoFactor(challenge, code === DEMO_BACKUP_CODE),

    requestMagicLink: async ({ email }: MagicLinkInput): Promise<EmailSentOutcome> => sendEmail(email),

    signInWithMagicLink: async (token: string): Promise<LinkSignInOutcome> => openLink(token, "magicLink"),

    /** Signs in as the first demo account, as if its passkey had answered the browser's prompt. */
    signInWithPasskey: async (): Promise<PasskeySignInOutcome> => {
      await respond();
      return { kind: "signedIn", session: await startSession(verifiedAccount(DEMO_EMAILS.signsIn, undefined)) };
    },

    /** Signs in as the first demo account at once, where a real provider would redirect to its own page first. */
    signInWithProvider: async (): Promise<ProviderSignInOutcome> => {
      await respond();
      return { kind: "signedIn", session: await startSession(verifiedAccount(DEMO_EMAILS.signsIn, undefined)) };
    },

    /** Answers `emailSent` for every address that is not a refusal scenario, registered or not. */
    register: async ({ email }: RegisterInput): Promise<EmailSentOutcome> => sendEmail(email),

    verifyEmail: async (token: string): Promise<LinkSignInOutcome> => openLink(token, "verifyEmail"),

    resendVerification: async (email: Email): Promise<EmailSentOutcome> => sendEmail(email),

    /** Creates the invited admin's account and signs them in. */
    acceptInvite: async (token: string, { name }: AcceptInviteInput): Promise<LinkSignInOutcome> => {
      await respond();
      if (token !== DEMO_INVITE_TOKEN) return { kind: "expired" };
      const user = {
        ...verifiedAccount(DEMO_INVITE.email, name),
        role: RoleSchema.enum.admin,
      };
      return { kind: "signedIn", session: await startSession(user) };
    },

    requestPasswordReset: async ({ email }: ForgotPasswordInput): Promise<EmailSentOutcome> => sendEmail(email),

    /** Accepts any valid reset link. The mock keeps no passwords, so the demo password stays the same. */
    resetPassword: async (token: string): Promise<ResetPasswordOutcome> => {
      await respond();
      return decodeMockToken(token, "resetPassword", now()) === undefined ? { kind: "expired" } : { kind: "passwordReset" };
    },

    /** Changes the name at once; a new email address only once it is verified, which the mock never sees happen. */
    updateProfile: async ({ name, email }: ProfileInput): Promise<ProfileOutcome> => {
      await respond();
      const { session } = await updateRecord((record) => ({
        ...record,
        session: { ...record.session, user: { ...record.session.user, name } },
      }));
      return email === session.user.email ? { kind: "profileUpdated", session } : { kind: "verificationSent", email, session };
    },

    /** Checks the current password. The mock keeps no passwords, so the demo password stays the same. */
    changePassword: async ({ currentPassword }: ChangePasswordInput): Promise<ChangePasswordOutcome> => {
      await respond();
      await requireRecord();
      return currentPassword === DEMO_PASSWORD ? { kind: "passwordChanged" } : { kind: "invalidCredentials" };
    },

    /** The demo secret, for the signed-in account. */
    startTwoFactorSetup: async (): Promise<TwoFactorSetup> => {
      await respond();
      const { email } = (await requireRecord()).session.user;
      const label = encodeURIComponent(`${PROJECT_DISPLAY_NAME}:${email}`);
      const issuer = encodeURIComponent(PROJECT_DISPLAY_NAME);
      return { secret: DEMO_TOTP_SECRET, otpauthUri: `otpauth://totp/${label}?secret=${DEMO_TOTP_SECRET}&issuer=${issuer}` };
    },

    confirmTwoFactorSetup: async ({ code }: TwoFactorCodeInput): Promise<ConfirmTwoFactorOutcome> => {
      await respond();
      if (code !== DEMO_TWO_FACTOR_CODE) {
        await requireRecord();
        return { kind: "invalidCode" };
      }
      return { kind: "twoFactorEnabled", session: await setTwoFactor(true), backupCodes: DEMO_BACKUP_CODES };
    },

    disableTwoFactor: async ({ code }: TwoFactorCodeInput): Promise<DisableTwoFactorOutcome> => {
      await respond();
      if (code !== DEMO_TWO_FACTOR_CODE) {
        await requireRecord();
        return { kind: "invalidCode" };
      }
      return { kind: "twoFactorDisabled", session: await setTwoFactor(false) };
    },

    regenerateBackupCodes: async (): Promise<BackupCodes> => {
      await respond();
      await requireRecord();
      return DEMO_BACKUP_CODES;
    },

    /** Adds a passkey for this device. Past the limit, the oldest one makes room. */
    addPasskey: async (): Promise<AddPasskeyOutcome> => {
      await respond();
      const createdAt = now();
      const passkey: Passkey = { id: `mock-passkey-${createdAt.toString(HEX)}`, name: "Passkey on this device", createdAt };
      await updateRecord((record) => ({ ...record, passkeys: [passkey, ...record.passkeys].slice(0, MAX_MOCK_PASSKEYS) }));
      return { kind: "passkeyAdded", passkey };
    },

    removePasskey: async (id: string): Promise<void> => {
      await respond();
      await updateRecord((record) => ({ ...record, passkeys: record.passkeys.filter((passkey) => passkey.id !== id) }));
    },

    signOut: async (): Promise<void> => {
      await respond();
      await sessionStore.clear();
    },

    /** The mock has one session to end. */
    signOutEverywhere: async (): Promise<void> => {
      await respond();
      await requireRecord();
      await sessionStore.clear();
    },

    deleteAccount: async ({ password }: DeleteAccountInput): Promise<DeleteAccountOutcome> => {
      await respond();
      await requireRecord();
      if (password !== DEMO_PASSWORD) return { kind: "invalidCredentials" };
      await sessionStore.clear();
      return { kind: "accountDeleted" };
    },
  };
}

/**
 * The token a demo email would hold, for the demo note's "Open the link": the app puts it in the `token` search
 * parameter of its page for `purpose`. A real server sends a token by email only, which is why this lives in the mock.
 * `name` is the one given when registering, for a `verifyEmail` token.
 */
export function demoTokenFor(purpose: MockTokenPurpose, email: Email, now: number, name?: string): string {
  return linkToken(purpose, email, now, name);
}
