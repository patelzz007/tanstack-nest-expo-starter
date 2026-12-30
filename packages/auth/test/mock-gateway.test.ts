import type { Session } from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { type AuthGateway, AuthUnavailableError, SignedOutError } from "../src/index";
import {
  createMemorySessionStore,
  createMockAuthGateway,
  DEMO_BACKUP_CODE,
  DEMO_EMAILS,
  DEMO_EXPIRED_TOKEN,
  DEMO_INVITE,
  DEMO_INVITE_TOKEN,
  DEMO_PASSWORD,
  DEMO_RETRY_AFTER_MS,
  DEMO_TWO_FACTOR_CODE,
  demoTokenFor,
} from "../src/mock/index";
import { encodeMockValue } from "../src/mock/mock-tokens";

const NOW = 1_800_000_000_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** A gateway over a fresh memory store, with a clock the test can move. */
function setUp(initial: string | null = null): {
  gateway: AuthGateway;
  store: ReturnType<typeof createMemorySessionStore>;
  advance: (ms: number) => void;
} {
  let time = NOW;
  const store = createMemorySessionStore(initial);
  const gateway = createMockAuthGateway({ sessionStore: store, now: () => time });
  return {
    gateway,
    store,
    advance: (ms: number): void => {
      time += ms;
    },
  };
}

/** Signs in as `email` with the demo password and gives the outcome. */
async function signInAs(gateway: AuthGateway, email: string): ReturnType<AuthGateway["signIn"]> {
  return gateway.signIn({ email, password: DEMO_PASSWORD });
}

/** The challenge of a sign-in that needs a second factor; fails the test otherwise. */
async function challengeFor(gateway: AuthGateway, email: string): Promise<string> {
  const outcome = await signInAs(gateway, email);
  if (outcome.kind !== "twoFactorRequired") throw new Error(`Expected a challenge, got ${outcome.kind}`);
  return outcome.challenge;
}

/** The session of an outcome that signed in; fails the test otherwise. */
function sessionOf(outcome: { kind: string; session?: Session }): Session {
  if (outcome.session === undefined) throw new Error(`Expected a session, got ${outcome.kind}`);
  return outcome.session;
}

describe("the mock's session", () => {
  it("is mock mode, and signed out at first", async () => {
    const { gateway } = setUp();

    expect(gateway.mode).toBe("mock");
    expect(await gateway.getSession()).toBeNull();
  });

  it("signs in alex, keeps the session for 30 days, then forgets it", async () => {
    const { gateway, advance } = setUp();

    const session = sessionOf(await signInAs(gateway, DEMO_EMAILS.signsIn));

    expect(session).toEqual({
      user: {
        id: "mock-user-alex",
        name: "Alex Morgan",
        email: "alex@example.com",
        role: "user",
        emailVerified: true,
        twoFactorEnabled: false,
      },
      expiresAt: NOW + 30 * DAY_MS,
    });
    expect(await gateway.getSession()).toEqual(session);

    advance(30 * DAY_MS);
    expect(await gateway.getSession()).toBeNull();
  });

  it.each([
    ["a value that is not the mock's", "not-a-session"],
    ["a tampered value", "mock.!!!"],
    ["a record of the wrong shape", encodeMockValue({ purpose: "magicLink", email: "alex@example.com", expiresAt: NOW * 2 })],
  ])("reads %s as signed out", async (_case, stored) => {
    const { gateway } = setUp(stored);

    expect(await gateway.getSession()).toBeNull();
  });

  it("signs out, and signing out again is still signed out", async () => {
    const { gateway, store } = setUp();
    await signInAs(gateway, DEMO_EMAILS.signsIn);

    await gateway.signOut();
    await gateway.signOut();

    expect(await store.read()).toBeNull();
  });
});

