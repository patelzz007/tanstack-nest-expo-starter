import {
  AUTH_MESSAGES,
  AuthUnavailableError,
  type AuthGateway,
  createUnconnectedAuthGateway,
  type InviteLookup,
} from "@repo/auth";
import { AuthGatewayProvider } from "@repo/auth/react";
import { createMemorySessionStore, createFakeAuthGateway, TEST_INVITE, TEST_INVITE_TOKEN } from "@repo/auth/testing";
import type { Session } from "@repo/contracts";
import { act, renderHook } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { copyCodeAccess, pageAfterSignIn, signInPageVisit, withReturnTo } from "../../../src/features/auth/application/access";
import { useSignOut } from "../../../src/features/auth/application/auth-commands";
import { loadInvite, readInvite } from "../../../src/features/auth/application/auth-queries";
import {
  type AuthPlace,
  type AuthStep,
  hrefOf,
  inviteExpiredMessage,
  linkExpiredMessage,
  magicLinkSentMessage,
  placeAfter,
  placeAfterStaying,
  signInAgain,
  unlessExpired,
} from "../../../src/features/auth/application/auth-steps";
import { sessionValue } from "../sessions";

/** A `goTo` that records the places it was given, as a screen's `useGoTo` would go to them. */
function recordingGoTo(): { readonly goTo: (place: AuthPlace) => void; readonly places: AuthPlace[] } {
  const places: AuthPlace[] = [];
  return {
    places,
    goTo: (place: AuthPlace): void => {
      places.push(place);
    },
  };
}

/** A wrapper that provides `gateway`. */
const providing =
  (gateway: AuthGateway) =>
  ({ children }: { children: ReactNode }): ReactElement => (
    <AuthGatewayProvider gateway={gateway}>{children}</AuthGatewayProvider>
  );

/** A session of `role`. */
const sessionAs = (role: Session["user"]["role"]): Session => ({
  user: { id: "u", name: "A", email: "a@example.com", role, emailVerified: true, twoFactorEnabled: false },
  expiresAt: 1,
});

describe("the page to return to", () => {
  it.each([
    ["a page of the app", "/todos?tab=trash", "/auth/login?returnTo=%2Ftodos%3Ftab%3Dtrash"],
    ["the home page, where everyone lands anyway", "/", "/auth/login"],
    ["another site", "https://evil.example", "/auth/login"],
    ["an address that starts with two slashes", "//evil.example", "/auth/login"],
    ["an auth page", "/auth/no-access", "/auth/login"],
    ["nothing", undefined, "/auth/login"],
  ])("is kept only when it is %s", (_kind, returnTo, href) => {
    expect(withReturnTo("/auth/login", returnTo)).toBe(href);
  });

  it("is the home page after sign-in unless a safe one was asked for", () => {
    expect(pageAfterSignIn("/todos")).toBe("/todos");
    expect(pageAfterSignIn("https://evil.example")).toBe("/");
    expect(pageAfterSignIn(undefined)).toBe("/");
  });
});

describe("the pages for signing in", () => {
  it("send an admin on, and let anyone else sign in", () => {
    expect(signInPageVisit(sessionAs("admin"), "/todos")).toEqual({ kind: "leave", href: "/todos" });
    expect(signInPageVisit(sessionAs("user"), "/todos")).toEqual({
      kind: "stay",
    });
    expect(signInPageVisit(null, "/todos")).toEqual({ kind: "stay" });
  });
});

describe("where a step leads", () => {
  const session = sessionAs("admin");

  it.each<[string, AuthStep, AuthPlace]>([
    ["signed in, to the page asked for", { kind: "go", session }, { kind: "page", href: "/todos" }],
    [
      "a second factor, to its page with the challenge",
      { kind: "twoFactor", challenge: "c" },
      { kind: "page", href: "/auth/2fa?challenge=c&returnTo=%2Ftodos" },
    ],
    [
      "an unverified address, back to sign in with a notice",
      { kind: "verifyEmail", email: "a@example.com", message: "Verify" },
      { kind: "page", href: "/auth/login?returnTo=%2Ftodos", notice: "Verify" },
    ],
    [
      "sign in again, with a notice",
      { kind: "signIn", message: "Again" },
      { kind: "page", href: "/auth/login?returnTo=%2Ftodos", notice: "Again" },
    ],
    ["a provider, to its site", { kind: "redirect", url: "https://id.example" }, { kind: "site", url: "https://id.example" }],
    [
      "an email without a page for it, nowhere",
      { kind: "checkEmail", email: "a@example.com", message: "Sent" },
      { kind: "stay" },
    ],
    ["an expired link, nowhere", { kind: "linkExpired", message: "Old" }, { kind: "stay" }],
    ["an error, nowhere", { kind: "error", message: "No" }, { kind: "stay" }],
  ])("%s", (_kind, step, place) => {
    expect(placeAfter(step, "/todos")).toEqual(place);
  });

  it("leads an email to the page that says it was sent, when there is one", () => {
    expect(placeAfter({ kind: "checkEmail", email: "a@example.com", message: "Sent" }, undefined, "/auth/magic-link")).toEqual({
      kind: "page",
      href: "/auth/magic-link?email=a%40example.com",
    });
  });

  it("leads someone who stays signed in on to the page asked for, or home", () => {
    expect(placeAfterStaying("/todos")).toEqual({ kind: "page", href: "/todos" });
    expect(placeAfterStaying("https://evil.example")).toEqual({ kind: "page", href: "/" });
  });

  it("leads a session that ended to sign in, keeping only a safe page to return to", () => {
    expect(signInAgain("Signed out")).toEqual({ kind: "page", href: "/auth/login", notice: "Signed out" });
    expect(signInAgain("Signed out", "/account/security")).toEqual({
      kind: "page",
      href: "/auth/login?returnTo=%2Faccount%2Fsecurity",
      notice: "Signed out",
    });
    expect(signInAgain("Signed out", "/auth/no-access")).toEqual({ kind: "page", href: "/auth/login", notice: "Signed out" });
  });

  it("builds addresses without the empty parts", () => {
    expect(hrefOf("/auth/login", {})).toBe("/auth/login");
    expect(hrefOf("/auth/login", { returnTo: undefined, email: "a@b.c" })).toBe("/auth/login?email=a%40b.c");
  });

  it("says the same about an email whether or not the address has an account", () => {
    expect(magicLinkSentMessage("a@example.com")).toBe("If an account exists for a@example.com, we sent a link to sign in.");
    expect(linkExpiredMessage()).toBe("This link has expired or was used already. Ask for a new one.");
  });
});

