import {
  type AcceptInviteInput,
  type BackupCodes,
  type Email,
  EpochMsSchema,
  type ForgotPasswordInput,
  type MagicLinkInput,
  type Passkey,
  PasskeySchema,
  type ProfileInput,
  type RegisterInput,
  type Role,
  type Session,
  type SessionUser,
  SessionUserSchema,
  type SignInInput,
  type TwoFactorSetup,
} from "@repo/contracts";
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { z } from "zod";

import {
  type AddPasskeyOutcome,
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
  type TwoFactorOutcome,
  type TwoFactorRequired,
} from "../outcomes";
import type { AuthGateway } from "../ports/auth-gateway";
import type { SessionStore } from "../ports/session-store";

// The gateway of every app until #41 wires in the API's client. It talks to no server and holds no data of its own: it
// signs in whoever types an email address and a password, as that address, and keeps only what the person typed or
// changed, in the app's session store (a cookie on the web, secure storage on a phone). It never checks a password, a
// code or a link's token, because there is nothing to check them against, so it protects nothing; see ADR-0029.
//
// This device remembers one account: the last email address typed into a form that signs in or sends a sign-in link.
// The sign-ins that come with no address (a passkey, a provider, an emailed link, the two-factor page) use that
// account, or say there is none.

const DAY_MS = 86_400_000;
/** As long as the web session cookie lives. */
const SESSION_LIFETIME_MS = 30 * DAY_MS;
/** How long an invitation stays open, as the API's will. */
const INVITE_LIFETIME_MS = 7 * DAY_MS;
/** Passkeys kept per account: a cookie holds about 4 KB, and a real person rarely has more. */
const MAX_PASSKEYS = 10;
/** As long as a name may be (`NameSchema`). */
const NAME_MAX_LENGTH = 100;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const LETTERS_AND_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** 160 bits, as authenticator apps expect. */
const SECRET_LENGTH = 32;
const BACKUP_CODE_COUNT = 8;
const BACKUP_CODE_HALF = 4;
const ID_LENGTH = 16;
const CHALLENGE_LENGTH = 32;

/**
 * What the store holds: the account this device remembers, its passkeys newest first, and until when it is signed in
 * (`null` once signed out). It is read back through this schema, so anything else in the store counts as nothing.
 */
const LocalRecordSchema = z.object({
  account: SessionUserSchema,
  passkeys: z.array(PasskeySchema).max(MAX_PASSKEYS),
  signedInUntil: EpochMsSchema.nullable(),
});
type LocalRecord = z.infer<typeof LocalRecordSchema>;

/** How the local gateway is set up. */
export interface LocalAuthGatewayOptions {
  /** Where the record is kept: the app's cookie on the web, secure storage on a phone. */
  readonly sessionStore: SessionStore;
  /** The role every account gets: `admin` in the admin app, where everyone who signs in may use it. */
  readonly role: Role;
  /** The time in epoch milliseconds; a test passes a fixed one. */
  readonly now?: () => number;
  /**
   * A number from 0 up to 1, for the secret, the backup codes, the challenges and the IDs. `Math.random` unless given:
   * nothing it makes is a secret, since no code is checked.
   */
  readonly random?: () => number;
}

/** Reads the stored text as a record, or gives `undefined` for anything that is not one. */
function parseRecord(stored: string): LocalRecord | undefined {
  try {
    const result = LocalRecordSchema.safeParse(JSON.parse(stored));
    return result.success ? result.data : undefined;
  } catch {
    // `JSON.parse` throws on text that is not JSON: not a record, like any other.
    return undefined;
  }
}

/** The part of an address before `@`, as the name of an account nobody named, within the name's limit. */
function nameFromEmail(email: Email): string {
  return email.slice(0, email.indexOf("@")).slice(0, NAME_MAX_LENGTH);
}

/**
 * Creates the local gateway. It keeps its state in the store only, so a server render reading the request's cookie and
 * the browser see the same session, and a reload loses nothing.
 */
