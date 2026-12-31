import type { AuthStep } from "@repo/auth";
import {
  type AnyRouter,
  createMemoryHistory,
  createRootRoute,
  createRouter,
  type ParsedLocation,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { AuthPlace } from "../../../src/features/auth/application/auth-steps";
import { useAuthNotice, useFollowStep, useGoTo } from "../../../src/features/auth/hooks/use-follow-step";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** What a probe holds on to, as a screen of the app would use it. */
interface Held {
  goTo?: (place: AuthPlace) => void;
  followStep?: (step: AuthStep) => void;
}

/** Renders a router whose one page holds on to the hooks, and waits for them. */
async function renderHeld(): Promise<{
  readonly held: Held;
  readonly location: () => ParsedLocation;
  readonly entries: () => number;
}> {
  const held: Held = {};
  /** Holds on to the hooks. */
  function Probe(): null {
    held.goTo = useGoTo();
    held.followStep = useFollowStep("/todos");
    return null;
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Probe }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(held.goTo).toBeDefined());

  return { held, location: (): ParsedLocation => router.state.location, entries: (): number => router.history.length };
}

describe("moving to a place with the router", () => {
  it("leaves for another site with a full page load", async () => {
    const { held } = await renderHeld();
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });

    act(() => held.goTo?.({ kind: "site", url: "https://id.example/authorize" }));

    expect(assign).toHaveBeenCalledWith("https://id.example/authorize");
  });

  it("opens a page in place of the current one, with the message it leaves for it", async () => {
    const { held, location, entries } = await renderHeld();
    const before = entries();

    act(() => held.goTo?.({ kind: "page", href: "/?step=1", notice: "You are signed out." }));

    await waitFor(() => expect(location().state.authNotice).toBe("You are signed out."));
    expect(entries()).toBe(before);
    act(() => held.goTo?.({ kind: "page", href: "/?step=2" }));
    await waitFor(() => expect(location().searchStr).toBe("?step=2"));
    expect(location().state.authNotice).toBeUndefined();
    expect(entries()).toBe(before);
  });

  it("stays for a step the page shows itself", async () => {
    const { held, location } = await renderHeld();
    const before = location().href;

    act(() => held.goTo?.({ kind: "stay" }));

    expect(location().href).toBe(before);
  });

  it("follows a step on to the page it leads to, carrying the page to return to", async () => {
    const { held, location } = await renderHeld();

    act(() => held.followStep?.({ kind: "twoFactor", challenge: "fake.abc" }));

    await waitFor(() => expect(location().href).toBe("/auth/2fa?challenge=fake.abc&returnTo=%2Ftodos"));
  });
});

/** A router of one page that shows its notice, at an entry of the history that carries `notice`. */
async function routerWithNotice(notice: string): Promise<AnyRouter> {
  /** Shows the notice, as a page would. */
  function Probe(): string {
    return useAuthNotice() ?? "no notice";
  }
  const history = createMemoryHistory({ initialEntries: ["/"] });
  history.replace("/", { authNotice: notice });
  const router = createRouter({ routeTree: createRootRoute({ component: Probe }), history });
  await router.load();
  return router;
}

describe("the message a step leaves for the next page", () => {
  it("shows once the page is hydrated, never in the server's HTML", async () => {
    const router = await routerWithNotice("You are signed out.");

    expect(renderToString(<RouterProvider router={router} />)).toContain("no notice");
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("You are signed out.")).toBeDefined();
  });
});
