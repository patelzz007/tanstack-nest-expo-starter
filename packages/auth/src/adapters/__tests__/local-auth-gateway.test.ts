import {
  BackupCodesSchema,
  type Passkey,
  RoleSchema,
  type Session,
  SessionUserSchema,
  TwoFactorSetupSchema,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  type AuthGateway,
  createLocalAuthGateway,
  type LocalAuthGatewayOptions,
  type SessionStore,
  SignedOutError,
  signInWithPasskey,
  signInWithProvider,
} from "../../index";
import { createMemorySessionStore } from "../../testing";

const NOW = 1_800_000_000_000;
const DAY_MS = 86_400_000;
const PASSWORD = "Whatever-they-typed-1";
const EMAIL = "sam.lee@example.com";

/** A gateway over a fresh memory store, with a clock the test can move. */
function setUp(options: Partial<LocalAuthGatewayOptions> = {}): {
  gateway: AuthGateway;
  store: SessionStore;
  advance: (ms: number) => void;
} {
  let time = NOW;
  const store = options.sessionStore ?? createMemorySessionStore();
  const gateway = createLocalAuthGateway({ sessionStore: store, role: RoleSchema.enum.user, now: () => time, ...options });
  return {
    gateway,
    store,
    advance: (ms: number): void => {
      time += ms;
    },
  };
}

/** The session of an outcome that signed in; fails the test otherwise. */
function sessionOf(outcome: { readonly kind: string; readonly session?: Session }): Session {
  if (outcome.session === undefined) throw new Error(`Expected a session, got ${outcome.kind}`);
  return outcome.session;
}

/** Signs in as `email` with a password nobody chose in advance, and gives the session. */
async function signedIn(gateway: AuthGateway, email: string = EMAIL): Promise<Session> {
  return sessionOf(await gateway.signIn({ email, password: PASSWORD }));
}

/** The challenge of a sign-in that asks for a second factor; fails the test otherwise. */
async function challengeOf(gateway: AuthGateway, email: string = EMAIL): Promise<string> {
  const outcome = await gateway.signIn({ email, password: PASSWORD });
  if (outcome.kind !== "twoFactorRequired") throw new Error(`Expected a challenge, got ${outcome.kind}`);
  return outcome.challenge;
}

/** Turns two-factor on for whoever is signed in. */
async function turnOnTwoFactor(gateway: AuthGateway): Promise<void> {
  await gateway.startTwoFactorSetup();
  await gateway.confirmTwoFactorSetup({ code: "000000" });
}

/** The passkey an outcome added; fails the test otherwise. */
function passkeyOf(outcome: { readonly kind: string; readonly passkey?: Passkey }): Passkey {
  if (outcome.passkey === undefined) throw new Error(`Expected a passkey, got ${outcome.kind}`);
  return outcome.passkey;
}

describe("signing in with what the person typed", () => {
  it("signs in any email with any password, as that email, named after the part before the @", async () => {
    const { gateway } = setUp();

    const session = await signedIn(gateway);

    expect(SessionUserSchema.parse(session.user)).toEqual(session.user);
    expect(session.user).toMatchObject({
      name: "sam.lee",
      email: EMAIL,
      role: "user",
      emailVerified: true,
      twoFactorEnabled: false,
    });
    expect(session.expiresAt).toBe(NOW + 30 * DAY_MS);
    expect(await gateway.getSession()).toEqual(session);
  });

  it("gives each account the role of the app that built the gateway", async () => {
    const { gateway } = setUp({ role: RoleSchema.enum.admin });

    expect((await signedIn(gateway)).user.role).toBe("admin");
  });

  it("keeps a long address's name within the name's limit", async () => {
    const local = "a".repeat(64);
    const { gateway } = setUp();

    expect((await signedIn(gateway, `${local}@example.com`)).user.name).toBe(local);
    expect((await signedIn(gateway, `${"b".repeat(64)}.${"c".repeat(40)}@example.com`)).user.name).toHaveLength(100);
  });

  it("keeps the session in the store, so a new gateway over it, as on the server, sees it", async () => {
    const { gateway, store } = setUp();
    const session = await signedIn(gateway);

    const { gateway: again } = setUp({ sessionStore: store });

    expect(await again.getSession()).toEqual(session);
  });

  it("ends the session when it expires", async () => {
    const { gateway, advance } = setUp();
    await signedIn(gateway);

    advance(30 * DAY_MS);

    expect(await gateway.getSession()).toBeNull();
    await expect(gateway.listPasskeys()).rejects.toBeInstanceOf(SignedOutError);
  });

  it("reads nothing it did not write as a session", async () => {
    for (const stored of ["not json", "{}", JSON.stringify({ account: { email: EMAIL } }), "null"]) {
      const { gateway } = setUp({ sessionStore: createMemorySessionStore(stored) });

      expect(await gateway.getSession()).toBeNull();
    }
  });

  it("is the same account when the same email signs in again, and a new one for another email", async () => {
    const { gateway } = setUp();
    const first = await signedIn(gateway);
    await gateway.updateProfile({ name: "Sam Lee", email: EMAIL });
    await gateway.signOut();

    const again = await signedIn(gateway);
    expect(again.user).toEqual({ ...first.user, name: "Sam Lee" });

    const other = await signedIn(gateway, "kim@example.com");
    expect(other.user.id).not.toBe(first.user.id);
    expect(other.user.name).toBe("kim");
  });

  it("asks for a code when the account turned two-factor on, and takes any six digits or backup code", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await turnOnTwoFactor(gateway);
    await gateway.signOut();

    const challenge = await challengeOf(gateway);
    expect(await gateway.getSession()).toBeNull();

    const session = sessionOf(await gateway.verifyTwoFactor(challenge, { code: "482913" }));
    expect(session.user.twoFactorEnabled).toBe(true);

    await gateway.signOut();
    expect(sessionOf(await gateway.redeemBackupCode(await challengeOf(gateway), { code: "ZZZZ-9999" })).user.email).toBe(EMAIL);
  });

  it("makes each challenge at random", async () => {
    const { gateway } = setUp({ random: Math.random });
    await signedIn(gateway);
    await turnOnTwoFactor(gateway);
    await gateway.signOut();

    expect(await challengeOf(gateway)).not.toBe(await challengeOf(gateway));
  });

  it("sends a two-factor page opened with no account on this device back to sign in", async () => {
    const { gateway } = setUp();

    expect(await gateway.verifyTwoFactor("anything", { code: "123456" })).toEqual({ kind: "expired" });
    expect(await gateway.redeemBackupCode("anything", { code: "ABCD-1234" })).toEqual({ kind: "expired" });
  });
});

