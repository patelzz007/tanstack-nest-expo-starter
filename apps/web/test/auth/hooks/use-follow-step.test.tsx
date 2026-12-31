import type { AuthStep } from "@repo/auth";
import { createRootRoute, createRouter, type ParsedLocation, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import type { AuthPlace } from "../../../src/features/auth/application/auth-steps";
import { useAuthNotice, useFollowStep, useGoTo } from "../../../src/features/auth/hooks/use-follow-step";

/** What a probe holds on to, as a page of the app would use it. */
interface Held {
  goTo?: (place: AuthPlace) => void;
  followStep?: (step: AuthStep) => void;
}

/** Renders a router whose one page holds on to the hooks, and waits for them. */
async function renderHeld(): Promise<{ readonly held: Held; readonly location: () => ParsedLocation }> {
  const held: Held = {};
  /** Holds on to the hooks. */
  function Probe(): null {
    held.goTo = useGoTo();
    held.followStep = useFollowStep("/todos");
    return null;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Probe }) });
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(held.goTo).toBeDefined());

  return { held, location: (): ParsedLocation => router.state.location };
}

describe("moving to a place with the router", () => {
  afterEach(() => {
    cleanup();
  });

  it("leaves for another site with a full page load", async () => {
    const { held } = await renderHeld();

    act(() => held.goTo?.({ kind: "site", url: `${window.location.origin}/#provider` }));

    expect(window.location.hash).toBe("#provider");
  });

  it("opens a page in place of the current one, with the message it leaves for it", async () => {
    const { held, location } = await renderHeld();
    const steps = window.history.length;

    act(() => held.goTo?.({ kind: "page", href: "/?step=1", note: { notice: "Your password is changed." } }));

    await waitFor(() => expect(location().state.authNotice).toBe("Your password is changed."));
    expect(window.history.length).toBe(steps);
    act(() => held.goTo?.({ kind: "page", href: "/?step=2" }));
    await waitFor(() => expect(location().searchStr).toBe("?step=2"));
    expect(location().state.authNotice).toBeUndefined();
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

describe("the message a step leaves for the next page", () => {
  it("is left out of the server's HTML, which never has history state, so hydration agrees", async () => {
    /** Shows the message, as a page would. */
    function Probe(): string {
      return useAuthNotice() ?? "no message";
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Probe }) });
    await router.navigate({ to: "/", state: { authNotice: "Your password is changed." } });

    expect(router.state.location.state.authNotice).toBe("Your password is changed.");
    expect(renderToString(<RouterProvider router={router} />)).toContain("no message");
  });
});
