import { type AnyRouter, createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { type ReactElement, useEffect } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { AuthNavigator } from "../../src/features/auth/application/auth-steps";
import { useAuthNavigator, useAuthNotice } from "../../src/features/auth/use-auth-navigator";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const navigators: AuthNavigator[] = [];

/** Shows the notice the page was given, and hands the navigator to the test. */
function Probe(): ReactElement {
  const navigator = useAuthNavigator();
  useEffect((): void => {
    navigators.push(navigator);
  }, [navigator]);
  return <p>{useAuthNotice() ?? "no notice"}</p>;
}

/** A router of one page, at an entry of the history that carries `notice`. */
async function routerWithNotice(notice: string): Promise<AnyRouter> {
  const history = createMemoryHistory({ initialEntries: ["/"] });
  history.replace("/", { authNotice: notice });
  const router = createRouter({ routeTree: createRootRoute({ component: Probe }), history });
  await router.load();
  return router;
}

describe("the router's side of the navigator", () => {
  it("shows a notice once the page is hydrated, never in the server's HTML", async () => {
    const router = await routerWithNotice("You are signed out.");

    expect(renderToString(<RouterProvider router={router} />)).toContain("no notice");
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("You are signed out.")).toBeDefined();
  });

  it("leaves for another site with a full page load", async () => {
    render(<RouterProvider router={await routerWithNotice("x")} />);
    await screen.findByText("x");
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });

    navigators.at(-1)?.leave("https://id.example/authorize");

    expect(assign).toHaveBeenCalledWith("https://id.example/authorize");
  });
});
