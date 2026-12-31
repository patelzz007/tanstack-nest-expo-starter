import type { Session } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  acceptInvite,
  AUTH_MESSAGES,
  type AuthGateway,
  AuthUnavailableError,
  type LinkSignInOutcome,
  type PasskeySignInOutcome,
  type ProviderSignInOutcome,
  redeemBackupCode,
  register,
  requestMagicLink,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signIn,
  signInWithMagicLink,
  signInWithPasskey,
  signInWithProvider,
  stepOrUnavailable,
  type TwoFactorOutcome,
  verifyEmail,
  verifyTwoFactor,
} from "../../index";
import {
  createMemorySessionStore,
  createFakeAuthGateway,
  TEST_BACKUP_CODE,
  TEST_EMAILS,
  TEST_EXPIRED_TOKEN,
  TEST_INVITE_TOKEN,
  TEST_PASSWORD,
  TEST_TWO_FACTOR_CODE,
  testTokenFor,
} from "../../testing/index";

const NOW = 1_800_000_000_000;

/** The fake over a memory store, at a fixed time. */
function fake(): AuthGateway {
  return createFakeAuthGateway({ sessionStore: createMemorySessionStore(), now: () => NOW });
}

const session: Session = {
  user: { id: "u", name: "Alex", email: "alex@example.com", role: "user", emailVerified: true, twoFactorEnabled: false },
  expiresAt: NOW + 1,
};

/** A provider sign-in that fails as an unreachable server does. */
async function unreachable(): Promise<ProviderSignInOutcome> {
  throw new AuthUnavailableError();
}

/** The challenge for a two-factor account, from the fake. */
async function challengeFrom(gateway: AuthGateway): Promise<string> {
  const step = await signIn(gateway, { email: TEST_EMAILS.twoFactor, password: TEST_PASSWORD });
  if (step.kind !== "twoFactor") throw new Error(step.kind);
  return step.challenge;
}

describe("signIn", () => {
  it("goes on with the session", async () => {
    expect(await signIn(fake(), { email: TEST_EMAILS.signsIn, password: TEST_PASSWORD })).toMatchObject({ kind: "go" });
  });

  it("asks for a code", async () => {
    expect(await signIn(fake(), { email: TEST_EMAILS.twoFactor, password: TEST_PASSWORD })).toMatchObject({
      kind: "twoFactor",
    });
  });

  it("sends an unverified address to verify it", async () => {
    expect(await signIn(fake(), { email: TEST_EMAILS.unverified, password: TEST_PASSWORD })).toEqual({
      kind: "verifyEmail",
      email: TEST_EMAILS.unverified,
      message: "Verify your email address to sign in. We sent a link to unverified@example.com.",
    });
  });

  it.each([
    ["a wrong password", TEST_EMAILS.signsIn, "wrong"],
    ["an unknown email", "nobody@example.com", TEST_PASSWORD],
  ])("gives %s the one message that reveals nothing", async (_case, email, password) => {
    expect(await signIn(fake(), { email, password })).toEqual({ kind: "error", message: "Email or password is incorrect." });
  });

  it("says how long to wait after too many tries", async () => {
    expect(await signIn(fake(), { email: TEST_EMAILS.rateLimited, password: "x" })).toEqual({
      kind: "error",
      message: "Too many attempts. Try again in 15 minutes.",
    });
  });

  it("keeps the form when the server cannot be reached", async () => {
    expect(await signIn(fake(), { email: TEST_EMAILS.offline, password: "x" })).toEqual({
      kind: "error",
      message: "We could not reach the server. Check your connection and try again.",
    });
  });
});

describe("stepOrUnavailable", () => {
  it("lets any other exception through, as a bug", async () => {
    const bug = new TypeError("bug");
    await expect(
      stepOrUnavailable(async () => {
        throw bug;
      }),
    ).rejects.toBe(bug);
  });
});

