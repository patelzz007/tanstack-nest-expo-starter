// @vitest-environment jsdom
import { contract, type Health } from "@repo/contracts";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import type { JSX, ReactNode } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, success } from "../../../test/fake-api.js";
import { createApiClient } from "../../api-client.js";
import { FRESH_MS } from "../../client-parts.js";
import { api, ApiProvider } from "../../index.js";
import { cancelled } from "../../request-error.js";
import { connectRouter } from "../index.js";

const HEALTH: Health = { status: "ok", uptime: 1, timestamp: 1 };

/** Shows how the API is doing. */
function Page(): ReactNode {
  return <p>{api.health.check.useQuery().data?.status}</p>;
}

/** Makes a router with one page, connected to a client on a fake API. */
function setUp() {
  const client = createApiClient(clientConfig(new FakeApi(() => success(contract.health.check, HEALTH))));
  const router = createRouter({
    routeTree: createRootRoute({ component: Page }),
    history: createMemoryHistory(),
    Wrap: ({ children }: { children: ReactNode }): JSX.Element => <ApiProvider client={client}>{children}</ApiProvider>,
  });
  connectRouter(router, client);
  return { client, router };
}

afterEach(cleanup);

describe("connectRouter", () => {
  it("leaves the providers to the app, whose pages can use the hooks", async () => {
    render(<RouterProvider router={setUp().router} />);

    expect(await screen.findByText("ok")).toBeDefined();
  });

  it("shows a failure of a loader instead of fetching again, and keeps the client's other settings", () => {
    const { queries } = setUp().client.queryClient.getDefaultOptions();

    expect(queries).toMatchObject({ retryOnMount: false, staleTime: FRESH_MS, retry: 0 });
  });

  it("lets only our own errors through to the browser", () => {
    const shouldRedact = setUp().client.queryClient.getDefaultOptions().dehydrate?.shouldRedactErrors;

    expect(shouldRedact?.(cancelled())).toBe(false);
    expect(shouldRedact?.(new Error("connect ECONNREFUSED 10.0.0.5:4000"))).toBe(true);
  });
});