describe("signing in without typing an email", () => {
  it("signs a provider in as the account last used on this device", async () => {
    const { gateway } = setUp();
    const { user } = await signedIn(gateway);
    await gateway.signOut();

    expect(sessionOf(await gateway.signInWithProvider("google")).user).toEqual(user);
  });

  it("asks a provider for the account's second factor too", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await turnOnTwoFactor(gateway);
    await gateway.signOut();

    expect((await gateway.signInWithProvider("github")).kind).toBe("twoFactorRequired");
  });

  it("sends a provider to the email form when this device has no account yet", async () => {
    const { gateway } = setUp();

    expect(await gateway.signInWithProvider("apple")).toEqual({ kind: "notLinked" });
    expect(await signInWithProvider(gateway, "apple")).toEqual({
      kind: "error",
      message: "No account here is linked to that sign-in yet. Sign in with your email and a password first.",
    });
    expect(await gateway.getSession()).toBeNull();
  });

  it("signs a passkey in as the account that added it on this device, and marks it used", async () => {
    const { gateway, advance } = setUp();
    const { user } = await signedIn(gateway);
    const older = passkeyOf(await gateway.addPasskey());
    advance(1_000);
    const newer = passkeyOf(await gateway.addPasskey());
    await gateway.signOut();
    advance(1_000);

    expect(sessionOf(await gateway.signInWithPasskey()).user).toEqual(user);
    expect(await gateway.listPasskeys()).toEqual([{ ...newer, lastUsedAt: NOW + 2_000 }, older]);
  });

  it("sends a passkey to the email form when this device's account has none", async () => {
    const { gateway } = setUp();
    expect(await gateway.signInWithPasskey()).toEqual({ kind: "notLinked" });

    await signedIn(gateway);
    await gateway.signOut();

    expect(await gateway.signInWithPasskey()).toEqual({ kind: "notLinked" });
    expect(await signInWithPasskey(gateway)).toEqual({
      kind: "error",
      message: "No passkey here is linked to an account yet. Sign in another way, then add one in your security settings.",
    });
  });
});

