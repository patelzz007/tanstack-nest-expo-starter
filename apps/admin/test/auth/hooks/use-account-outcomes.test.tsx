import { createMemoryHistory, createRootRoute, createRouter, type ParsedLocation, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { type AccountOutcomes, useAccountOutcomes } from "../../../src/features/auth/hooks/use-account-outcomes";

afterEach(cleanup);

/** Renders a router at `/account/security` whose page holds on to the outcomes, and waits for them. */
async function renderOutcomes(): Promise<{
  readonly outcomes: () => AccountOutcomes | undefined;
  readonly location: () => ParsedLocation;
  readonly invalidations: () => number;
}> {
  let held: AccountOutcomes | undefined;
  /** Holds on to the outcomes. */
  function Probe(): null {
    held = useAccountOutcomes();
    return null;
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Probe }),
    history: createMemoryHistory({ initialEntries: ["/account/security"] }),
  });
  let invalidations = 0;
  router.invalidate = async (): Promise<void> => {
    invalidations += 1;
  };
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(held).toBeDefined());

  return {
    outcomes: (): AccountOutcomes | undefined => held,
    location: (): ParsedLocation => router.state.location,
    invalidations: (): number => invalidations,
  };
}

describe("what an account page does once a command changed the session", () => {
  it("reads the session again after a change the page shows", async () => {
    const { outcomes, invalidations } = await renderOutcomes();

    act(() => outcomes()?.onSessionChange());

    expect(invalidations()).toBe(1);
  });

  it("signs in again from scratch after ending the session on purpose", async () => {
    const { outcomes, location } = await renderOutcomes();

    act(() => outcomes()?.onEnded("You are signed out everywhere."));

    await waitFor(() => expect(location().href).toBe("/auth/login"));
    expect(location().state.authNotice).toBe("You are signed out everywhere.");
  });

  it("signs in again and comes back here after a session that ended under the page", async () => {
    const { outcomes, location } = await renderOutcomes();

    act(() => outcomes()?.onSignedOut("Your session ended."));

    await waitFor(() => expect(location().href).toBe("/auth/login?returnTo=%2Faccount%2Fsecurity"));
    expect(location().state.authNotice).toBe("Your session ended.");
  });
});
