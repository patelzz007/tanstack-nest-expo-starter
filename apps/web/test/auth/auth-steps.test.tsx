import type { AuthStep } from "@repo/auth";
import { DEMO_ACCOUNTS, DEMO_EMAILS } from "@repo/auth/mock";
import type { Session } from "@repo/contracts";
import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  type AuthNavigator,
  goTo,
  hrefOf,
  placeAfter,
  whenEmailSent,
  whenLinkExpired,
} from "../../src/features/auth/application/auth-steps";
import { useAuthNavigator, useAuthNotice, useRegisteredName } from "../../src/features/auth/use-auth-navigator";

/** A session of the demo account that signs in with a password. */
function demoSession(): Session {
  const user = DEMO_ACCOUNTS.get(DEMO_EMAILS.signsIn);
  if (user === undefined) throw new Error("The demo has no account that signs in");
  return { user, expiresAt: Date.now() + 60_000 };
}

describe("where a step leads", () => {
  it("goes to the page the visitor came for once signed in, or home", () => {
    expect(placeAfter({ kind: "go", session: demoSession() }, "/todos")).toEqual({ kind: "page", href: "/todos" });
    expect(placeAfter({ kind: "go", session: demoSession() }, undefined)).toEqual({ kind: "page", href: "/" });
  });

  it("carries the page to return to through the pages in between", () => {
    expect(placeAfter({ kind: "twoFactor", challenge: "mock.abc" }, "/todos")).toEqual({
      kind: "page",
      href: "/auth/2fa?challenge=mock.abc&returnTo=%2Ftodos",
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

  it("is followed through the navigator", () => {
    const navigator: AuthNavigator = { open: vi.fn(), leave: vi.fn() };

    goTo(navigator, { kind: "page", href: "/", note: { notice: "Hi" } });
    goTo(navigator, { kind: "site", url: "https://accounts.example/" });
    goTo(navigator, { kind: "stay" });

    expect(navigator.open).toHaveBeenCalledExactlyOnceWith("/", { notice: "Hi" });
    expect(navigator.leave).toHaveBeenCalledExactlyOnceWith("https://accounts.example/");
  });
});

describe("the router's navigator", () => {
  afterEach(() => {
    cleanup();
  });

  it("leaves with a full page load", async () => {
    const held: { navigator?: AuthNavigator } = {};
    /** Holds on to the navigator, as a page of the app would use it. */
    function Probe(): null {
      held.navigator = useAuthNavigator();
      return null;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Probe }) });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(held.navigator).toBeDefined());

    act(() => held.navigator?.leave(`${window.location.origin}/#provider`));

    expect(window.location.hash).toBe("#provider");
  });

  it("opens a page in place of the current one, with the message it leaves for it", async () => {
    const held: { navigator?: AuthNavigator } = {};
    /** Holds on to the navigator, as a page of the app would use it. */
    function Probe(): null {
      held.navigator = useAuthNavigator();
      return null;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Probe }) });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(held.navigator).toBeDefined());
    const steps = window.history.length;

    act(() => held.navigator?.open("/?step=1", { notice: "Your password is changed.", name: "Sam Lee" }));

    await waitFor(() => expect(router.state.location.state.authNotice).toBe("Your password is changed."));
    expect(window.history.length).toBe(steps);
    act(() => held.navigator?.open("/?step=2"));
    await waitFor(() => expect(router.state.location.searchStr).toBe("?step=2"));
    expect(router.state.location.state.authNotice).toBeUndefined();
    expect(router.state.location.state.authName).toBeUndefined();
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

    const signedIn: AuthStep = { kind: "go", session: demoSession() };

    follow({ kind: "linkExpired", message: "Expired" });
    follow(signedIn);

    expect(expired).toHaveBeenCalledWith("Expired");
    expect(otherwise).toHaveBeenCalledWith(signedIn);
  });
});

describe("the message a step leaves for the next page", () => {
  it("is left out of the server's HTML, which never has history state, so hydration agrees", async () => {
    /** Shows the message, as a page would. */
    function Probe(): string {
      return `${useAuthNotice() ?? "no message"}, ${useRegisteredName() ?? "no name"}`;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Probe }) });
    await router.navigate({ to: "/", state: { authNotice: "Your password is changed.", authName: "Sam Lee" } });

    expect(router.state.location.state.authNotice).toBe("Your password is changed.");
    expect(renderToString(<RouterProvider router={router} />)).toContain("no message, no name");
  });
});