describe("signing in with a password", () => {
  it.each([
    ["a wrong password", DEMO_EMAILS.signsIn, "Wrong-password-123!"],
    ["an email without an account", "nobody@example.com", DEMO_PASSWORD],
  ])("answers %s the same: invalid credentials", async (_case, email, password) => {
    const { gateway } = setUp();

    expect(await gateway.signIn({ email, password })).toEqual({ kind: "invalidCredentials" });
    expect(await gateway.getSession()).toBeNull();
  });

  it("says an unverified address must be verified first", async () => {
    const { gateway } = setUp();

    expect(await signInAs(gateway, DEMO_EMAILS.unverified)).toEqual({ kind: "emailNotVerified", email: DEMO_EMAILS.unverified });
  });

  it("makes limited@ wait 15 minutes, whatever the password", async () => {
    const { gateway } = setUp();

    expect(await gateway.signIn({ email: DEMO_EMAILS.rateLimited, password: "x" })).toEqual({
      kind: "tooManyAttempts",
      retryAfterMs: DEMO_RETRY_AFTER_MS,
    });
    expect(DEMO_RETRY_AFTER_MS).toBe(15 * 60_000);
  });

  it("throws for offline@, as if the server could not be reached", async () => {
    const { gateway } = setUp();

    await expect(signInAs(gateway, DEMO_EMAILS.offline)).rejects.toBeInstanceOf(AuthUnavailableError);
  });

  it("signs in with a passkey and with each provider as alex", async () => {
    const { gateway } = setUp();

    expect(sessionOf(await gateway.signInWithPasskey()).user.email).toBe(DEMO_EMAILS.signsIn);
    expect(sessionOf(await gateway.signInWithProvider("github")).user.email).toBe(DEMO_EMAILS.signsIn);
  });
});

describe("two-factor", () => {
  it("asks twofactor@ for a code, and signs in with the demo code", async () => {
    const { gateway } = setUp();
    const challenge = await challengeFor(gateway, DEMO_EMAILS.twoFactor);

    expect(challenge.startsWith("mock.")).toBe(true);
    expect(await gateway.getSession()).toBeNull();

    const session = sessionOf(await gateway.verifyTwoFactor(challenge, { code: DEMO_TWO_FACTOR_CODE }));
    expect(session.user).toMatchObject({ email: DEMO_EMAILS.twoFactor, twoFactorEnabled: true });
    expect(await gateway.getSession()).toEqual(session);
  });

  it("refuses a wrong code and keeps the challenge open", async () => {
    const { gateway } = setUp();
    const challenge = await challengeFor(gateway, DEMO_EMAILS.twoFactor);

    expect(await gateway.verifyTwoFactor(challenge, { code: "000000" })).toEqual({ kind: "invalidCode" });
    expect(await gateway.verifyTwoFactor(challenge, { code: DEMO_TWO_FACTOR_CODE })).toMatchObject({ kind: "signedIn" });
  });

  it("accepts the demo backup code, and refuses another", async () => {
    const { gateway } = setUp();
    const challenge = await challengeFor(gateway, DEMO_EMAILS.twoFactor);

    expect(await gateway.redeemBackupCode(challenge, { code: "ZZZZ-9999" })).toEqual({ kind: "invalidCode" });
    expect(await gateway.redeemBackupCode(challenge, { code: DEMO_BACKUP_CODE })).toMatchObject({ kind: "signedIn" });
  });

  it("signs admin@ in as an admin after the code", async () => {
    const { gateway } = setUp();
    const challenge = await challengeFor(gateway, DEMO_EMAILS.admin);

    expect(sessionOf(await gateway.verifyTwoFactor(challenge, { code: DEMO_TWO_FACTOR_CODE })).user.role).toBe("admin");
  });

  it("lets a challenge expire after an hour", async () => {
    const { gateway, advance } = setUp();
    const challenge = await challengeFor(gateway, DEMO_EMAILS.twoFactor);

    advance(HOUR_MS);
    expect(await gateway.verifyTwoFactor(challenge, { code: DEMO_TWO_FACTOR_CODE })).toEqual({ kind: "expired" });
  });

  it.each([
    ["a token for something else", demoTokenFor("magicLink", DEMO_EMAILS.twoFactor, NOW)],
    ["a challenge for an address without an account", demoTokenFor("twoFactor", "nobody@example.com", NOW)],
    ["the expired demo token", DEMO_EXPIRED_TOKEN],
  ])("treats %s as expired", async (_case, challenge) => {
    const { gateway } = setUp();

    expect(await gateway.verifyTwoFactor(challenge, { code: DEMO_TWO_FACTOR_CODE })).toEqual({ kind: "expired" });
  });
});

