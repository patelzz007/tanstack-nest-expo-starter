import { TEST_ACCOUNTS, TEST_EMAILS } from "@repo/auth/testing";
import type { Session } from "@repo/contracts";
import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../../packages/query/test/stub-api";
import {
  decideSignedInPage,
  decideSignedOutPage,
  destinationAfterSignIn,
  PAGE_ACCESS,
} from "../../../src/features/auth/application/access";
import { getRouter } from "../../../src/router";
import { signInBrowser, signOutBrowser } from "../session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

/** The routes that answer with something else than a page. */
const NOT_PAGES = new Set(["/robots.txt", "/sitemap.xml", "/api/$"]);

beforeEach(() => {
  vi.stubEnv("SSR", false);
  vi.stubGlobal("fetch", browserFetch(new DemoApi([todo(1, { title: "Buy milk" })])));
  vi.stubGlobal("scrollTo", () => {});
});

afterEach(() => {
  cleanup();
  signOutBrowser();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Where the router ends up when the browser opens `href`, after every redirect. */
async function landing(href: string): Promise<string> {
  window.history.replaceState(null, "", href);
  const router = getRouter();
  await router.load();

  return router.state.location.href;
}

describe("a page that needs a session", () => {
  it("sends a signed-out visitor to sign in, with the address to come back to", async () => {
    window.history.replaceState(null, "", "/todos?text=buy");
    render(<RouterProvider router={getRouter()} />, { container: document });

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeDefined();
    expect(window.location.pathname).toBe("/auth/login");
    expect(new URLSearchParams(window.location.search).get("returnTo")).toBe("/todos?text=buy");
  });

  it("opens for someone signed in", async () => {
    await signInBrowser();

    await expect(landing("/todos?text=buy")).resolves.toBe("/todos?text=buy");
  });

  it("sends to sign in without the address when it is too long to come back to", async () => {
    await expect(landing(`/todos?text=${"a".repeat(2048)}`)).resolves.toBe("/auth/login");
  });

  it("is reached with a trailing slash too", async () => {
    await expect(landing("/todos/")).resolves.toBe(`/auth/login?returnTo=${encodeURIComponent("/todos/")}`);
    await signInBrowser();
    await expect(landing("/todos/")).resolves.toMatch(/^\/todos\/?$/u);
  });
});

describe("the sign-in pages", () => {
  it("are open to a signed-out visitor", async () => {
    await expect(landing("/auth/login?returnTo=%2Ftodos")).resolves.toBe("/auth/login?returnTo=%2Ftodos");
    await expect(landing("/auth")).resolves.toBe("/auth/login");
  });

  it("send someone signed in on to where they were headed", async () => {
    await signInBrowser();

    await expect(landing("/auth/login?returnTo=%2Ftodos%3Ftext%3Dbuy")).resolves.toBe("/todos?text=buy");
  });

  it.each(["//evil.example", "https://evil.example/", "/auth/login", "/%2F%2Fevil.example"])(
    "send someone signed in home rather than to %s",
    async (returnTo) => {
      await signInBrowser();

      await expect(landing(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`)).resolves.toBe("/");
    },
  );
});

describe("the access table", () => {
  const pages = Object.keys(getRouter().routesByPath).filter((path) => !NOT_PAGES.has(path));

  it("lists every page", () => {
    expect(pages.filter((path) => !PAGE_ACCESS.has(path))).toEqual([]);
    expect([...PAGE_ACCESS.keys()].filter((path) => !pages.includes(path))).toEqual([]);
  });

  it.each(pages)("is what guards %s", async (path) => {
    const access = PAGE_ACCESS.get(path);

    const signedOut = await landing(path);
    expect(signedOut.startsWith("/auth/login?returnTo=")).toBe(access === "signedIn");

    await signInBrowser();
    const signedIn = await landing(path);
    expect(signedIn === "/" && path !== "/").toBe(access === "signedOut");
  });
});

describe("the access decisions", () => {
  it("leave out an address to come back to that would not be safe to follow", () => {
    expect(decideSignedInPage(null, `/todos?text=${"a".repeat(2048)}`)).toEqual({ kind: "signIn" });
    expect(decideSignedInPage(null, "/todos")).toEqual({ kind: "signIn", returnTo: "/todos" });
  });

  it("let someone signed in stay, and send them on from a signed-out page", () => {
    const user = TEST_ACCOUNTS.get(TEST_EMAILS.signsIn);
    if (user === undefined) throw new Error("The fake has no account that signs in");
    const session: Session = { user, expiresAt: Date.now() + 60_000 };

    expect(decideSignedInPage(session, "/todos")).toEqual({ kind: "stay" });
    expect(decideSignedOutPage(session, "/todos")).toEqual({ kind: "leave", href: "/todos" });
    expect(decideSignedOutPage(session, undefined)).toEqual({ kind: "leave", href: "/" });
  });

  it("go home after signing in unless a safe page is named", () => {
    expect(destinationAfterSignIn(undefined)).toBe("/");
    expect(destinationAfterSignIn("//evil.example")).toBe("/");
    expect(destinationAfterSignIn("/todos?done=true")).toBe("/todos?done=true");
    expect(decideSignedOutPage(null, "/todos")).toEqual({ kind: "stay" });
  });
});