describe("two-factor", () => {
  it("goes on with the right code or backup code", async () => {
    const gateway = fake();
    expect(await verifyTwoFactor(gateway, await challengeFrom(gateway), { code: TEST_TWO_FACTOR_CODE })).toMatchObject({
      kind: "go",
    });
    expect(await redeemBackupCode(gateway, await challengeFrom(gateway), { code: TEST_BACKUP_CODE })).toMatchObject({
      kind: "go",
    });
  });

  it("puts a wrong code's message on the code field", async () => {
    const gateway = fake();
    const challenge = await challengeFrom(gateway);

    expect(await verifyTwoFactor(gateway, challenge, { code: "000000" })).toEqual({
      kind: "error",
      message: AUTH_MESSAGES.invalidCode,
      field: "code",
    });
    expect(await redeemBackupCode(gateway, challenge, { code: "ZZZZ-0000" })).toEqual({
      kind: "error",
      message: AUTH_MESSAGES.invalidBackupCode,
      field: "code",
    });
  });

  it("sends an expired challenge back to sign in", async () => {
    expect(await verifyTwoFactor(fake(), TEST_EXPIRED_TOKEN, { code: TEST_TWO_FACTOR_CODE })).toEqual({
      kind: "signIn",
      message: "That took too long. Sign in again.",
    });
  });

  it("says how long to wait after too many codes", async () => {
    const gateway = {
      verifyTwoFactor: async (): Promise<TwoFactorOutcome> => ({ kind: "tooManyAttempts", retryAfterMs: 60_000 }),
    };
    expect(await verifyTwoFactor(gateway, "c", { code: "123456" })).toEqual({
      kind: "error",
      message: "Too many attempts. Try again in 1 minute.",
    });
  });
});

describe("passkeys and providers", () => {
  it("goes on with a passkey, and explains a closed prompt", async () => {
    expect(await signInWithPasskey(fake())).toMatchObject({ kind: "go" });
    expect(
      await signInWithPasskey({ signInWithPasskey: async (): Promise<PasskeySignInOutcome> => ({ kind: "cancelled" }) }),
    ).toEqual({
      kind: "error",
      message: AUTH_MESSAGES.passkeyCancelled,
    });
  });

  it("says that a passkey or a provider's account is linked to no account here, on the email form", async () => {
    expect(
      await signInWithPasskey({ signInWithPasskey: async (): Promise<PasskeySignInOutcome> => ({ kind: "notLinked" }) }),
    ).toEqual({ kind: "error", message: AUTH_MESSAGES.passkeyNotLinked });
    expect(
      await signInWithProvider(
        { signInWithProvider: async (): Promise<ProviderSignInOutcome> => ({ kind: "notLinked" }) },
        "github",
      ),
    ).toEqual({ kind: "error", message: AUTH_MESSAGES.providerNotLinked });
  });

  it("goes on with a provider the fake signs in at once, and leaves for a real one's page", async () => {
    expect(await signInWithProvider(fake(), "google")).toMatchObject({ kind: "go" });

    const live = {
      signInWithProvider: async (): Promise<ProviderSignInOutcome> => ({ kind: "redirect", url: "https://accounts.example/o" }),
    };
    expect(await signInWithProvider(live, "google")).toEqual({ kind: "redirect", url: "https://accounts.example/o" });
  });

  it.each([
    ["a script", "javascript:alert(document.cookie)"],
    ["a script in capitals", "JAVASCRIPT:alert(1)"],
    ["plain http", "http://accounts.example/o"],
    ["a data URL", "data:text/html,<script>alert(1)</script>"],
    ["a relative path", "/auth/callback"],
    ["https without a host", "https:///path"],
    ["a control character", "https://accounts.example/\u0000"],
    ["a space", "https://accounts.example/a b"],
    ["an address longer than any link", `https://accounts.example/${"a".repeat(2048)}`],
  ])("refuses to leave for %s, and says so plainly", async (_case, url) => {
    const gateway = { signInWithProvider: async (): Promise<ProviderSignInOutcome> => ({ kind: "redirect", url }) };

    expect(await signInWithProvider(gateway, "google")).toEqual({
      kind: "error",
      message: "We could not start signing in with that provider. Try again, or sign in another way.",
    });
  });

  it("leaves for an https page whatever the case of its scheme", async () => {
    const url = "HTTPS://accounts.example/o?state=1#x";
    const gateway = { signInWithProvider: async (): Promise<ProviderSignInOutcome> => ({ kind: "redirect", url }) };

    expect(await signInWithProvider(gateway, "google")).toEqual({ kind: "redirect", url });
  });

  it("keeps the form when a provider cannot be reached", async () => {
    expect(await signInWithProvider({ signInWithProvider: unreachable }, "apple")).toMatchObject({ kind: "error" });
  });
});