describe("signing out", () => {
  it("goes to sign in with the page to return to, and says it worked", async () => {
    const { goTo, places } = recordingGoTo();
    const gateway = createFakeAuthGateway({ sessionStore: createMemorySessionStore(await sessionValue("user")) });
    const { result } = renderHook(() => useSignOut("/todos", goTo), { wrapper: providing(gateway) });

    await act(result.current.signOut);

    expect(places).toEqual([{ kind: "page", href: "/auth/login?returnTo=%2Ftodos", notice: "You are signed out." }]);
    await expect(gateway.getSession()).resolves.toBeNull();
  });

  it("stays on the page and says why when the server cannot be reached", async () => {
    const { goTo, places } = recordingGoTo();
    const gateway = {
      ...createFakeAuthGateway({ sessionStore: createMemorySessionStore() }),
      signOut: async (): Promise<void> => {
        throw new AuthUnavailableError();
      },
    };
    const { result } = renderHook(() => useSignOut(undefined, goTo), { wrapper: providing(gateway) });

    await act(result.current.signOut);

    expect(result.current.error).toBe("We could not reach the server. Check your connection and try again.");
    expect(result.current.isPending).toBe(false);
    expect(places).toEqual([]);
  });

  it("does nothing on a second press while the first is running", async () => {
    let finish = (): void => {};
    const signOut = vi.fn(
      async (): Promise<void> =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { goTo, places } = recordingGoTo();
    const gateway = { ...createFakeAuthGateway({ sessionStore: createMemorySessionStore() }), signOut };
    const { result } = renderHook(() => useSignOut(undefined, goTo), { wrapper: providing(gateway) });

    let first = Promise.resolve();
    act(() => {
      first = result.current.signOut();
    });
    expect(result.current.isPending).toBe(true);
    await act(result.current.signOut);
    finish();
    await act(async () => first);

    expect(signOut).toHaveBeenCalledOnce();
    expect(places).toEqual([{ kind: "page", href: "/auth/login", notice: "You are signed out." }]);
  });
});

describe("an invitation", () => {
  const gateway = createFakeAuthGateway({ sessionStore: createMemorySessionStore() });

  it("is open, with its token, while the server still has it", async () => {
    const visit = await readInvite(gateway, TEST_INVITE_TOKEN);

    expect(visit.kind === "open" ? [visit.invite.email, visit.token] : []).toEqual([TEST_INVITE.email, TEST_INVITE_TOKEN]);
  });

  it("is read for its page from the token of the address", async () => {
    const visit = await loadInvite({ context: { auth: gateway }, deps: { token: TEST_INVITE_TOKEN } });

    expect(visit.kind).toBe("open");
  });

  it.each([
    ["an unknown token", "fake.old"],
    ["no token", undefined],
  ])("has expired for %s", async (_kind, token) => {
    await expect(readInvite(gateway, token)).resolves.toEqual({ kind: "expired" });
  });

  it("says why it cannot be looked up when the server cannot be reached, and lets a bug through", async () => {
    const unreachable = {
      getInvite: async (): Promise<InviteLookup> => {
        throw new AuthUnavailableError();
      },
    };
    const broken = {
      getInvite: async (): Promise<InviteLookup> => {
        throw new TypeError("a bug");
      },
    };

    await expect(readInvite(unreachable, "token")).resolves.toEqual({ kind: "unavailable", message: AUTH_MESSAGES.unavailable });
    await expect(readInvite(createUnconnectedAuthGateway(), "token")).resolves.toEqual({
      kind: "unavailable",
      message: AUTH_MESSAGES.notConnected,
    });
    await expect(readInvite(broken, "token")).rejects.toThrow("a bug");
  });

  it("is told apart from the other steps when it expires on accepting", () => {
    const expired: string[] = [];
    const followed: AuthStep[] = [];
    const onNextStep = unlessExpired(
      (message: string): void => {
        expired.push(message);
      },
      (step: AuthStep): void => {
        followed.push(step);
      },
    );

    onNextStep({ kind: "linkExpired", message: inviteExpiredMessage() });
    onNextStep({ kind: "error", message: "No" });

    expect(expired).toEqual(["This invitation has expired or was used already. Ask an admin to send a new one."]);
    expect(followed).toEqual([{ kind: "error", message: "No" }]);
  });
});

describe("copying the showcase's code", () => {
  it("is open to an admin", () => {
    expect(copyCodeAccess(sessionAs("admin"), "/components/button")).toEqual({ kind: "copy" });
  });

  it.each([
    ["someone signed out", null, "/components/button?tab=code", "/components/button?tab=code"],
    ["an account without the admin role", sessionAs("user"), "/docs/theming", "/docs/theming"],
    ["anyone on the home page, which needs no return", null, "/", undefined],
  ])("asks %s to sign in first, then come back", (_who, session, here, returnTo) => {
    expect(copyCodeAccess(session, here)).toEqual({ kind: "signIn", returnTo });
  });
});