describe("requests that send an email", () => {
  const requests: Array<[string, (gateway: AuthGateway, email: string) => ReturnType<AuthGateway["register"]>]> = [
    ["register", (gateway, email) => gateway.register({ name: "Sam", email, password: DEMO_PASSWORD, acceptTerms: true })],
    ["forgot password", (gateway, email) => gateway.requestPasswordReset({ email })],
    ["magic link", (gateway, email) => gateway.requestMagicLink({ email })],
    ["resend verification", (gateway, email) => gateway.resendVerification(email)],
  ];

  it.each(requests)("%s answers the same for an address with an account and one without", async (_name, send) => {
    const { gateway } = setUp();

    expect(await send(gateway, DEMO_EMAILS.signsIn)).toEqual({ kind: "emailSent", email: DEMO_EMAILS.signsIn });
    expect(await send(gateway, "new@example.com")).toEqual({ kind: "emailSent", email: "new@example.com" });
  });

  it.each(requests)("%s makes limited@ wait, and fails for offline@", async (_name, send) => {
    const { gateway } = setUp();

    expect(await send(gateway, DEMO_EMAILS.rateLimited)).toMatchObject({ kind: "tooManyAttempts" });
    await expect(send(gateway, DEMO_EMAILS.offline)).rejects.toBeInstanceOf(AuthUnavailableError);
  });
});

describe("links", () => {
  it("a magic link signs alex in, and asks twofactor@ for a code", async () => {
    const { gateway } = setUp();

    expect(sessionOf(await gateway.signInWithMagicLink(demoTokenFor("magicLink", DEMO_EMAILS.signsIn, NOW))).user.id).toBe(
      "mock-user-alex",
    );
    expect(await gateway.signInWithMagicLink(demoTokenFor("magicLink", DEMO_EMAILS.twoFactor, NOW))).toMatchObject({
      kind: "twoFactorRequired",
    });
  });

  it("a magic link to a new address makes an account named after it, with the same ID each time", async () => {
    const { gateway } = setUp();
    const token = demoTokenFor("magicLink", "sam.taylor@example.com", NOW);

    const first = sessionOf(await gateway.signInWithMagicLink(token)).user;
    const second = sessionOf(await gateway.signInWithMagicLink(token)).user;

    expect(first).toMatchObject({ name: "sam.taylor", email: "sam.taylor@example.com", role: "user", emailVerified: true });
    expect(first.id).toMatch(/^mock-user-[0-9a-f]+$/u);
    expect(second.id).toBe(first.id);
  });

  it("verifying an email keeps the name given when registering, and verifies unverified@", async () => {
    const { gateway } = setUp();

    const registered = await gateway.verifyEmail(demoTokenFor("verifyEmail", "sam@example.com", NOW, "Sam Taylor"));
    expect(sessionOf(registered).user).toMatchObject({ name: "Sam Taylor", emailVerified: true });

    const unverified = await gateway.verifyEmail(demoTokenFor("verifyEmail", DEMO_EMAILS.unverified, NOW));
    expect(sessionOf(unverified).user).toMatchObject({ name: "Casey Park", emailVerified: true });
  });

  it("a link expires after an hour, and one for another purpose is refused", async () => {
    const { gateway, advance } = setUp();
    const token = demoTokenFor("verifyEmail", DEMO_EMAILS.signsIn, NOW);

    expect(await gateway.signInWithMagicLink(token)).toEqual({ kind: "expired" });
    advance(HOUR_MS);
    expect(await gateway.verifyEmail(token)).toEqual({ kind: "expired" });
  });

  it("a reset link resets once valid, and is expired otherwise", async () => {
    const { gateway } = setUp();
    const input = { password: DEMO_PASSWORD, confirmPassword: DEMO_PASSWORD };

    expect(await gateway.resetPassword(demoTokenFor("resetPassword", DEMO_EMAILS.signsIn, NOW), input)).toEqual({
      kind: "passwordReset",
    });
    expect(await gateway.resetPassword(DEMO_EXPIRED_TOKEN, input)).toEqual({ kind: "expired" });
  });
});