describe("the emailed links", () => {
  it("answers that the email is on its way, for the address typed", async () => {
    const { gateway } = setUp();

    expect(await gateway.requestMagicLink({ email: EMAIL })).toEqual({ kind: "emailSent", email: EMAIL });
    expect(await gateway.resendVerification(EMAIL)).toEqual({ kind: "emailSent", email: EMAIL });
    expect(await gateway.requestPasswordReset({ email: EMAIL })).toEqual({ kind: "emailSent", email: EMAIL });
    expect(await gateway.register({ name: "Sam Lee", email: EMAIL, password: PASSWORD, acceptTerms: true })).toEqual({
      kind: "emailSent",
      email: EMAIL,
    });
    expect(await gateway.getSession()).toBeNull();
  });

  it("keeps the name given when registering, for the account's first sign-in", async () => {
    const { gateway } = setUp();
    await gateway.register({ name: "Sam Lee", email: EMAIL, password: PASSWORD, acceptTerms: true });

    expect((await signedIn(gateway)).user.name).toBe("Sam Lee");
  });

  it("opens any magic link or verification link as the address last typed on this device", async () => {
    const { gateway } = setUp();
    await gateway.requestMagicLink({ email: EMAIL });

    expect(sessionOf(await gateway.signInWithMagicLink("any-token")).user.email).toBe(EMAIL);

    await gateway.signOut();
    await gateway.resendVerification("kim@example.com");
    expect(sessionOf(await gateway.verifyEmail("another-token")).user.email).toBe("kim@example.com");
  });

  it("asks for the second factor before a link signs in an account that has it on", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await turnOnTwoFactor(gateway);
    await gateway.signOut();

    expect((await gateway.signInWithMagicLink("any-token")).kind).toBe("twoFactorRequired");
  });

  it("finds no account behind a link opened on a device where nobody typed an email", async () => {
    const { gateway } = setUp();

    expect(await gateway.signInWithMagicLink("any-token")).toEqual({ kind: "expired" });
    expect(await gateway.verifyEmail("any-token")).toEqual({ kind: "expired" });
  });

  it("does not remember the address of a reset link, which signs nobody in", async () => {
    const { gateway } = setUp();
    await gateway.requestPasswordReset({ email: EMAIL });

    expect(await gateway.signInWithMagicLink("any-token")).toEqual({ kind: "expired" });
  });

  it("saves a new password from any reset link", async () => {
    const { gateway } = setUp();

    expect(await gateway.resetPassword("any-token", { password: PASSWORD, confirmPassword: PASSWORD })).toEqual({
      kind: "passwordReset",
    });
  });

  it("ends the session when a link starts a new account, as asking for one for another address does", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);

    await gateway.requestMagicLink({ email: "kim@example.com" });

    expect(await gateway.getSession()).toBeNull();
  });
});

describe("an invitation to the admin app", () => {
  it("is for the address last used on this device, says nobody sent it, and lasts a week", async () => {
    const { gateway } = setUp({ role: RoleSchema.enum.admin });
    await gateway.requestMagicLink({ email: EMAIL });

    expect(await gateway.getInvite("any-token")).toEqual({
      kind: "valid",
      invite: { email: EMAIL, role: "admin", expiresAt: NOW + 7 * DAY_MS },
    });
  });

  it("signs the invited person in with the name they chose", async () => {
    const { gateway } = setUp({ role: RoleSchema.enum.admin });
    await gateway.requestMagicLink({ email: EMAIL });

    const session = sessionOf(
      await gateway.acceptInvite("any-token", { name: "Sam Lee", password: PASSWORD, confirmPassword: PASSWORD }),
    );

    expect(session.user).toMatchObject({ name: "Sam Lee", email: EMAIL, role: "admin" });
  });

  it("cannot be opened on a device that knows no address", async () => {
    const { gateway } = setUp({ role: RoleSchema.enum.admin });

    expect(await gateway.getInvite("any-token")).toEqual({ kind: "expired" });
    expect(await gateway.acceptInvite("any-token", { name: "Sam", password: PASSWORD, confirmPassword: PASSWORD })).toEqual({
      kind: "expired",
    });
  });
});