export function createLocalAuthGateway(options: LocalAuthGatewayOptions): AuthGateway {
  const { sessionStore, role, now = Date.now, random = Math.random } = options;

  /** `length` characters drawn from `alphabet`. */
  const randomText = (alphabet: string, length: number): string => {
    let text = "";
    for (let count = 0; count < length; count += 1) text += alphabet.charAt(Math.floor(random() * alphabet.length));
    return text;
  };

  /** A set of backup codes such as `K3QZ-81TA`, made now. */
  const newBackupCodes = (): BackupCodes =>
    Array.from(
      { length: BACKUP_CODE_COUNT },
      (): string => `${randomText(LETTERS_AND_DIGITS, BACKUP_CODE_HALF)}-${randomText(LETTERS_AND_DIGITS, BACKUP_CODE_HALF)}`,
    );

  /** The stored record, or `undefined` when there is none or it cannot be read. */
  const readRecord = async (): Promise<LocalRecord | undefined> => {
    const stored = await sessionStore.read();
    return stored === null ? undefined : parseRecord(stored);
  };

  /** The session of a record, while it is signed in and has not expired. */
  const sessionOf = (record: LocalRecord | undefined): Session | null => {
    if (record === undefined || record.signedInUntil === null || record.signedInUntil <= now()) return null;
    return { user: record.account, expiresAt: record.signedInUntil };
  };

  /** Keeps a record. */
  const save = async (record: LocalRecord): Promise<void> => {
    await sessionStore.write(JSON.stringify(record));
  };

  /** The record and the session of the signed-in account, for a command that needs one. */
  const requireSignedIn = async (): Promise<{ readonly record: LocalRecord; readonly session: Session }> => {
    const record = await readRecord();
    const session = sessionOf(record);
    if (session === null || record === undefined) throw new SignedOutError();
    return { record, session };
  };

  /**
   * The record of the account behind `email`: the remembered one when it is that address, or else a new account, signed
   * out, named `name` or after the address. Remembering another address forgets the last one on this device.
   */
  const remember = async (email: Email, name?: string): Promise<LocalRecord> => {
    const record = await readRecord();
    if (record?.account.email === email) return record;

    const account: SessionUser = {
      id: `local-${randomText(LETTERS_AND_DIGITS, ID_LENGTH).toLowerCase()}`,
      name: name ?? nameFromEmail(email),
      email,
      role,
      emailVerified: true,
      twoFactorEnabled: false,
    };
    const fresh: LocalRecord = { account, passkeys: [], signedInUntil: null };
    await save(fresh);
    return fresh;
  };

  /** Signs the record's account in now, and gives its session. */
  const startSession = async (record: LocalRecord): Promise<SignedIn> => {
    const expiresAt = now() + SESSION_LIFETIME_MS;
    await save({ ...record, signedInUntil: expiresAt });
    return { kind: "signedIn", session: { user: record.account, expiresAt } };
  };

  /** Signs the record's account in, or asks for its second factor first when it has that on. */
  const signInOrChallenge = async (record: LocalRecord): Promise<SignedIn | TwoFactorRequired> =>
    record.account.twoFactorEnabled
      ? { kind: "twoFactorRequired", challenge: randomText(LETTERS_AND_DIGITS, CHALLENGE_LENGTH) }
      : startSession(record);

  /** Opens a link: as the remembered account, as any token would, or as no link at all on a device that knows none. */
  const openLink = async (): Promise<LinkSignInOutcome> => {
    const record = await readRecord();
    return record === undefined ? { kind: "expired" } : signInOrChallenge(record);
  };

  /** Answers a request to email `email`, remembering the address the link would go to. */
  const sendLink = async (email: Email, name?: string): Promise<EmailSentOutcome> => {
    await remember(email, name);
    return { kind: "emailSent", email };
  };

  /** Finishes a two-factor sign-in with any code of the right shape, for the remembered account. */
  const finishTwoFactor = async (): Promise<TwoFactorOutcome> => {
    const record = await readRecord();
    return record === undefined ? { kind: "expired" } : startSession(record);
  };

  /** Changes the signed-in account and keeps it. */
  const changeAccount = async (change: (account: SessionUser) => SessionUser): Promise<Session> => {
    const { record, session } = await requireSignedIn();
    const account = change(record.account);
    await save({ ...record, account });
    return { ...session, user: account };
  };

  /** Signs out here and keeps the account, so a passkey or a provider can sign it in again. */
  const endSession = async (record: LocalRecord): Promise<void> => {
    await save({ ...record, signedInUntil: null });
  };

  return {
    /** The stored session, or `null`. A query: it changes nothing. */
    getSession: async (): Promise<Session | null> => sessionOf(await readRecord()),

    /** An invitation for the remembered address. The link names nobody who sent it, so neither does this. */
    getInvite: async (): Promise<InviteLookup> => {
      const record = await readRecord();
      if (record === undefined) return { kind: "expired" };
      return { kind: "valid", invite: { email: record.account.email, role, expiresAt: now() + INVITE_LIFETIME_MS } };
    },

    /** The signed-in account's passkeys, newest first, as they are kept. */
    listPasskeys: async (): Promise<Passkey[]> => (await requireSignedIn()).record.passkeys,

    /** Any password signs in as the address typed. */
    signIn: async ({ email }: SignInInput): Promise<SignedIn | TwoFactorRequired> => signInOrChallenge(await remember(email)),

    verifyTwoFactor: finishTwoFactor,
    redeemBackupCode: finishTwoFactor,

    /** Remembers the address the link would go to. */
    requestMagicLink: async ({ email }: MagicLinkInput): Promise<EmailSentOutcome> => sendLink(email),
    signInWithMagicLink: openLink,

    /** Signs in as the remembered account when it added a passkey here, and marks the newest one used. */
    signInWithPasskey: async (): Promise<PasskeySignInOutcome> => {
      const record = await readRecord();
      if (record === undefined || record.passkeys.length === 0) return { kind: "notLinked" };
      const usedAt = now();
      const passkeys = record.passkeys.map((passkey: Passkey, position: number): Passkey =>
        position === 0 ? { ...passkey, lastUsedAt: usedAt } : passkey,
      );
      return startSession({ ...record, passkeys });
    },

    /** Signs in as the remembered account, as if the provider had answered for it. */
    signInWithProvider: async (): Promise<ProviderSignInOutcome> => {
      const record = await readRecord();
      return record === undefined ? { kind: "notLinked" } : signInOrChallenge(record);
    },

    /** Remembers the name and address typed; signing in or opening the verification link then uses them. */
    register: async ({ email, name }: RegisterInput): Promise<EmailSentOutcome> => sendLink(email, name),
    verifyEmail: openLink,
    /** Remembers the address the link would go to. */
    resendVerification: async (email: Email): Promise<EmailSentOutcome> => sendLink(email),

    /** Signs the remembered address in with the name chosen, when the device knows one. */
    acceptInvite: async (_token: string, { name }: AcceptInviteInput): Promise<LinkSignInOutcome> => {
      const record = await readRecord();
      if (record === undefined) return { kind: "expired" };
      return startSession({ ...record, account: { ...record.account, name } });
    },

    /** The address is not remembered: a reset link signs nobody in. */
    requestPasswordReset: async ({ email }: ForgotPasswordInput): Promise<EmailSentOutcome> => ({ kind: "emailSent", email }),
    /** No password is kept, so there is nothing to change. */
    resetPassword: async (): Promise<ResetPasswordOutcome> => ({ kind: "passwordReset" }),

    /** Saves the name and the address at once: there is no email to verify the new one with. */
    updateProfile: async ({ name, email }: ProfileInput): Promise<ProfileOutcome> => ({
      kind: "profileUpdated",
      session: await changeAccount((account: SessionUser): SessionUser => ({ ...account, name, email })),
    }),

    /** No password is kept, so the current one is not checked and the new one is not stored. */
    changePassword: async (): Promise<ChangePasswordOutcome> => {
      await requireSignedIn();
      return { kind: "passwordChanged" };
    },

    /** A new secret, made now, for the signed-in account. */
    startTwoFactorSetup: async (): Promise<TwoFactorSetup> => {
      const { email } = (await requireSignedIn()).session.user;
      const secret = randomText(BASE32, SECRET_LENGTH);
      const label = encodeURIComponent(`${PROJECT_DISPLAY_NAME}:${email}`);
      const issuer = encodeURIComponent(PROJECT_DISPLAY_NAME);
      return { secret, otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}` };
    },

    /** Any code of the right shape turns it on; the backup codes are made now. */
    confirmTwoFactorSetup: async (): Promise<ConfirmTwoFactorOutcome> => ({
      kind: "twoFactorEnabled",
      session: await changeAccount((account: SessionUser): SessionUser => ({ ...account, twoFactorEnabled: true })),
      backupCodes: newBackupCodes(),
    }),

    /** Any code of the right shape turns it off. */
    disableTwoFactor: async (): Promise<DisableTwoFactorOutcome> => ({
      kind: "twoFactorDisabled",
      session: await changeAccount((account: SessionUser): SessionUser => ({ ...account, twoFactorEnabled: false })),
    }),

    /** New backup codes, made now. */
    regenerateBackupCodes: async (): Promise<BackupCodes> => {
      await requireSignedIn();
      return newBackupCodes();
    },

    /** Adds a passkey for this device, first in the list. Past the limit, the oldest one makes room. */
    addPasskey: async (): Promise<AddPasskeyOutcome> => {
      const { record } = await requireSignedIn();
      const passkey: Passkey = {
        id: `passkey-${randomText(LETTERS_AND_DIGITS, ID_LENGTH).toLowerCase()}`,
        name: "Passkey on this device",
        createdAt: now(),
      };
      await save({ ...record, passkeys: [passkey, ...record.passkeys].slice(0, MAX_PASSKEYS) });
      return { kind: "passkeyAdded", passkey };
    },

    /** Removes one of the signed-in account's passkeys. */
    removePasskey: async (id: string): Promise<void> => {
      const { record } = await requireSignedIn();
      await save({ ...record, passkeys: record.passkeys.filter((passkey: Passkey): boolean => passkey.id !== id) });
    },

    /** Signing out while signed out is still signed out. */
    signOut: async (): Promise<void> => {
      const record = await readRecord();
      if (record !== undefined) await endSession(record);
    },

    /** This device is the only place the account is signed in. */
    signOutEverywhere: async (): Promise<void> => endSession((await requireSignedIn()).record),

    /** No password is kept, so any is accepted; the device forgets the account. */
    deleteAccount: async (): Promise<DeleteAccountOutcome> => {
      await requireSignedIn();
      await sessionStore.clear();
      return { kind: "accountDeleted" };
    },
  };
}
