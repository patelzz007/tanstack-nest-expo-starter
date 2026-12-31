import type { AuthStep } from "@repo/auth";
import { TEST_ACCOUNTS, TEST_EMAILS } from "@repo/auth/testing";
import type { Session } from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  hrefOf,
  placeAfter,
  placeAfterStaying,
  signInAgain,
  whenEmailSent,
  whenLinkExpired,
} from "../../../src/features/auth/application/auth-steps";

/** A session of the test account that signs in with a password. */
function testSession(): Session {
  const user = TEST_ACCOUNTS.get(TEST_EMAILS.signsIn);
  if (user === undefined) throw new Error("The fake has no account that signs in");
  return { user, expiresAt: Date.now() + 60_000 };
}

describe("where a step leads", () => {
  it("goes to the page the visitor came for once signed in, or home", () => {
    expect(placeAfter({ kind: "go", session: testSession() }, "/todos")).toEqual({ kind: "page", href: "/todos" });
    expect(placeAfter({ kind: "go", session: testSession() }, undefined)).toEqual({ kind: "page", href: "/" });
  });

  it("carries the page to return to through the pages in between", () => {
    expect(placeAfter({ kind: "twoFactor", challenge: "fake.abc" }, "/todos")).toEqual({
      kind: "page",
      href: "/auth/2fa?challenge=fake.abc&returnTo=%2Ftodos",
    });
    expect(placeAfter({ kind: "verifyEmail", email: "sam@example.com", message: "Sent" }, undefined)).toEqual({
      kind: "page",
      href: "/auth/verify-email?email=sam%40example.com",
      note: { notice: "Sent" },
    });
    expect(placeAfter({ kind: "signIn", message: "Your password is changed." }, "/todos")).toEqual({
      kind: "page",
      href: "/auth/login?returnTo=%2Ftodos",
      note: { notice: "Your password is changed." },
    });
  });

  it("goes to the page that says an email was sent, with what was sent, when the page that sent it names one", () => {
    const sent: AuthStep = { kind: "checkEmail", email: "sam@example.com", message: "Sent" };

    expect(placeAfter(sent, undefined, "/auth/magic-link")).toEqual({
      kind: "page",
      href: "/auth/magic-link?email=sam%40example.com",
      note: { notice: "Sent" },
    });
    expect(placeAfter(sent, undefined)).toEqual({ kind: "stay" });
  });

  it("stays for what the page shows itself, and leaves the site for a provider", () => {
    expect(placeAfter({ kind: "linkExpired", message: "Expired" }, undefined)).toEqual({ kind: "stay" });
    expect(placeAfter({ kind: "error", message: "Wrong" }, undefined)).toEqual({ kind: "stay" });
    expect(placeAfter({ kind: "redirect", url: "https://accounts.example/" }, undefined)).toEqual({
      kind: "site",
      url: "https://accounts.example/",
    });
  });

  it("builds an address without the values that are not there", () => {
    expect(hrefOf("/auth/login", {})).toBe("/auth/login");
    expect(hrefOf("/auth/login", { returnTo: undefined, email: "a@b.c" })).toBe("/auth/login?email=a%40b.c");
  });

  it("sends an account page back to sign in, with a message, and to come back to when the session ended under it", () => {
    expect(signInAgain("You are signed out on every device.")).toEqual({
      kind: "page",
      href: "/auth/login",
      note: { notice: "You are signed out on every device." },
    });
    expect(signInAgain("Your session ended.", "/account/security")).toEqual({
      kind: "page",
      href: "/auth/login?returnTo=%2Faccount%2Fsecurity",
      note: { notice: "Your session ended." },
    });
  });

  it("lets someone signed in already stay signed in, and go on", () => {
    expect(placeAfterStaying("/todos")).toEqual({ kind: "page", href: "/todos" });
    expect(placeAfterStaying(undefined)).toEqual({ kind: "page", href: "/" });
  });
});

describe("a page that shows a step in place", () => {
  it("takes an email on its way, and passes every other step on", () => {
    const sent = vi.fn();
    const otherwise = vi.fn();
    const follow = whenEmailSent(sent, otherwise);

    follow({ kind: "checkEmail", email: "sam@example.com", message: "Sent" });
    follow({ kind: "signIn", message: "Sign in" });

    expect(sent).toHaveBeenCalledWith({ email: "sam@example.com", message: "Sent" });
    expect(otherwise).toHaveBeenCalledWith({ kind: "signIn", message: "Sign in" });
  });

  it("takes a link that no longer works, and passes every other step on", () => {
    const expired = vi.fn();
    const otherwise = vi.fn();
    const follow = whenLinkExpired(expired, otherwise);

    const signedIn: AuthStep = { kind: "go", session: testSession() };

    follow({ kind: "linkExpired", message: "Expired" });
    follow(signedIn);

    expect(expired).toHaveBeenCalledWith("Expired");
    expect(otherwise).toHaveBeenCalledWith(signedIn);
  });
});