describe("the account", () => {
  it("saves a new name and a new email address at once", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);

    const outcome = await gateway.updateProfile({ name: "Sam Lee", email: "sam@example.org" });

    expect(outcome).toEqual({ kind: "profileUpdated", session: await gateway.getSession() });
    expect(sessionOf(outcome).user).toMatchObject({ name: "Sam Lee", email: "sam@example.org" });
  });

  it("changes the password whatever the current one was typed as", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);

    expect(await gateway.changePassword({ currentPassword: "anything", password: PASSWORD, confirmPassword: PASSWORD })).toEqual({
      kind: "passwordChanged",
    });
  });

  it("makes a new secret and new backup codes at random each time", async () => {
    let seed = 0;
    const { gateway } = setUp({
      random: (): number => {
        seed = (seed + 0.37) % 1;
        return seed;
      },
    });
    await signedIn(gateway);

    const first = await gateway.startTwoFactorSetup();
    const second = await gateway.startTwoFactorSetup();
    expect(TwoFactorSetupSchema.parse(first)).toEqual(first);
    expect(first.secret).toMatch(/^[A-Z2-7]{32}$/u);
    expect(first.otpauthUri).toBe(
      `otpauth://totp/TanStack%20Nest%20Expo%20Starter%3Asam.lee%40example.com?secret=${first.secret}&issuer=TanStack%20Nest%20Expo%20Starter`,
    );
    expect(second.secret).not.toBe(first.secret);

    const enabled = await gateway.confirmTwoFactorSetup({ code: "000000" });
    if (enabled.kind !== "twoFactorEnabled") throw new Error(`Expected two-factor on, got ${enabled.kind}`);
    expect(BackupCodesSchema.parse(enabled.backupCodes)).toHaveLength(8);
    expect(new Set(enabled.backupCodes).size).toBe(8);
    expect(enabled.session.user.twoFactorEnabled).toBe(true);
    expect(await gateway.regenerateBackupCodes()).not.toEqual(enabled.backupCodes);
  });

  it("turns two-factor off with any code", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await turnOnTwoFactor(gateway);

    const outcome = await gateway.disableTwoFactor({ code: "111111" });

    expect(sessionOf(outcome).user.twoFactorEnabled).toBe(false);
    expect((await gateway.getSession())?.user.twoFactorEnabled).toBe(false);
  });

  it("starts with no passkeys, and adds and removes them, newest first", async () => {
    const { gateway, advance } = setUp({ random: Math.random });
    await signedIn(gateway);
    expect(await gateway.listPasskeys()).toEqual([]);

    const first = passkeyOf(await gateway.addPasskey());
    advance(1_000);
    const second = passkeyOf(await gateway.addPasskey());

    expect(first).toEqual({ id: first.id, name: "Passkey on this device", createdAt: NOW });
    expect(second.id).not.toBe(first.id);
    expect(await gateway.listPasskeys()).toEqual([second, first]);

    await gateway.removePasskey(second.id);
    expect(await gateway.listPasskeys()).toEqual([first]);
  });

  it("keeps at most ten passkeys, dropping the oldest", async () => {
    const { gateway, advance } = setUp();
    await signedIn(gateway);
    const added: Passkey[] = [];
    for (let count = 0; count < 11; count += 1) {
      added.unshift(passkeyOf(await gateway.addPasskey()));
      advance(1);
    }

    expect(await gateway.listPasskeys()).toEqual(added.slice(0, 10));
  });

  it("forgets another account's passkeys when a new email signs in", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await gateway.addPasskey();
    await gateway.signOut();

    await signedIn(gateway, "kim@example.com");

    expect(await gateway.listPasskeys()).toEqual([]);
  });

  it("signs out here, and everywhere, which is only here", async () => {
    const { gateway } = setUp();
    await expect(gateway.signOut()).resolves.toBeUndefined();
    await signedIn(gateway);
    await gateway.signOut();
    expect(await gateway.getSession()).toBeNull();
    await expect(gateway.signOut()).resolves.toBeUndefined();

    await signedIn(gateway);
    await gateway.signOutEverywhere();
    expect(await gateway.getSession()).toBeNull();
  });

  it("deletes the account whatever password is typed, and forgets it on this device", async () => {
    const { gateway, store } = setUp();
    await signedIn(gateway);

    expect(await gateway.deleteAccount({ password: "anything" })).toEqual({ kind: "accountDeleted" });
    expect(await store.read()).toBeNull();
    expect(await gateway.signInWithProvider("google")).toEqual({ kind: "notLinked" });
  });

  it("refuses every account command without a session", async () => {
    const { gateway } = setUp();
    const commands = [
      gateway.listPasskeys(),
      gateway.updateProfile({ name: "Sam", email: EMAIL }),
      gateway.changePassword({ currentPassword: "x", password: PASSWORD, confirmPassword: PASSWORD }),
      gateway.startTwoFactorSetup(),
      gateway.confirmTwoFactorSetup({ code: "000000" }),
      gateway.disableTwoFactor({ code: "000000" }),
      gateway.regenerateBackupCodes(),
      gateway.addPasskey(),
      gateway.removePasskey("passkey"),
      gateway.signOutEverywhere(),
      gateway.deleteAccount({ password: "x" }),
    ];

    const signedOut = await Promise.all(
      commands.map(async (command): Promise<boolean> =>
        command.then(
          (): boolean => false,
          (error: Error): boolean => error instanceof SignedOutError,
        ),
      ),
    );

    expect(signedOut).toEqual(commands.map((): boolean => true));
  });

  it("refuses an account command once the session has been signed out, though the device remembers the account", async () => {
    const { gateway } = setUp();
    await signedIn(gateway);
    await gateway.signOut();

    await expect(gateway.addPasskey()).rejects.toBeInstanceOf(SignedOutError);
  });
});

describe("its defaults", () => {
  it("takes the time from the clock and chance from Math.random", async () => {
    const before = Date.now();
    const gateway = createLocalAuthGateway({ sessionStore: createMemorySessionStore(), role: RoleSchema.enum.user });

    const session = await signedIn(gateway);

    expect(session.expiresAt).toBeGreaterThanOrEqual(before + 30 * DAY_MS);
    expect((await gateway.startTwoFactorSetup()).secret).toMatch(/^[A-Z2-7]{32}$/u);
  });
});