describe("emails", () => {
  it("magic link, reset and registration say the same for every address", async () => {
    const gateway = fake();

    expect(await requestMagicLink(gateway, { email: "new@example.com" })).toEqual({
      kind: "checkEmail",
      email: "new@example.com",
      message: "If an account exists for new@example.com, we sent a link to sign in.",
    });
    expect(await requestPasswordReset(gateway, { email: TEST_EMAILS.signsIn })).toEqual({
      kind: "checkEmail",
      email: TEST_EMAILS.signsIn,
      message: "If an account exists for alex@example.com, we sent a link to reset its password.",
    });
    for (const email of [TEST_EMAILS.signsIn, "new@example.com"]) {
      expect(await register(gateway, { name: "Sam", email, password: TEST_PASSWORD, acceptTerms: true })).toEqual({
        kind: "verifyEmail",
        email,
        message: AUTH_MESSAGES.registered(email),
      });
    }
    expect(await resendVerification(gateway, "new@example.com")).toEqual({
      kind: "checkEmail",
      email: "new@example.com",
      message: "If new@example.com still needs verifying, we sent a new link.",
    });
  });

  it("registering too often says how long to wait", async () => {
    expect(
      await register(fake(), { name: "Sam", email: TEST_EMAILS.rateLimited, password: TEST_PASSWORD, acceptTerms: true }),
    ).toEqual({ kind: "error", message: AUTH_MESSAGES.tooManyAttempts(15 * 60_000) });
  });
});

describe("links", () => {
  it("a magic link or a verification link goes on, or asks for a code", async () => {
    expect(await signInWithMagicLink(fake(), testTokenFor("magicLink", TEST_EMAILS.signsIn, NOW))).toMatchObject({ kind: "go" });
    expect(await verifyEmail(fake(), testTokenFor("verifyEmail", TEST_EMAILS.twoFactor, NOW))).toMatchObject({
      kind: "twoFactor",
    });
  });

  it("an expired link says so", async () => {
    expect(await signInWithMagicLink(fake(), TEST_EXPIRED_TOKEN)).toEqual({
      kind: "linkExpired",
      message: AUTH_MESSAGES.linkExpired,
    });
    expect(await verifyEmail(fake(), TEST_EXPIRED_TOKEN)).toEqual({ kind: "linkExpired", message: AUTH_MESSAGES.linkExpired });
  });

  it("a reset sends the person to sign in with the new password, or says the link expired", async () => {
    const input = { password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD };

    expect(await resetPassword(fake(), testTokenFor("resetPassword", TEST_EMAILS.signsIn, NOW), input)).toEqual({
      kind: "signIn",
      message: "Your password is changed. Sign in with the new one.",
    });
    expect(await resetPassword(fake(), TEST_EXPIRED_TOKEN, input)).toEqual({
      kind: "linkExpired",
      message: AUTH_MESSAGES.linkExpired,
    });
  });

  it("an invitation signs the new admin in, or says it expired", async () => {
    const input = { name: "Morgan", password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD };

    expect(await acceptInvite(fake(), TEST_INVITE_TOKEN, input)).toMatchObject({ kind: "go" });
    expect(await acceptInvite(fake(), TEST_EXPIRED_TOKEN, input)).toEqual({
      kind: "linkExpired",
      message: "This invitation has expired or was used already. Ask an admin to send a new one.",
    });
  });

  it("a session from a link is the one the gateway gave", async () => {
    const gateway = { signInWithMagicLink: async (): Promise<LinkSignInOutcome> => ({ kind: "signedIn", session }) };
    expect(await signInWithMagicLink(gateway, "t")).toEqual({ kind: "go", session });
  });
});