describe("invitations", () => {
  it("shows the demo invitation, valid for 7 days", async () => {
    const { gateway } = setUp();

    expect(await gateway.getInvite(DEMO_INVITE_TOKEN)).toEqual({
      kind: "valid",
      invite: { email: DEMO_INVITE.email, invitedBy: DEMO_INVITE.invitedBy, role: "admin", expiresAt: NOW + 7 * DAY_MS },
    });
    expect(await gateway.getInvite(DEMO_EXPIRED_TOKEN)).toEqual({ kind: "expired" });
  });

  it("accepting it signs the new admin in under the name they chose", async () => {
    const { gateway } = setUp();
    const input = { name: "Morgan Diaz", password: DEMO_PASSWORD, confirmPassword: DEMO_PASSWORD };

    expect(sessionOf(await gateway.acceptInvite(DEMO_INVITE_TOKEN, input)).user).toMatchObject({
      name: "Morgan Diaz",
      email: DEMO_INVITE.email,
      role: "admin",
    });
    expect(await gateway.acceptInvite(DEMO_EXPIRED_TOKEN, input)).toEqual({ kind: "expired" });
  });
});

describe("the account", () => {
  /** A gateway signed in as alex. */
  async function signedIn(): Promise<ReturnType<typeof setUp>> {
    const setup = setUp();
    await signInAs(setup.gateway, DEMO_EMAILS.signsIn);
    return setup;
  }

  it.each<[string, (gateway: AuthGateway) => Promise<void>]>([
    ["list passkeys", async (gateway) => void (await gateway.listPasskeys())],
    ["update the profile", async (gateway) => void (await gateway.updateProfile({ name: "A", email: "a@example.com" }))],
    [
      "change the password",
      async (gateway) => void (await gateway.changePassword({ currentPassword: "x", password: "y", confirmPassword: "y" })),
    ],
    ["start two-factor", async (gateway) => void (await gateway.startTwoFactorSetup())],
    ["confirm two-factor", async (gateway) => void (await gateway.confirmTwoFactorSetup({ code: "000000" }))],
    ["turn two-factor off", async (gateway) => void (await gateway.disableTwoFactor({ code: "000000" }))],
    ["regenerate backup codes", async (gateway) => void (await gateway.regenerateBackupCodes())],
    ["add a passkey", async (gateway) => void (await gateway.addPasskey())],
    ["remove a passkey", (gateway) => gateway.removePasskey("pk")],
    ["sign out everywhere", (gateway) => gateway.signOutEverywhere()],
    ["delete the account", async (gateway) => void (await gateway.deleteAccount({ password: DEMO_PASSWORD }))],
  ])("cannot %s without a session", async (_name, command) => {
    const { gateway } = setUp();

    await expect(command(gateway)).rejects.toBeInstanceOf(SignedOutError);
  });

  it("changes the name at once, and keeps it in the session", async () => {
    const { gateway } = await signedIn();

    const outcome = await gateway.updateProfile({ name: "Alex M.", email: DEMO_EMAILS.signsIn });

    expect(outcome).toMatchObject({ kind: "profileUpdated" });
    expect((await gateway.getSession())?.user.name).toBe("Alex M.");
  });

  it("keeps the old email until the new one is verified", async () => {
    const { gateway } = await signedIn();

    const outcome = await gateway.updateProfile({ name: "Alex Morgan", email: "alex.new@example.com" });

    expect(outcome).toMatchObject({ kind: "verificationSent", email: "alex.new@example.com" });
    expect(sessionOf(outcome).user.email).toBe(DEMO_EMAILS.signsIn);
  });

  it("changes the password only with the current one", async () => {
    const { gateway } = await signedIn();
    const next = { password: "Another-horse-battery-8", confirmPassword: "Another-horse-battery-8" };

    expect(await gateway.changePassword({ ...next, currentPassword: DEMO_PASSWORD })).toEqual({ kind: "passwordChanged" });
    expect(await gateway.changePassword({ ...next, currentPassword: "wrong" })).toEqual({ kind: "invalidCredentials" });
  });

  it("sets two-factor up with a code, shows backup codes, and turns it off with a code", async () => {
    const { gateway } = await signedIn();

    const setup = await gateway.startTwoFactorSetup();
    expect(setup.secret).toBe("JBSWY3DPEHPK3PXP");
    expect(setup.otpauthUri).toBe(
      "otpauth://totp/TanStack%20Nest%20Expo%20Starter%3Aalex%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=TanStack%20Nest%20Expo%20Starter",
    );

    expect(await gateway.confirmTwoFactorSetup({ code: "000000" })).toEqual({ kind: "invalidCode" });
    const enabled = await gateway.confirmTwoFactorSetup({ code: DEMO_TWO_FACTOR_CODE });
    if (enabled.kind !== "twoFactorEnabled") throw new Error(enabled.kind);
    expect(enabled.session.user.twoFactorEnabled).toBe(true);
    expect(enabled.backupCodes).toContain(DEMO_BACKUP_CODE);
    expect((await gateway.getSession())?.user.twoFactorEnabled).toBe(true);
    expect(await gateway.regenerateBackupCodes()).toEqual(enabled.backupCodes);

    expect(await gateway.disableTwoFactor({ code: "000000" })).toEqual({ kind: "invalidCode" });
    expect(sessionOf(await gateway.disableTwoFactor({ code: DEMO_TWO_FACTOR_CODE })).user.twoFactorEnabled).toBe(false);
  });

  it("adds passkeys newest first, keeps at most ten, and removes one", async () => {
    const { gateway, advance } = await signedIn();

    const first = await gateway.addPasskey();
    if (first.kind !== "passkeyAdded") throw new Error(first.kind);
    for (let added = 1; added < 11; added += 1) {
      advance(1);
      await gateway.addPasskey();
    }

    const passkeys = await gateway.listPasskeys();
    expect(passkeys).toHaveLength(10);
    expect(passkeys.map(({ createdAt }) => createdAt)).toEqual(Array.from({ length: 10 }, (_, index) => NOW + 10 - index));
    expect(passkeys).not.toContainEqual(first.passkey);

    const [newest] = passkeys;
    if (newest === undefined) throw new Error("No passkey");
    await gateway.removePasskey(newest.id);
    expect(await gateway.listPasskeys()).toHaveLength(9);
  });

  it("signs out everywhere", async () => {
    const { gateway } = await signedIn();

    await gateway.signOutEverywhere();

    expect(await gateway.getSession()).toBeNull();
  });

  it("deletes the account only with the password, and signs out", async () => {
    const { gateway } = await signedIn();

    expect(await gateway.deleteAccount({ password: "wrong" })).toEqual({ kind: "invalidCredentials" });
    expect(await gateway.getSession()).not.toBeNull();
    expect(await gateway.deleteAccount({ password: DEMO_PASSWORD })).toEqual({ kind: "accountDeleted" });
    expect(await gateway.getSession()).toBeNull();
  });
});

describe("latency", () => {
  it("waits before each command, never before a query", async () => {
    const wait = vi.fn(async (): Promise<void> => {});
    const gateway = createMockAuthGateway({ sessionStore: createMemorySessionStore(), latencyMs: 400, wait, now: () => NOW });

    await gateway.getSession();
    await gateway.getInvite(DEMO_INVITE_TOKEN);
    expect(wait).not.toHaveBeenCalled();

    await signInAs(gateway, DEMO_EMAILS.signsIn);
    expect(wait).toHaveBeenCalledWith(400);
  });

  it("waits with a real timer and reads the real clock when given neither", async () => {
    const gateway = createMockAuthGateway({ sessionStore: createMemorySessionStore(), latencyMs: 1 });

    const session = sessionOf(await signInAs(gateway, DEMO_EMAILS.signsIn));

    expect(session.expiresAt).toBeGreaterThan(Date.now());
  });
});
