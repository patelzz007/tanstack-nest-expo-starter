import { AuthUnavailableError } from "@repo/auth";
import { AuthGatewayProvider } from "@repo/auth/react";
import { createMemorySessionStore, createFakeAuthGateway } from "@repo/auth/testing";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { NoAccessScreen } from "../../src/features/auth/no-access-screen";

afterEach(cleanup);

describe("the no-access screen", () => {
  it("stays put and says why when signing out fails", async () => {
    const gateway = {
      ...createFakeAuthGateway({ sessionStore: createMemorySessionStore() }),
      signOut: async (): Promise<void> => {
        throw new AuthUnavailableError();
      },
    };
    const router = createRouter({
      routeTree: createRootRoute({
        component: (): ReactElement => <NoAccessScreen email="alex@example.com" returnTo="/todos" />,
      }),
      history: createMemoryHistory({ initialEntries: ["/auth/no-access"] }),
    });
    render(
      <AuthGatewayProvider gateway={gateway}>
        <RouterProvider router={router} />
      </AuthGatewayProvider>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByText("We could not reach the server. Check your connection and try again.")).toBeDefined();
    expect(router.state.location.pathname).toBe("/auth/no-access");
  });
});
